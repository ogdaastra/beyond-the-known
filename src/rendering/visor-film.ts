import {
  BufferGeometry,
  Color,
  DataTexture,
  Float32BufferAttribute,
  LinearFilter,
  Mesh,
  RedFormat,
  ShaderMaterial,
} from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type MovementMode,
  type Unsubscribe,
  type Vec2,
} from '../contracts';

/** What the glass needs to know about the face behind it. */
export interface Wearer {
  readonly mode: MovementMode;
  readonly effort: number;
  readonly out: number;
  /** Where a glove is on the glass, from -1 to 1 each way. */
  readonly wipe: Vec2 | null;
  /** Set here when the glass is too misted to see through, so that the wearer can do something. */
  fogged: boolean;
}

/** The wiped patches are kept on a grid this fine, and blur into each other. */
const ACROSS = 64;
const DOWN = 36;
/** Seconds that the last of the sea takes to run off. */
const RUN_OFF = 1.9;
/** Seconds after a swim in which being out of breath still comes from the swim. */
const RINSED = 30;
const COLD = 9;
const STEAM = 33;

const NIGHT = new Color(0.035, 0.05, 0.075);
const DAY = new Color(0.66, 0.73, 0.78);
const ROOM = new Color(0.42, 0.38, 0.32);

const approach = (from: number, to: number, step: number) =>
  from < to ? Math.min(to, from + step) : Math.max(to, from - step);

/**
 * Condensation on the inside of the visor, and the sheet of water that runs off it on the way up.
 * Warm breath on cold glass brings the mist, a warm room meets a cold visor with more of it, and
 * drops running down it leave clear trails. The middle never closes over completely. The sea keeps
 * the glass of a swimmer clear, at the surface as well.
 */
export class VisorFilm implements GameSystem {
  readonly id = 'visor-film';
  readonly order = SYSTEM_ORDER.render - 2;
  private services: Pick<GameServices, 'render' | 'clock' | 'sky' | 'survival'> | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly clear = new Uint8Array(ACROSS * DOWN);
  private readonly wiped = new DataTexture(this.clear, ACROSS, DOWN, RedFormat);
  private readonly uniforms = {
    fog: { value: 0 },
    sheet: { value: 0 },
    seconds: { value: 0 },
    aspect: { value: 16 / 9 },
    breath: { value: 0 },
    tint: { value: new Color() },
    wiped: { value: this.wiped },
  };
  private readonly material = new ShaderMaterial({
    uniforms: this.uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 at;
      void main() {
        at = position.xy;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      uniform float fog, sheet, seconds, aspect, breath;
      uniform vec3 tint;
      uniform sampler2D wiped;
      varying vec2 at;
      float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
      float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      // One drop in every column that has one, and the clear track it leaves. x: track, y: drop.
      vec2 runs(vec2 p) {
        float columns = 17.0 * aspect;
        float column = floor(p.x * columns);
        float h = hash(column + 3.0);
        if (h < 0.55) return vec2(0.0);
        float speed = 0.05 + 0.11 * hash(column + 41.0);
        float turn = seconds * speed + hash(column + 17.0);
        float age = fract(turn);
        // It sticks, lets go, and sticks again on the way down.
        float fall = age + 0.035 * sin(age * 34.0 + h * 9.0);
        float head = 1.08 - 1.3 * fall;
        float wander = 0.18 * sin(p.y * 13.0 + h * 40.0);
        float x = fract(p.x * columns) - 0.5 - wander;
        float above = p.y - head;
        float track = smoothstep(0.24, 0.1, abs(x)) * smoothstep(0.0, 0.02, above);
        track *= 1.0 - smoothstep(0.15, 0.75, above);
        float drop = smoothstep(1.0, 0.7, length(vec2(x * 3.4, above * 46.0 / (above > 0.0 ? 1.7 : 1.0))));
        return vec2(track, drop);
      }
      void main() {
        vec2 p = at * 0.5 + 0.5;
        float r = length(at * vec2(0.92, 1.0));
        float alpha = 0.0;
        vec3 colour = tint;
        if (fog > 0.003) {
          float grain = noise(p * vec2(46.0 * aspect, 46.0)) * 0.55 + noise(p * vec2(150.0 * aspect, 150.0)) * 0.45;
          float patchy = noise(p * vec2(3.0 * aspect, 3.0) + 7.0);
          // It clears from the middle outwards, and comes back from the mouth up.
          float edge = smoothstep(1.2 - 1.45 * fog, 1.75 - 1.2 * fog, r + 0.35 * patchy);
          float mouth = breath * smoothstep(1.1, 0.0, length((at - vec2(0.0, -1.15)) * vec2(0.8, 1.0)));
          float mist = clamp(max(edge, 0.32 * fog) + 0.35 * mouth * fog, 0.0, 1.0);
          vec2 run = runs(p) * smoothstep(0.12, 0.4, fog);
          float clean = texture2D(wiped, p).r;
          mist *= (1.0 - clean) * (1.0 - 0.9 * run.x) * (0.72 + 0.4 * grain);
          alpha = mist * min(1.0, fog * 2.0) * mix(0.42, 0.8, smoothstep(0.1, 1.0, r));
          float glint = run.y * (0.35 + 0.65 * smoothstep(-0.2, 0.6, fract(p.y * 46.0) - 0.5));
          colour += tint * 0.8 * glint;
          alpha = max(alpha, run.y * 0.4 * (1.0 - clean));
        }
        if (sheet > 0.003) {
          float t = seconds * 1.7;
          float flow = noise(vec2(p.x * 9.0 * aspect + 0.6 * noise(vec2(p.x * 4.0, p.y * 2.0 + t)), p.y * 1.5 + t));
          float thin = noise(vec2(p.x * 24.0 * aspect, p.y * 2.6 + t * 1.6));
          // The top of the glass drains first.
          float left = smoothstep(0.0, 0.35, sheet * 1.35 - p.y * (1.0 - sheet));
          float ridge = smoothstep(0.56, 0.66, flow) * (1.0 - smoothstep(0.66, 0.8, flow));
          float wet = left * (0.09 + 0.5 * ridge + 0.14 * thin * thin) * smoothstep(0.0, 0.2, sheet);
          colour = mix(colour, tint * (0.7 + 1.1 * ridge), wet / max(0.001, wet + alpha));
          alpha = max(alpha, wet * 0.8);
        }
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(colour, min(alpha, 0.8));
        #include <colorspace_fragment>
      }`,
  });
  private readonly glass: Mesh<BufferGeometry, ShaderMaterial>;
  private fog = 0;
  private burst = 0;
  private sheet = 0;
  private chilled = 0;
  /** How hard they were breathing from swimming. That much brings no mist ashore either. */
  private swum = 0;
  private wet = false;
  private indoors = false;
  private powered = false;
  private last: Vec2 | null = null;
  private touched = false;

  constructor(
    private readonly wearer: () => Wearer | null,
    private readonly still: () => boolean,
  ) {
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      'position',
      new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    this.glass = new Mesh(geometry, this.material);
    this.glass.name = 'visor-film';
    this.glass.frustumCulled = false;
    this.glass.renderOrder = 47;
    this.glass.visible = false;
    this.wiped.minFilter = this.wiped.magFilter = LinearFilter;
    this.wiped.needsUpdate = true;
  }

  init(services: GameServices): void {
    this.services = services;
    services.render.add(this.glass, 'viewmodel');
    this.off.push(
      services.bus.on('player:medium-changed', ({ medium, around }) => {
        const wet = medium === 'water' && around === undefined;
        if (this.wet && !wet && this.wearer()?.mode !== 'piloting' && !this.still()) this.sheet = 1;
        if (wet) this.fog = this.burst = 0;
        this.wet = wet;
      }),
      services.bus.on('shelter:changed', ({ inside, powered }) => {
        const warmer = inside && powered && !(this.indoors && this.powered);
        if (warmer) this.burst = Math.max(this.burst, 0.4 + 0.6 * this.chilled);
        this.indoors = inside;
        this.powered = powered;
      }),
      services.bus.on('save:loaded', () => {
        this.fog = this.burst = this.sheet = this.chilled = this.swum = 0;
        this.clear.fill(0);
        this.wiped.needsUpdate = true;
      }),
    );
  }

  private get chill(): number {
    return this.services?.survival?.temperature ?? 14;
  }

  update(dt: number): void {
    const { services, uniforms } = this;
    if (!services) return;
    const face = this.wearer();
    if (!face || face.mode === 'piloting') {
      this.glass.visible = false;
      this.sheet = 0;
      return;
    }
    const still = this.still();
    if (!services.clock.paused && dt > 0) {
      const { chill } = this;
      const cold = Math.max(0, Math.min(1, (COLD - chill) / 12));
      // How cold the glass itself has got. It takes a while either way.
      this.chilled = approach(this.chilled, this.indoors && this.powered ? 0 : cold, dt / 25);
      this.burst = Math.max(0, this.burst - dt / 20);
      const steam = Math.max(0, Math.min(1, (chill - STEAM) / 10));
      const swims = this.wet || face.mode === 'swimming' || face.mode === 'diving';
      this.swum = swims ? face.effort : Math.max(0, this.swum - dt / RINSED);
      const work = Math.max(0, face.effort - Math.max(0.45, this.swum)) * (0.75 + 0.7 * cold);
      const damp = this.indoors ? 0 : 0.22 * (services.sky?.mist ?? 0);
      const target = swims ? 0 : Math.min(1, Math.max(this.burst, 0.62 * steam, work, damp));
      this.fog = approach(this.fog, target, dt / (target > this.fog ? 3.5 : 9));
      this.sheet = Math.max(0, this.sheet - dt / RUN_OFF);
      if (!still) uniforms.seconds.value += dt;
      this.polish(dt, face.wipe);
      face.fogged = this.fog > 0.55;
    }
    this.glass.visible = this.fog > 0.02 || this.sheet > 0.01;
    if (!this.glass.visible) return;
    uniforms.fog.value = this.fog;
    uniforms.sheet.value = still ? 0 : this.sheet;
    uniforms.breath.value = still ? 0.5 : face.out;
    uniforms.aspect.value = services.render.camera.aspect;
    const light = services.sky?.daylight ?? 1;
    uniforms.tint.value.copy(NIGHT).lerp(DAY, light);
    if (this.indoors && this.powered) uniforms.tint.value.copy(ROOM);
  }

  /** Clear the glass under the glove, and let it mist over again slowly. */
  private polish(dt: number, wipe: Vec2 | null): void {
    const { clear } = this;
    const from = this.last ?? wipe;
    this.last = wipe;
    if (wipe && from) {
      const aspect = this.uniforms.aspect.value;
      const [bx, by] = [(wipe[0] - from[0]) * aspect, wipe[1] - from[1]];
      const span = bx * bx + by * by;
      for (let row = 0; row < DOWN; row++)
        for (let column = 0; column < ACROSS; column++) {
          const x = (((column + 0.5) / ACROSS) * 2 - 1 - from[0]) * aspect;
          const y = ((row + 0.5) / DOWN) * 2 - 1 - from[1];
          const t = span > 0 ? Math.max(0, Math.min(1, (x * bx + y * by) / span)) : 0;
          const off = Math.hypot(x - bx * t, y - by * t);
          // Streaky at the edge of the glove, where it only half touches.
          const rub = Math.max(0, Math.min(1, (0.5 - off) * 5 + 0.25 * Math.sin(off * 60)));
          const at = row * ACROSS + column;
          clear[at] = Math.max(clear[at] ?? 0, Math.round(rub * 255));
        }
      this.touched = true;
      this.wiped.needsUpdate = true;
      return;
    }
    if (!this.touched) return;
    // Whole steps only, so that it does get back to nothing.
    const back = Math.random() < (dt * 255) / 16 - Math.floor((dt * 255) / 16) ? 1 : 0;
    const step = Math.floor((dt * 255) / 16) + back;
    if (!step) return;
    let most = 0;
    for (let i = 0; i < clear.length; i++) {
      const next = Math.max(0, (clear[i] ?? 0) - step);
      clear[i] = next;
      most = Math.max(most, next);
    }
    this.touched = most > 0;
    this.wiped.needsUpdate = true;
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services?.render.remove(this.glass);
    this.glass.geometry.dispose();
    this.material.dispose();
    this.wiped.dispose();
    this.services = null;
  }
}

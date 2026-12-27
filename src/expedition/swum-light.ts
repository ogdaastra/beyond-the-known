import {
  BufferAttribute,
  CustomBlending,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  MathUtils,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  ShaderMaterial,
  Vector3,
  Vector4,
} from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Unsubscribe } from '../contracts';
import { laid, PIECE, Swum } from './swum';

/** Pieces of the way that are drawn at once, and the specks in each. The first of them are only haze. */
const [PIECES, SPECKS, HAZE] = [300, 28, 2];
/** Metres to which it shows in the water, and from over it. */
const [WET, DRY] = [46, 90];
/** Metres of the eye after which the pieces near it are looked for again. */
const LOOKS = 2.5;
/** Seconds without a lamp until an eye begins to find it, in which it has, and in which it is lost. */
const [WAITS, FINDS, LOSES] = [2.5, 7, 0.35];
/** Seconds of the dive between two passings of the light that runs along the way. */
const ROUND = 80;
/** How far below their eyes the middle of a swimmer is. */
const BELOW = 0.35;
/** Water over an eye, in metres, from which on the weather is less and less to it. */
const STILL = [10, 34] as const;

const { smoothstep } = MathUtils;

/** Whoever swims there. */
export interface Swimmer {
  /** They are in the water themselves, and see it with their own eyes. */
  out(): boolean;
  /** Any lamp of theirs is lit. */
  lamp(): boolean;
  still(): boolean;
}

/**
 * On a calm night there is a little more light in the water where somebody swam on their last dive.
 * Nothing says so, and a lamp drowns it.
 */
export class SwumLight implements GameSystem {
  readonly id = 'swum';
  /** After everything that moves their eyes. */
  readonly order = SYSTEM_ORDER.render - 0.3;
  readonly swum = new Swum();
  /** How much of it an eye can see, from 0 to 1. */
  level = 0;
  private services: GameServices | null = null;
  private off: Unsubscribe | null = null;
  private wet = false;
  private dark = 0;
  private way: Float32Array = new Float32Array();
  private turn = -1;
  private pace = 0;
  private known = false;
  private readonly eye = new Vector3();
  private readonly seen = new Vector3(Infinity, 0, 0);
  private wide = 0;
  private readonly view = new Vector4();
  private readonly from = dynamic(4);
  private readonly to = dynamic(4);
  private readonly thick = dynamic(2);
  private readonly uniforms = {
    shown: { value: 0 },
    beat: { value: 0 },
    runs: { value: 1 },
    stir: { value: 0 },
    reach: { value: WET },
    tall: { value: 540 },
    swimmer: { value: new Vector3() },
  };
  readonly points: Points<InstancedBufferGeometry, ShaderMaterial>;

  constructor(private readonly swimmer: Swimmer) {
    const geometry = new InstancedBufferGeometry();
    // Evenly strewn, with a stride of its own for each number.
    const strides = [0.8191725134, 0.6710436067, 0.5497004779];
    const lots = new Float32Array(SPECKS * 3).map(
      (_, i) => (0.5 + Math.floor(i / 3) * (strides[i % 3] ?? 0)) % 1,
    );
    geometry.setAttribute('position', new BufferAttribute(lots, 3));
    geometry.setAttribute('from', this.from);
    geometry.setAttribute('to', this.to);
    geometry.setAttribute('thick', this.thick);
    geometry.instanceCount = 0;
    this.points = new Points(
      geometry,
      new ShaderMaterial({
        name: 'swum',
        uniforms: this.uniforms,
        userData: { inSea: true },
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        vertexShader,
        fragmentShader,
      }),
    );
    this.points.name = 'swum';
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.userData['unreflected'] = true;
    this.points.onBeforeRender = (renderer) => {
      this.uniforms.tall.value = renderer.getCurrentViewport(this.view).w / 2;
    };
  }

  init(services: GameServices): void {
    this.services = services;
    services.render.add(this.points, 'effects');
    this.off = services.bus.on('player:medium-changed', ({ medium, around }) => {
      // From a dry room on the sea bed there is water past the glass.
      this.wet = medium === 'water' || around !== undefined;
    });
  }

  update(dt: number): void {
    const { services, swum, swimmer, eye, uniforms, points } = this;
    if (!services?.sky || services.clock.paused || dt <= 0) return;
    const { render, sky, world } = services;
    const { position } = render.camera;
    const pace = this.known ? Math.min(6, eye.distanceTo(position) / dt) : 0;
    eye.copy(position);
    this.known = true;
    const out = swimmer.out();
    const { x, y, z } = eye;
    swum.follow(dt, out ? [x, y - BELOW, z] : null, sky.seconds);

    this.dark = swimmer.lamp() ? 0 : this.dark + dt;
    const sight = this.sight(sky, () => {
      const water = world.sampleWater([x, y, z]);
      return water.around ?? water.depth;
    });
    const aim = this.dark > WAITS && this.turn === swum.turn ? sight : 0;
    const takes = aim > this.level ? FINDS : LOSES;
    this.level += (aim - this.level) * (1 - Math.exp(-dt / takes));
    if (this.turn !== swum.turn && this.level < 0.01) {
      this.turn = swum.turn;
      this.way = laid(swum.last);
      this.wide = 0;
    }
    points.visible = this.level > 0.01 && this.gather();
    if (!points.visible) return;

    this.pace += (pace - this.pace) * (1 - Math.exp(-dt / (pace > this.pace ? 0.3 : 1.2)));
    const still = swimmer.still();
    uniforms.shown.value = this.level;
    uniforms.beat.value = (sky.seconds / ROUND) % 1;
    uniforms.runs.value = still ? 0 : 1;
    uniforms.stir.value = out ? smoothstep(this.pace, 0.3, 2.6) : 0;
    uniforms.swimmer.value.set(x, y - BELOW, z);
  }

  /** What the night and the weather leave of it. */
  private sight(sky: NonNullable<GameServices['sky']>, depth: () => number): number {
    const night = (1 - smoothstep(sky.daylight, 0.02, 0.14)) * this.swum.grown(sky.seconds);
    if (night <= 0) return 0;
    const rough = Math.max(sky.sea ?? 0, sky.rain, (sky.wind - 0.42) / 0.4);
    const calm = 1 - smoothstep(rough, 0.06, 0.3);
    return night * Math.max(calm, smoothstep(depth(), ...STILL));
  }

  /** Find the pieces of the way that are near enough to be seen. Returns whether there are any. */
  private gather(): boolean {
    const { eye, seen, way, from, to, thick, points } = this;
    const wide = this.wet ? WET : DRY;
    const { geometry } = points;
    if (wide === this.wide && seen.distanceToSquared(eye) < LOOKS ** 2)
      return geometry.instanceCount > 0;
    seen.copy(eye);
    this.uniforms.reach.value = this.wide = wide;
    const near: number[] = [];
    for (let i = 0; i < way.length; i += PIECE) {
      const [x, y, z] = [
        (way[i] ?? 0) - eye.x,
        (way[i + 1] ?? 0) - eye.y,
        (way[i + 2] ?? 0) - eye.z,
      ];
      if (x * x + y * y + z * z < wide * wide) near.push(i);
    }
    // Where they went to and fro there is more than can be told apart. Leave out some, always the same.
    const share = PIECES / Math.max(1, near.length);
    let count = 0;
    for (const i of near) {
      const n = i / PIECE;
      const own = (n * 0.6180339887) % 1;
      if (own > share || count >= PIECES) continue;
      const at = (k: number) => way[i + k] ?? 0;
      from.setXYZW(count, at(0), at(1), at(2), (at(3) / ROUND) % 1);
      to.setXYZW(count, at(4), at(5), at(6), own);
      // It gathers in loose banks, with nearly nothing between some of them.
      const bank = 0.5 + 0.5 * Math.sin(n * 0.23 + 1.7 * Math.sin(n * 0.071));
      thick.setXY(count++, bank, at(8));
    }
    for (const list of [from, to, thick]) {
      list.clearUpdateRanges();
      list.addUpdateRange(0, count * list.itemSize);
      list.needsUpdate = true;
    }
    geometry.instanceCount = count;
    // Whatever is drawn through the surface goes by where this is.
    points.position.set(
      way[near[0] ?? 0] ?? 0,
      Math.min(eye.y, way[(near[0] ?? 0) + 1] ?? 0),
      eye.z,
    );
    return count > 0;
  }

  dispose(): void {
    this.off?.();
    this.services?.render.remove(this.points);
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.services = null;
  }
}

function dynamic(size: number): InstancedBufferAttribute {
  const list = new InstancedBufferAttribute(new Float32Array(PIECES * size), size);
  list.setUsage(DynamicDrawUsage);
  return list;
}

const vertexShader = /* glsl */ `
  attribute vec4 from; // One end of the piece, and when in the round they passed it.
  attribute vec4 to;   // The other end, and a number of its own.
  attribute vec2 thick; // How much is there, and how long they stayed.
  uniform float shown, beat, runs, stir, reach, tall, seaTime;
  uniform vec3 swimmer;
  varying vec3 colour;
  varying float haze;
  #include <sea_from_above>
  void main() {
    colour = vec3(0.0);
    haze = gl_VertexID < ${HAZE} ? 1.0 : 0.0;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vec3 lot = fract(position + to.w * vec3(7.13, 13.7, 29.3));
    float own = fract(lot.x * 17.0 + lot.y * 5.3 + lot.z * 3.1);
    float bank = thick.x, stayed = thick.y;
    if (haze < 0.5 && own > 0.3 + 0.7 * bank) return;

    // Most of them are close to the middle, and a few have strayed.
    vec3 along = normalize(to.xyz - from.xyz + vec3(1e-4));
    vec3 aside = normalize(cross(along, vec3(0.13, 1.0, 0.07)));
    vec3 over = cross(aside, along);
    float round_ = lot.y * 6.2831853;
    float off = (0.3 + 0.45 * stayed) * sqrt(-2.0 * log(max(0.012, lot.z))) * (1.0 - 0.75 * haze);
    // The haze lies evenly along it, or it would come apart into balls.
    float part = haze > 0.5 ? (float(gl_VertexID) + 0.5) / ${HAZE.toFixed(1)} : lot.x;
    vec3 at = mix(from.xyz, to.xyz, part)
      + off * (cos(round_) * aside + 0.75 * sin(round_) * over);
    // The water takes it a little way along, and each speck goes its own.
    at += 0.3 * vec3(sin(at.z * 0.21 + seaTime * 0.05), 0.4 * sin(at.x * 0.17 - seaTime * 0.04), sin(at.x * 0.19 + seaTime * 0.043));
    float swims = seaTime * (0.2 + 0.25 * own) + own * 40.0;
    at += 0.09 * vec3(sin(swims), sin(swims * 1.3 + 2.0), cos(swims * 0.9));
    float deep = seaDepthAt(at);
    if (deep < 0.06) return;

    float far = distance(at, cameraPosition);
    // Far off there are more of them in a pixel than can be told apart.
    if (haze < 0.5 && fract(own * 7.0) > 1.0 - 0.65 * smoothstep(6.0, 24.0, far)) return;
    vec3 left;
    if (seaEyeDepth > 0.0) left = exp(-0.8 * seaEyeLoss * far);
    else {
      float rise = max(0.05, cameraPosition.y - at.y - deep);
      left = exp(-seaClear * far * deep / (rise + deep));
    }
    float seen = shown * (1.0 - smoothstep(0.6 * reach, 0.95 * reach, far));

    // Each lights up now and then. Along the way a light goes by, as fast as they swam there.
    float blinks = 0.5 + 0.5 * sin(seaTime * (0.35 + 0.8 * own) + own * 91.0);
    blinks *= blinks * blinks;
    float since = fract(beat - from.w) * ${ROUND.toFixed(1)};
    float passes = runs * smoothstep(0.0, 1.2, since) * exp(-0.32 * since);
    float roused = stir * (1.0 - smoothstep(0.6, 2.7, distance(at, swimmer)));
    // Whoever looks along it has all of it behind one another, and it is no brighter for that.
    float across = length(cross(along, (at - cameraPosition) / max(far, 0.01)));
    float glow = seen * (0.7 + 0.3 * stayed) * mix(0.3, 1.0, across);

    vec4 view = viewMatrix * vec4(at, 1.0);
    gl_Position = projectionMatrix * view;
    float metre = projectionMatrix[1][1] * tall / max(0.2, -view.z);
    vec3 hue = mix(vec3(0.16, 0.95, 0.82), vec3(0.30, 0.55, 1.0), step(0.6, fract(own * 13.0)));
    if (haze > 0.5) {
      gl_PointSize = min(300.0, metre * (1.3 + 0.6 * lot.y));
      glow *= (0.25 + 0.75 * bank) * smoothstep(1.0, 6.0, far) * (1.0 + 1.6 * passes);
      colour = vec3(0.16, 0.72, 0.86) * glow * 0.095 * left;
      return;
    }
    // Nothing is drawn smaller than two pixels. It is drawn fainter.
    float size = metre * 0.016 * (0.5 + 2.2 * lot.z * lot.z * lot.z);
    float drawn = clamp(size, 2.0, 30.0);
    glow *= smoothstep(0.25, 0.7, far) * 1.7 * (0.22 + 0.7 * blinks + 1.1 * passes * (0.4 + 0.6 * own) + 1.8 * roused * own);
    gl_PointSize = drawn * (1.0 + min(1.0, glow));
    colour = hue * glow * left * min(1.0, 0.18 + size / drawn);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 colour;
  varying float haze;
  void main() {
    float r = length(gl_PointCoord * 2.0 - 1.0);
    float soft = haze > 0.5
      ? exp(-3.6 * r * r) * (1.0 - smoothstep(0.7, 1.0, r))
      : 1.0 - smoothstep(0.12, 1.0, r);
    // Light, and nothing that covers what is behind it.
    gl_FragColor = vec4(colour * soft, 0.0);
  }
`;

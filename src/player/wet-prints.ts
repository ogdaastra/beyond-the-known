import {
  BufferAttribute,
  CustomBlending,
  DoubleSide,
  DstColorFactor,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  ZeroFactor,
} from 'three';
import type { GameServices, Vec3 } from '../contracts';

const COUNT = 64;
/** Seconds that a print from a boot full of water takes to dry. */
const DRIES = 34;
/** Metres: half of a boot, how far its middle is to the side, and how far apart two puddles are. */
const [LONG, WIDE, ASIDE, APART] = [0.152, 0.074, 0.105, 0.34];
/** How low over the sea the ground is wet anyway. */
const SHORE = 0.35;
const down: Vec3 = [0, -1, 0];
const GROUND = ['static', 'terrain'] as const;

export interface Walker {
  readonly dt: number;
  /** How much still runs out of their suit, from 0 to 1. */
  readonly runs: number;
  /** Null while they have no ground of their own under them. */
  readonly feet: Vec3 | null;
  readonly yaw: number;
  readonly steps: number;
  /** Steps in pairs: a right foot lands at every whole turn. */
  readonly gait: number;
  readonly pace: number;
  readonly rain: number;
}

/**
 * Where somebody has walked who came out of the sea: the sole of each boot and what ran off beside
 * it, and a puddle that grows for as long as they stand. All of it dries from its edges inwards.
 * One draw, and none at all when there is nothing wet.
 */
export class WetPrints {
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /** Where, and which way round. */
  private readonly place = new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
  /** How the ground slopes there, and how large it is. */
  private readonly look = new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
  /** When it was made, how long it lasts, 0 for a boot and 1 for a puddle, and its own chance. */
  private readonly age = new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
  private readonly time = { value: 0 };
  private next = 0;
  private steps = 0;
  private lasts = 0;
  private puddle: { readonly i: number; readonly at: Vec3; size: number } | null = null;

  constructor(
    private readonly services: Pick<GameServices, 'physics'> & {
      readonly render: Pick<GameServices['render'], 'add' | 'remove'>;
      readonly world?: Partial<Pick<GameServices['world'], 'groundAt'>>;
    },
  ) {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3),
    );
    geometry.setIndex([0, 2, 1, 0, 3, 2]);
    for (const name of ['place', 'look', 'age'] as const)
      geometry.setAttribute(name, this[name].setUsage(DynamicDrawUsage));
    geometry.instanceCount = COUNT;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        ...{
          name: 'wet-prints',
          transparent: true,
          depthWrite: false,
          fog: true,
          side: DoubleSide,
        },
        // It takes away from the light of what it lies on, and has none of its own.
        ...{ blending: CustomBlending, blendSrc: DstColorFactor, blendDst: ZeroFactor },
        ...{ polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 },
        uniforms: { ...UniformsUtils.clone(UniformsLib.fog), time: this.time },
        vertexShader: /* glsl */ `
          attribute vec4 place, look, age;
          uniform float time;
          varying vec2 at;
          varying vec3 about;
          varying float dry, away, low;
          void main() {
            at = position.xz;
            about = vec3(age.z, age.w, look.z);
            dry = age.y > 0.0 ? (time - age.x) / age.y : 2.0;
            float c = cos(place.w), s = sin(place.w);
            vec2 flatly = at * look.zw;
            vec3 p = vec3(flatly.x * c + flatly.y * s, 0.0, flatly.y * c - flatly.x * s);
            p.y = p.x * look.x + p.z * look.y + 0.018;
            vec4 world = vec4(place.xyz + p, 1.0);
            vec4 view = viewMatrix * world;
            away = -view.z;
            low = 1.0 - clamp(normalize(cameraPosition - world.xyz).y, 0.0, 1.0);
            gl_Position = dry < 1.0 ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 at;
          varying vec3 about;
          varying float dry, away, low;
          #ifdef FOG_EXP2
            uniform float fogDensity;
          #endif
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          float oval(vec2 p, vec2 r) { return (length(p / r) - 1.0) * min(r.x, r.y); }
          void main() {
            float own = about.y * 31.0;
            // As large along as across, whatever shape it lies in.
            vec2 even = about.x < 0.5 ? at * vec2(1.0, 2.05) : at;
            float lump = noise(even * 2.4 + own) + 0.5 * noise(even * 6.0 - own);
            // Below nothing is inside, and the further below, the longer it stays wet.
            float edge;
            if (about.x < 0.5) {
              // The front of it is ahead, at -Y. The room round the sole is for what ran off it.
              vec2 p = at * vec2(1.0, 1.55) * 1.35;
              float sole = min(oval(p - vec2(0.03, -0.62), vec2(0.62, 0.86)), oval(p - vec2(0.0, 1.02), vec2(0.5, 0.52)));
              sole = min(sole, oval(p - vec2(0.05, 0.3), vec2(0.42, 0.7)));
              // Its tread leaves dry bars, which the water closes over where there is enough of it.
              float bars = smoothstep(0.32, 0.12, abs(fract(p.y * 2.6 + 0.35 * abs(p.x)) - 0.5));
              edge = sole + 0.2 * bars * smoothstep(0.1, 0.5, dry + 0.2 * lump) + 0.09 * (lump - 0.75);
              float drops = noise(even * 3.6 + own * 1.7);
              edge = min(edge, 0.24 - 0.42 * smoothstep(0.7, 0.92, drops) + 0.5 * max(0.0, length(at) - 0.85));
            } else edge = length(at) - 0.92 + 0.42 * (lump - 0.6);
            float wet = smoothstep(0.03, -0.07, edge + 0.62 * dry * dry + 0.06 * dry);
            float seen = 1.0;
            #ifdef FOG_EXP2
              seen = exp(-fogDensity * fogDensity * away * away);
            #endif
            wet *= seen * (1.0 - smoothstep(9.0, 16.0, away)) * smoothstep(1.0, 0.8, dry);
            // Wet ground is darker in any light. From the side the sky shows on it, and it is less so.
            float shine = low * low * low * (1.0 - dry) * smoothstep(-0.02, -0.2, edge);
            if (wet < 0.01) discard;
            vec3 dark = mix(vec3(0.5, 0.47, 0.45), vec3(0.74, 0.76, 0.78), shine);
            gl_FragColor = vec4(mix(vec3(1.0), dark, wet), 1.0);
          }`,
      }),
    );
    this.mesh.name = 'wet-prints';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.visible = false;
    services.render.add(this.mesh, 'world');
  }

  /** Returns which one it is, or null where there is nothing to leave it on. */
  private lay(at: Vec3, yaw: number, size: readonly [number, number], long: number, kind: 0 | 1) {
    const hit = this.services.physics.raycast([at[0], at[1] + 0.35, at[2]], down, 0.8, GROUND);
    if (!hit || hit.normal[1] < 0.6 || hit.point[1] < SHORE) return null;
    const [nx, ny, nz] = hit.normal;
    const [x, , z] = hit.point;
    // The ground is drawn finer than it is solid, so what is drawn there may stand over that.
    const drawn = this.services.world?.groundAt?.(x, z, at[1] + 0.4)?.y ?? -Infinity;
    const y = hit.group === 'terrain' && drawn - hit.point[1] < 0.12 ? Math.max(drawn, hit.point[1]) : hit.point[1]; // prettier-ignore
    const i = this.next;
    this.next = (i + 1) % COUNT;
    this.place.setXYZW(i, x, y, z, yaw);
    this.look.setXYZW(i, -nx / ny, -nz / ny, ...size);
    this.age.setXYZW(i, this.time.value, long, kind, Math.random());
    this.lasts = Math.max(this.lasts, this.time.value + long);
    this.write();
    return i;
  }
  private write(): void {
    this.place.needsUpdate = this.look.needsUpdate = this.age.needsUpdate = true;
  }

  update({ dt, runs, feet, yaw, steps, gait, pace, rain }: Walker): void {
    const { time, mesh } = this;
    if (dt <= 0) return;
    // Rain wets the ground round it, so that there is soon nothing to see.
    time.value += dt * (1 + 6 * rain);
    const stepped = steps > this.steps;
    this.steps = steps;
    if (feet && runs > 0.03 && rain < 0.5) {
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
      if (stepped && pace > 0.2) {
        const side = Math.floor(gait * 2) % 2 ? -1 : 1;
        const spread = 1.35;
        const at: Vec3 = [
          feet[0] + cos * ASIDE * side - sin * 0.12,
          feet[1],
          feet[2] - sin * ASIDE * side - cos * 0.12,
        ];
        // The toes go out a little.
        const turn = yaw - side * 0.1;
        this.lay(at, turn, [WIDE * side * spread, LONG * spread], DRIES * (0.25 + 0.75 * runs), 0);
      }
      this.stand(dt, runs, feet, pace);
    } else this.puddle = null;
    mesh.visible = time.value < this.lasts;
    // From nothing again, so that the numbers never get large.
    if (!mesh.visible && time.value > 600) {
      this.forget();
      time.value = 0;
    }
  }

  /** What runs off somebody who stands gathers under them. */
  private stand(dt: number, runs: number, feet: Vec3, pace: number): void {
    const { puddle } = this;
    if (pace > 0.1) return;
    if (!puddle || Math.hypot(puddle.at[0] - feet[0], puddle.at[2] - feet[2]) > APART) {
      const i = this.lay(feet, Math.random() * 6.3, [0.08, 0.08], DRIES * 1.5, 1);
      this.puddle = i === null ? null : { i, at: [...feet], size: 0.08 };
      return;
    }
    if (this.age.getZ(puddle.i) !== 1 || this.place.getX(puddle.i) === 0) return;
    puddle.size += dt * 0.075 * runs * (0.42 / (puddle.size + 0.12));
    this.look.setZ(puddle.i, puddle.size);
    this.look.setW(puddle.i, puddle.size * 0.86);
    // It begins to dry once nothing more comes.
    this.age.setX(puddle.i, this.time.value);
    this.lasts = Math.max(this.lasts, this.time.value + DRIES * 1.5);
    this.look.needsUpdate = this.age.needsUpdate = true;
  }

  forget(): void {
    this.age.array.fill(0);
    this.age.needsUpdate = true;
    this.puddle = null;
    this.lasts = 0;
    this.mesh.visible = false;
  }
  dispose(): void {
    this.services.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  Points,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
  Vector4,
} from 'three';
import type { GameServices, Vec3 } from '../contracts';
import { chance, flat, settle, type Ground } from './land';
import type { Point } from './round';
import { apart, clamp, type Sea } from './sea';

/** How many can be seen of any one cloud. Each of them stands for a spoonful. */
const COUNT = 2600;
/** How many places it remembers having been touched, and for how many seconds. */
const TRAIL = 14;
const FADES = 3.2;
/** Metres from which one is worth drawing. */
const NEAR = 70;
/** How many rooms it can be kept out of at once. */
const ROOMS = 16;

/**
 * Clouds of life too small to see one of. They drift on the spot, shine where anything touches
 * them, and once in every beat light goes through a whole cloud from one side to the other. One
 * draw, for the nearest of them.
 */
export class Bloom {
  /** The one that is drawn, or null. */
  shown: Ground | null = null;
  readonly middle: Point = [0, 0, 0];
  private readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly touched = Array.from({ length: TRAIL }, () => new Vector4(0, 0, 0, -99));
  private readonly centre = { value: new Vector3() };
  private readonly wide = { value: new Vector3(1, 1, 1) };
  private readonly time = { value: 0 };
  private readonly light = { value: 0 };
  private readonly wave = { value: 0 };
  private readonly tall = { value: 720 };
  /** The highest that any of it comes. */
  private readonly top = { value: -0.15 };
  private readonly rooms = Array.from({ length: ROOMS }, () => new Matrix4());
  private readonly roomCount = { value: 0 };
  private readonly last: Point = [0, -1e4, 0];
  private next = 0;
  private faint = 0;

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    readonly grounds: readonly Ground[],
  ) {
    const geometry = new BufferGeometry();
    const seats = new Float32Array(COUNT * 4);
    for (let i = 0; i < COUNT; i++) {
      // Denser towards the middle, and in long skeins rather than evenly.
      const [a, b, c] = [chance(i * 1.13), chance(i * 2.71 + 4), chance(i * 3.37 + 9)];
      const turn = a * Math.PI * 2;
      const up = 2 * b - 1;
      const out = c ** 0.55 * (1 + 0.16 * Math.sin(turn * 3 + up * 5));
      const round = Math.sqrt(1 - up * up);
      seats.set(
        [Math.cos(turn) * round * out, up * out, Math.sin(turn) * round * out, chance(i * 5.9)],
        i * 4,
      );
    }
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(COUNT * 3), 3));
    geometry.setAttribute('seat', new BufferAttribute(seats, 4));
    const material = new ShaderMaterial({
      name: 'open-bloom',
      ...{ transparent: true, depthWrite: false, fog: true, blending: AdditiveBlending },
      uniforms: {
        ...UniformsUtils.clone(UniformsLib.fog),
        ...{ centre: this.centre, wide: this.wide, time: this.time, light: this.light },
        ...{ wave: this.wave, tall: this.tall, top: this.top, touched: { value: this.touched } },
        ...{ rooms: { value: this.rooms }, roomCount: this.roomCount },
      },
      vertexShader: /* glsl */ `
        attribute vec4 seat;
        uniform vec3 centre, wide;
        uniform float time, light, wave, tall, top;
        uniform vec4 touched[${String(TRAIL)}];
        uniform mat4 rooms[${String(ROOMS)}]; // From the world to a box of half size one.
        uniform int roomCount;
        varying float glow, away;
        void main() {
          vec3 at = centre + seat.xyz * wide;
          float n = seat.w * 6.2832;
          at += 0.4 * vec3(sin(time * 0.17 + n), sin(time * 0.13 + n * 2.0), cos(time * 0.15 + n));
          glow = 0.14 + 0.2 * sin(time * 0.8 + n * 5.0) * sin(time * 0.8 + n * 5.0);
          // The beat, from one side of it to the other.
          float off = seat.x + 0.35 * seat.z + 0.2 * sin(n) - wave;
          glow += 0.9 * exp(-off * off * 26.0);
          for (int i = 0; i < ${String(TRAIL)}; i++) {
            float age = time - touched[i].w;
            if (age > ${FADES.toFixed(1)}) continue;
            vec3 d = at - touched[i].xyz;
            // Whatever touched one is felt by the next a moment later.
            float r = length(d) - 0.9 * age;
            glow += 2.4 * exp(-r * r * 0.7) * exp(-1.3 * age);
            at += normalize(d + 1e-4) * 0.35 * exp(-dot(d, d) * 0.5) * exp(-0.8 * age);
          }
          // Nothing of it drifts through a room that somebody has built in the middle of it.
          for (int i = 0; i < ${String(ROOMS)}; i++) {
            if (i >= roomCount) break;
            vec3 inside = abs((rooms[i] * vec4(at, 1.0)).xyz);
            if (max(inside.x, max(inside.y, inside.z)) < 1.0) glow = 0.0;
          }
          vec4 view = viewMatrix * vec4(at, 1.0);
          away = -view.z;
          glow *= light * smoothstep(0.3, 1.3, away) * step(at.y, top);
          float size = 0.035 + 0.04 * seat.w * seat.w + 0.035 * min(1.5, glow);
          gl_PointSize = clamp(size * projectionMatrix[1][1] * tall / max(0.1, away), 1.5, 16.0);
          gl_Position = glow > 0.004 ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        #ifdef FOG_EXP2
          uniform float fogDensity;
        #endif
        varying float glow, away;
        void main() {
          vec2 at = gl_PointCoord * 2.0 - 1.0;
          float r = dot(at, at);
          if (r > 1.0) discard;
          float clear = 1.0;
          #ifdef FOG_EXP2
            float path = away * 0.6;
            clear = exp(-fogDensity * fogDensity * path * path);
          #endif
          vec3 tint = mix(vec3(0.1, 0.55, 0.75), vec3(0.3, 1.0, 0.72), min(1.0, glow * 0.5));
          gl_FragColor = vec4(tint * 1.2 * glow * clear * exp(-4.5 * r), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.points = new Points(geometry, material);
    this.points.name = 'open-bloom';
    this.points.frustumCulled = false;
    this.points.visible = false;
    render.add(this.points, 'effects');
  }

  /** Something was here just now. */
  touch(at: Vec3): void {
    if (apart(at, this.middle) > 40) return;
    this.touched[this.next]?.set(at[0], at[1], at[2], this.time.value);
    this.next = (this.next + 1) % TRAIL;
  }

  /** Half as wide, and half as high, as the cloud is. */
  private get spread(): { wide: number; high: number } {
    const wide = this.shown?.radius ?? 1;
    return { wide, high: Math.min(wide * 0.45, 9) };
  }

  /** The nearest point of it to somebody, for the scanner. False when they are outside. */
  holds(at: Vec3): boolean {
    const { middle } = this;
    const { wide, high } = this.spread;
    return (
      !!this.shown &&
      Math.hypot(
        (at[0] - middle[0]) / wide,
        (at[1] - middle[1]) / high,
        (at[2] - middle[2]) / wide,
      ) < 0.9
    );
  }

  /** The rooms that stand in it. */
  private wall({ walls }: Sea, eye: Vec3): void {
    const { middle, rooms, roomCount } = this;
    const blocks = walls.around(middle, this.spread.wide * 1.2);
    roomCount.value = Math.min(ROOMS, blocks?.length ?? 0);
    if (!blocks) return;
    if (blocks.length > ROOMS) blocks.sort((a, b) => apart(a.at, eye) - apart(b.at, eye));
    for (let i = 0; i < roomCount.value; i++) {
      const block = blocks[i];
      if (!block) continue;
      const { at, half, axes: a } = block;
      const row = (k: 0 | 1 | 2) => {
        const [x = 0, y = 0, z = 0] = [a[k * 3], a[k * 3 + 1], a[k * 3 + 2]];
        const by = 1 / half[k];
        return [x * by, y * by, z * by, -(x * at[0] + y * at[1] + z * at[2]) * by] as const;
      };
      rooms[i]?.set(...row(0), ...row(1), ...row(2), 0, 0, 0, 1);
    }
  }

  /** `wave` is how much of this beat is over, from 0 to 1. */
  update(sea: Sea, dt: number, eye: Vec3, wave: number, tall: number): void {
    const { points, middle } = this;
    const { visitor } = sea;
    this.time.value = sea.time;
    this.tall.value = tall;
    this.top.value = -0.15 - (sea.rough ?? 0);
    let best: Ground | null = null;
    let least = NEAR;
    for (const one of this.grounds) {
      const far = flat(one.at, eye) - one.radius * 0.6;
      if (far >= least || Math.abs(one.at[1] - eye[1]) > 60) continue;
      least = far;
      best = one;
    }
    // It has to be gone before the next one can be shown.
    const same = best === this.shown;
    this.faint = settle(this.faint, best && same ? 1 : 0, best && same ? 0.8 : 3, dt);
    if (!same && this.faint < 0.02) this.shown = best;
    points.visible = !!this.shown && this.faint > 0.01;
    if (!this.shown || !points.visible) return;
    const { at } = this.shown;
    middle[0] = at[0] + 3 * Math.sin(sea.time * 0.021);
    middle[1] = at[1] + 0.8 * Math.sin(sea.time * 0.034);
    middle[2] = at[2] + 3 * Math.cos(sea.time * 0.017);
    const { wide, high } = this.spread;
    this.centre.value.fromArray(middle);
    this.wide.value.set(wide, high, wide);
    this.wall(sea, eye);
    // By day, near the surface, there is next to nothing to see.
    const gloom = Math.max(sea.dark, clamp((-eye[1] - 25) / 45));
    this.light.value = this.faint * (0.1 + 1.1 * gloom);
    this.wave.value = -1.5 + 3 * wave * 2.2;
    const p = visitor.position;
    if (visitor.near && apart(p, this.last) > 0.7) {
      for (const k of [0, 1, 2] as const) this.last[k] = p[k];
      this.touch(p);
    }
  }

  dispose(): void {
    this.render.remove(this.points);
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

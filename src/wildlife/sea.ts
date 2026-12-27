import type { Vec3 } from '../contracts';
import { AT_ONCE, type Walls } from '../core/walls';
import type { Familiars } from './familiar';
import type { Hue, Mote } from './motes';
import type { Around } from './neighbours';
import type { Point } from './round';

/** A light that somebody carries, flies or lives behind. */
export interface Lamp {
  readonly position: Vec3;
  /** Unit vector of a beam. Absent for light that goes every way. */
  readonly direction?: Vec3;
  readonly metres: number;
  /** Half the width of whatever the light is inside. */
  readonly size?: number;
}

/** The explorer, as an animal finds them. */
export interface Visitor {
  readonly position: Point;
  readonly velocity: Point;
  speed: number;
  /** In the open sea, or at the controls of something that is. */
  near: boolean;
  /** Below the surface at all, even behind a window. */
  under: boolean;
  /** Inside a hull. */
  craft: boolean;
  /** Motors, from 0 to 1. */
  noise: number;
  /** How well hidden they are among plants, from 0 to 1. */
  cover: number;
  /** How much of them can be heard and seen. 1 is an ordinary suit. */
  quiet: number;
  /** They hold their breath, from 0 to 1. Nothing rises from them, and nothing ticks. */
  held?: number;
  /** They have just gasped for air, from 0 to 1. */
  gasp?: number;
  /** They have just whistled, from 0 to 1. The low one is not nearly as plain. */
  whistle?: number;
  /** They have made a noise of their own, out loud and for real, from 0 to 1. */
  voice?: number;
  /** Seconds that they have kept still for. */
  rest?: number;
  /** Something very large has them on its back, and lets nothing that comes from there get at them. */
  guard?: ((from: Vec3) => void) | null;
}

/** What every animal knows about the sea this frame. */
export interface Sea {
  readonly visitor: Visitor;
  /** The weather and the other animals. */
  readonly around: Around;
  readonly lamps: readonly Lamp[];
  /** 0 by day, 1 at night. Under a storm cloud it is dark by day as well. */
  readonly dark: number;
  /** The same by the hour alone, for whoever goes by that and not by the weather. */
  readonly night: number;
  /** Seconds, for anything that sways. */
  readonly time: number;
  readonly still: boolean;
  /** Metres that the hollows between the waves of a storm come down. Nobody swims that high then. */
  readonly rough?: number;
  /** Homes, and vehicles with rooms in them. Nobody swims through any of it. */
  readonly walls: Walls;
  /** Who has got used to the explorer, and where. */
  readonly familiars?: Familiars;
  /** Height of the bed, or null where nothing is loaded. */
  floor(x: number, z: number, below?: number): number | null;
  /** Light in the water where something small was disturbed, or silt from the bed. */
  stir(kind: Mote, at: Vec3, push: Vec3, size: number, life: number): void;
  /** Light in the water round something that shines, for this frame only. */
  halo(at: Vec3, size: number, strength: number, hue?: Hue): void;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
export const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
export const ease = (v: number, low: number, high: number) =>
  smooth(clamp((v - low) / (high - low)));
export const apart = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** How much lamplight falls on a point, from 0 to 1. */
export function lit(lamps: readonly Lamp[], [x, y, z]: Vec3): number {
  let most = 0;
  for (const { position: p, direction: d, metres } of lamps) {
    const dx = x - p[0];
    const dy = y - p[1];
    const dz = z - p[2];
    const far = Math.hypot(dx, dy, dz);
    if (far >= metres) continue;
    const along = d ? (dx * d[0] + dy * d[1] + dz * d[2]) / Math.max(0.001, far) : 1;
    most = Math.max(most, (1 - far / metres) * (d ? ease(along, 0.8, 0.93) : 1));
  }
  return most;
}

/** The difference between two headings, the short way round. */
export const veer = (from: number, to: number) => {
  const by = to - from;
  return Math.atan2(Math.sin(by), Math.cos(by));
};

/**
 * Something that turns by gathering way and losing it again, never at once. It gives way to a new
 * goal in the middle of a turn without a jerk.
 */
export class Swing {
  /** Radians a second, as of now. */
  speed = 0;

  /** How far to go this frame towards something `off` away. `rate` is how quickly it gets there. */
  step(off: number, rate: number, dt: number): number {
    const pull = this.speed - rate * off;
    const fade = Math.exp(-rate * dt);
    this.speed = (this.speed - rate * pull * dt) * fade;
    return off + (pull * dt - off) * fade;
  }

  /** The same, and there about as soon as something that only closes a share of the gap each frame. */
  ease(off: number, rate: number, dt: number): number {
    return this.step(off, 1.6 * rate, dt);
  }

  /** Nothing to turn to. */
  rest(rate: number, dt: number): void {
    this.speed *= Math.exp(-rate * dt);
  }
}

/** Up against the side of the vehicle that it is after, where that is a large one. */
export const rams = ({ visitor, walls }: Sea, at: Vec3, far: number) =>
  visitor.craft && far < 9 && walls.gap(at, 2.6) < 2.6;

/** How much room a swimmer takes: to each side of its middle, ahead of it and behind it. */
export interface Build {
  readonly girth: number;
  readonly fore: number;
  readonly aft: number;
}

/** Metres from which it minds a wall that it is not even swimming towards. */
const MINDS = 5;

/**
 * One animal that swims where it likes. It turns, rather than sliding, keeps off the bed, and goes
 * round whatever somebody has built there.
 */
export class Rover {
  readonly position: Point = [0, 0, 0];
  readonly velocity: Point = [0, 0, 0];
  /** Unit vector it faces along. */
  readonly nose: Point = [0, 0, 1];
  beat = 0;
  roll = 0;
  /** How far round its body is bent from nose to tail, in radians: into a turn, and up or down. */
  bend = 0;
  rise = 0;
  /** How hard it is swimming: 0 is a glide, and 1 is all it has. */
  push = 0.4;
  private readonly face: Point = [0, 0, 0];
  private readonly yaw = new Swing();
  private readonly pitch = new Swing();
  /** Where it is in its own habit of a few strokes and then a glide. */
  private wind = 0;
  private before = 0;
  private readonly aim: Point = [0, 0, 0];
  private readonly tip: Point = [0, 0, 0];
  /** The walls that it swam past in this frame, and how low it can go there. */
  private beside: Walls | null = null;
  private bed = -Infinity;
  /** As high as it goes. In a storm that is lower, wherever there is water enough. */
  private roof: number;
  /** It has only just been put here, and nobody knew what stands there. */
  private fresh = false;

  constructor(
    private readonly clear: number,
    private readonly top = 0.9,
    private readonly build: Build = { girth: 0.5, fore: 0.5, aft: 0.5 },
  ) {
    this.roof = -top;
  }

  get speed(): number {
    const [x, y, z] = this.velocity;
    return Math.hypot(x, y, z);
  }

  place(at: Vec3): void {
    for (const k of [0, 1, 2] as const) {
      this.position[k] = at[k];
      this.velocity[k] = 0;
    }
    this.yaw.speed = this.pitch.speed = this.bend = this.rise = 0;
    this.roof = -this.top;
    this.fresh = true;
    // No two of them are in the same stroke of it.
    this.wind = at[0] * 1.31 + at[2] * 0.77;
  }

  /** Beat by `idle` a second where it is, and by `each` more for every metre a second. */
  stroke(dt: number, idle: number, each: number): void {
    this.beat = (this.beat + dt * (idle + each * this.speed) * (0.45 + 0.75 * this.push)) % 6283.2;
  }

  /** Hold off at least `metres` from `at`, whatever it was swimming for. */
  keepOff(at: Vec3, metres: number): void {
    const { position: p, velocity: v } = this;
    const far = Math.max(0.01, apart(p, at));
    if (far >= metres) return;
    const inward = ((at[0] - p[0]) * v[0] + (at[1] - p[1]) * v[1] + (at[2] - p[2]) * v[2]) / far;
    for (const k of [0, 1, 2] as const) {
      const out = (p[k] - at[k]) / far;
      p[k] += out * (metres - far);
      if (inward > 0) v[k] += out * inward;
    }
    // Rather somebody's elbow in its side than a wall.
    this.fend(0);
  }

  /** Hold all of it out of the walls beside it, from nose to tail. */
  private fend(dt: number): void {
    const { beside: walls, position: p, velocity: v, nose, tip, bed, roof } = this;
    if (!walls) return;
    const { girth, fore, aft } = this.build;
    const keeping = { bed, roof };
    walls.keep(p, v, girth, dt, keeping);
    for (const by of [fore, -aft]) {
      for (const k of [0, 1, 2] as const) tip[k] = p[k] + nose[k] * by;
      // The ends of it are slimmer than its middle.
      if (!walls.keep(tip, null, girth * 0.5, dt, keeping)) continue;
      for (const k of [0, 1, 2] as const) p[k] = tip[k] - nose[k] * by;
    }
  }

  /**
   * Swim for `goal` at up to `pace`, easing off on arrival. `grip` is how fast it can change its
   * mind, per second. `look` turns it to face something else once it is slower than `under`.
   */
  swim(
    sea: Sea,
    dt: number,
    goal: Vec3,
    pace: number,
    grip: number,
    look?: Vec3,
    under = 0.7,
  ): void {
    const { position: p, velocity: v, face, aim } = this;
    const { girth } = this.build;
    const { walls } = sea;
    // By way of a corner, if there is something in between.
    const way = walls.detour(p, goal, girth, this.roof, aim);
    const dx = aim[0] - p[0];
    const dy = aim[1] - p[1];
    const dz = aim[2] - p[2];
    const want = Math.min(pace, way * 1.3) / Math.max(0.001, Math.hypot(dx, dy, dz));
    const pull = 1 - Math.exp(-grip * dt);
    v[0] += (dx * want - v[0]) * pull;
    v[1] += (dy * want - v[1]) * pull;
    v[2] += (dz * want - v[2]) * pull;
    // Look a second ahead, so that it rises over a bank instead of stopping at one.
    const ahead = sea.floor(p[0] + v[0], p[2] + v[2], p[1] + 2);
    const here = sea.floor(p[0], p[2], p[1] + 2);
    const bed = Math.max(ahead ?? -Infinity, here ?? -Infinity) + this.clear;
    if (p[1] < bed) v[1] += Math.min(6, (bed - p[1]) * 3) * Math.min(1, dt * 4);
    this.beside = walls.gap(p, MINDS + pace) < MINDS + pace ? walls : null;
    this.beside?.cushion(p, v, girth);
    for (const k of [0, 1, 2] as const) p[k] += v[k] * dt;
    this.bed = here === null ? -Infinity : here + this.clear * 0.6;
    this.roof = Math.max(-this.top - (sea.rough ?? 0), Math.min(-this.top, this.bed));
    p[1] = Math.min(Math.max(p[1], this.bed), this.roof);
    this.fend(this.fresh ? AT_ONCE : dt);
    this.fresh = false;
    const speed = this.speed;
    this.work(speed, dt, grip);
    const watching = look && speed < under;
    face[0] = watching ? look[0] - p[0] : v[0];
    face[1] = watching ? (look[1] - p[1]) * 0.6 : v[1] * 0.8;
    face[2] = watching ? look[2] - p[2] : v[2];
    this.turn(dt, watching ? 4.4 : clamp(5.5 + grip, 6, 11));
    const lean = clamp(-this.yaw.speed * Math.min(5, speed) * 0.11, -0.75, 0.75);
    this.roll += (lean - this.roll) * (1 - Math.exp(-4 * dt));
  }

  /** Come round to `face`, with the body bent along the way that it is turning. */
  private turn(dt: number, rate: number): void {
    const { nose, face, yaw, pitch } = this;
    const flat = Math.hypot(face[0], face[2]);
    const length = Math.hypot(flat, face[1]);
    if (length > 0.05) {
      const heading = Math.atan2(nose[0], nose[2]);
      const climb = Math.asin(clamp(nose[1], -1, 1));
      // Straight up is no heading at all, so it keeps the one it has.
      const off = flat > 0.12 * length ? veer(heading, Math.atan2(face[0], face[2])) : 0;
      const to = heading + yaw.step(off, rate, dt);
      const up = climb + pitch.step(Math.atan2(face[1], flat) - climb, rate, dt);
      nose[0] = Math.sin(to) * Math.cos(up);
      nose[1] = Math.sin(up);
      nose[2] = Math.cos(to) * Math.cos(up);
    } else {
      yaw.rest(rate, dt);
      pitch.rest(rate, dt);
    }
    this.bend = clamp(yaw.speed * 0.2, -1.3, 1.3);
    this.rise = clamp(pitch.speed * 0.2, -0.8, 0.8);
  }

  /** How much of a stroke this takes. At its own pace it swims a little, and then glides. */
  private work(speed: number, dt: number, grip: number): void {
    const gain = dt > 0 ? (speed - this.before) / dt : 0;
    this.before = speed;
    this.wind = (this.wind + dt * (0.8 + 0.25 * grip)) % 6283.2;
    const glide = 0.62 + 0.38 * Math.sin(this.wind);
    const hard = clamp(0.45 * gain + 0.09 * speed);
    const want = gain < -1.2 ? 0.05 : Math.max(hard, (0.24 + 0.14 * Math.min(3, speed)) * glide);
    this.push += (want - this.push) * (1 - Math.exp(-(want > this.push ? 9 : 2.6) * dt));
  }
}

/** Write an instance matrix for something at `p` facing along `nose`, leaning by `roll`. */
export function pose(
  out: Float32Array | ArrayLike<number>,
  slot: number,
  p: ArrayLike<number>,
  at: number,
  nx: number,
  ny: number,
  nz: number,
  size: number,
  roll = 0,
): void {
  const m = out as Float32Array;
  const flat = Math.max(1e-4, Math.hypot(nx, nz));
  // Right and up, before the lean.
  const rx = nz / flat;
  const rz = -nx / flat;
  const ux = (-nx * ny) / flat;
  const uy = flat;
  const uz = (-nz * ny) / flat;
  const c = Math.cos(roll) * size;
  const s = Math.sin(roll) * size;
  const o = slot * 16;
  m[o] = rx * c + ux * s;
  m[o + 1] = uy * s;
  m[o + 2] = rz * c + uz * s;
  m[o + 3] = 0;
  m[o + 4] = ux * c - rx * s;
  m[o + 5] = uy * c;
  m[o + 6] = uz * c - rz * s;
  m[o + 7] = 0;
  m[o + 8] = nx * size;
  m[o + 9] = ny * size;
  m[o + 10] = nz * size;
  m[o + 11] = 0;
  m[o + 12] = p[at] ?? 0;
  m[o + 13] = p[at + 1] ?? 0;
  m[o + 14] = p[at + 2] ?? 0;
  m[o + 15] = 1;
}

import type { Vec3 } from '../contracts';
import { Familiar } from './familiar';
import { chance, settle } from './land';
import { apart, clamp, lit, type Sea } from './sea';

const { cos, hypot, max, PI, sin, sqrt } = Math;
/** Metres round somebody in which it goes dark: when they take their time, and when they don't. */
const CALM = 7;
const HASTE = 15;
/** Seconds of keeping still after which they are only part of the roof. */
const STILL = 4.5;

export interface Hanging {
  /** Where on the roof. */
  readonly at: Vec3;
  readonly turn: number;
  readonly size: number;
  light: number;
  /** Seconds before it dares to light up again. */
  hush: number;
}

/** The night sky of a hall: clumps of threads along its roof, each with drops of light on it. */
export class Hangfire {
  readonly clumps: Hanging[] = [];
  far = Infinity;
  /** Share of them that are lit, from 0 to 1. */
  lit = 1;
  /** Set for one frame, when a good many of them have gone out or have come back. */
  act: 'out' | 'back' | null = null;
  /** What they make of the explorer. Whoever looks after them may know better. */
  familiar = new Familiar();
  private still = 0;
  private dark = false;

  constructor(
    readonly at: Vec3,
    readonly radius: number,
    private readonly count: number,
    private readonly seed: number,
  ) {}

  get seated(): boolean {
    return this.clumps.length > 0;
  }

  /** Hang them from the rock. `roof` says how high it is over a point, or null where it is not loaded. */
  settle(roof: (x: number, z: number) => number | null): void {
    const { at, radius, count, seed, clumps } = this;
    const middle = roof(at[0], at[2]);
    if (middle === null) return;
    for (let i = 0; i < count; i++) {
      // Thick in some places and thin in others, and never on a grid.
      const knot = i % 5;
      const a = 2 * PI * chance(seed + knot * 7.1) + 1.7 * (chance(seed + i * 1.3) - 0.5);
      const out =
        radius * sqrt(clamp(chance(seed + knot * 3.7) * 0.7 + chance(i * 5.9 + seed) * 0.4));
      const [x, z] = [at[0] + cos(a) * out, at[2] + sin(a) * out];
      const y = roof(x, z);
      if (y === null || y < at[1] + 2) continue;
      const turn = chance(i * 2.7 + seed) * 2 * PI;
      const size = 0.7 + 0.65 * chance(i * 9.1 + seed);
      clumps.push({ at: [x, y + 0.04, z], turn, size, light: 1, hush: 0 });
    }
  }

  update(sea: Sea, dt: number, eye: Vec3): void {
    const { clumps } = this;
    const { visitor, lamps } = sea;
    this.act = null;
    this.far = Infinity;
    const pace = hypot(...visitor.velocity);
    this.still = pace < 0.4 && visitor.noise < 0.2 ? this.still + dt : 0;
    const { known } = this.familiar;
    const minds = this.still > STILL ? 0 : pace > 1.7 || visitor.noise > 0.3 ? HASTE : CALM;
    const reach = minds * (1 - 0.6 * known);
    let on = 0;
    for (const one of clumps) {
      const low: Vec3 = [one.at[0], one.at[1] - 1.4 * one.size, one.at[2]];
      const off = apart(low, eye);
      this.far = Math.min(this.far, off);
      this.familiar.meets(off);
      const near = visitor.under ? apart(low, visitor.position) : Infinity;
      // A lamp held on it is as bad as somebody right underneath.
      if (near < reach || (reach > 0 && lit(lamps, low) > 0.3 + 0.5 * known))
        one.hush = 1.2 + max(0, HASTE - near) * 0.22;
      else one.hush = max(0, one.hush - dt);
      const dark = one.hush > 0;
      one.light = settle(one.light, dark ? 0 : 1, dark ? 9 : 1.1, dt);
      on += one.light;
    }
    this.lit = clumps.length ? on / clumps.length : 1;
    if (!this.dark && this.lit < 0.55) {
      this.dark = true;
      this.act = 'out';
    } else if (this.dark && this.lit > 0.9) {
      this.dark = false;
      this.act = 'back';
    }
  }
}

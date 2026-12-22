import type { Vec3 } from '../contracts';
import { apart, lit, type Sea } from './sea';

interface Rooted {
  readonly at: Vec3;
  readonly turn: number;
  readonly size: number;
  out: number;
  /** Seconds before it draws in, or before it dares to come out. */
  wait: number;
  shy: number;
}

/**
 * Rooted animals that open in the dark. Lamplight, or anything coming at them quickly, draws them
 * in, and the alarm runs from each to its neighbours.
 */
export class Bed {
  readonly each: readonly Rooted[];
  readonly middle: Vec3;
  /** Set for one frame, when most of the bed draws in at once. */
  hush = false;
  private alarm = 0;

  constructor(
    [x, , z]: Vec3,
    readonly radius: number,
    count: number,
    seed: number,
    floor: (x: number, z: number) => number | null,
  ) {
    const each: Rooted[] = [];
    let high = 0;
    for (let i = 0; i < count * 2 && each.length < count; i++) {
      const turn = i * 2.39996 + seed;
      const wide = radius * Math.sqrt((i + 0.6) / (count * 1.35));
      const wobble = 0.45 * Math.sin(i * 7.7 + seed);
      const px = x + Math.cos(turn) * wide + wobble;
      const pz = z + Math.sin(turn) * wide * 0.8 - wobble;
      const y = floor(px, pz);
      const beside = floor(px + 0.6, pz);
      // They want a level seat and a metre or two of water.
      if (y === null || beside === null || y > -1.6 || Math.abs(y - beside) > 0.62) continue;
      each.push({
        at: [px, y - 0.03, pz],
        turn,
        size: 0.75 + 0.75 * Math.abs(Math.sin(i * 3.1 + seed)),
        out: 0,
        wait: 0,
        shy: 0,
      });
      high += y;
    }
    this.each = each;
    this.middle = [x, each.length ? high / each.length : -5, z];
  }

  update(sea: Sea, dt: number): void {
    const { visitor, lamps, dark } = sea;
    this.hush = false;
    this.alarm = Math.max(0, this.alarm - dt);
    // Half shut by day.
    const want = 0.34 + 0.66 * dark;
    let started = 0;
    for (const one of this.each) {
      const far = visitor.near ? apart(one.at, visitor.position) : Infinity;
      const bright = dark > 0.25 && lit(lamps, one.at) > 0.12;
      const rush = far < 1 + 0.9 * Math.min(4, visitor.speed) + 3 * visitor.noise;
      if (bright || rush) {
        if (one.shy <= 0 && one.out > 0.3) {
          // A little later for each step away, so that it runs through them as a wave.
          one.wait = Math.min(0.9, far * 0.06);
          started++;
        }
        one.shy = 3.5 + (one.turn % 2);
      }
      one.shy = Math.max(0, one.shy - dt);
      one.wait = Math.max(0, one.wait - dt);
      const goal = one.shy > 0 && one.wait <= 0 ? 0.06 : one.shy > 0 ? one.out : want;
      const rate = goal < one.out ? 7 : 0.45;
      one.out += (goal - one.out) * (1 - Math.exp(-rate * dt));
    }
    if (started > Math.max(2, this.each.length * 0.18) && this.alarm <= 0) {
      this.alarm = 12;
      this.hush = true;
    }
  }
}

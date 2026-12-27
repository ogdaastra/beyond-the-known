import type { Vec3 } from '../contracts';
import { dread, felt, within } from './neighbours';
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
 * Rooted animals that open in the dark. Lamplight, anything coming at them quickly, or the push of
 * a large body going over draws them in, and the alarm runs from each to its neighbours.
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
    // Families of seven or so, the oldest in the middle of each, with bare ground between.
    const families = Math.max(1, Math.round(count / 7));
    for (let i = 0; i < count * 2 && each.length < count; i++) {
      const family = i % families;
      const born = Math.floor(i / families);
      const round = family * 2.39996 + seed;
      const wide = radius * Math.sqrt((family + 0.35) / families);
      const turn = born * 2.39996 + family + seed;
      const apiece = born ? 0.34 + 0.42 * Math.sqrt(born) + 0.16 * Math.sin(i * 7.7) : 0;
      const px = x + Math.cos(round) * wide + Math.cos(turn) * apiece;
      const pz = z + Math.sin(round) * wide * 0.8 + Math.sin(turn) * apiece;
      const y = floor(px, pz);
      const beside = floor(px + 0.6, pz);
      // They want a level seat and a metre or two of water.
      if (y === null || beside === null || y > -1.6 || Math.abs(y - beside) > 0.62) continue;
      each.push({
        at: [px, y - 0.03, pz],
        turn,
        size: (born ? 1.35 - 0.09 * Math.min(8, born) : 1.8) + 0.2 * Math.sin(i * 3.1 + seed),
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
    const { visitor, lamps, dark, around } = sea;
    this.hush = false;
    this.alarm = Math.max(0, this.alarm - dt);
    const [, deep] = this.middle;
    const shaken = felt(deep);
    // Half shut by day, and by any light in rough weather. Whatever a storm has left is worth
    // opening for at any hour.
    const usual = (0.55 + 0.45 * dark) * (1 - 0.35 * around.storm * shaken);
    const fed = usual + (1 - usual) * around.stirred * shaken;
    const giant = within(this.middle, around.giants, this.radius);
    const passing = giant ?? within(this.middle, around.hunters, this.radius - 4);
    const push = giant ? giant.reach : 3;
    let started = 0;
    for (const one of this.each) {
      const far = visitor.near ? apart(one.at, visitor.position) : Infinity;
      const bright = dark > 0.25 && lit(lamps, one.at) > 0.12;
      const rush = far < 1 + 0.9 * Math.min(4, visitor.speed) + 3 * visitor.noise;
      const pushed =
        around.clap * shaken > 0.8 || (passing !== null && apart(one.at, passing.position) < push);
      if (bright || rush || pushed) {
        if (one.shy <= 0 && one.out > 0.3) {
          // A little later for each step away, so that it runs through them as a wave.
          one.wait = pushed && !rush ? (one.turn % 1) * 0.5 : Math.min(0.9, far * 0.06);
          started++;
        }
        one.shy = 3.5 + (one.turn % 2);
      }
      one.shy = Math.max(0, one.shy - dt);
      one.wait = Math.max(0, one.wait - dt);
      // They draw in one after another as a storm comes, and stay in until it has gone.
      const want = fed * (1 - 0.92 * dread(around, deep, (one.turn * 0.618) % 1));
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

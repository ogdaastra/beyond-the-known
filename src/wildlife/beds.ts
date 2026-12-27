import type { Vec3 } from '../contracts';
import { Familiar } from './familiar';
import { dread, felt, within } from './neighbours';
import { apart, ease, lit, type Sea } from './sea';

interface Rooted {
  readonly at: Vec3;
  readonly turn: number;
  readonly size: number;
  out: number;
  /** Seconds before it draws in, or before it dares to come out. */
  wait: number;
  shy: number;
  /** How far it bends over towards somebody, as the sine of that, east and south. */
  readonly lean: [number, number];
}

/** How well they have to know somebody to bend towards them, how far they do, and from how far off. */
const BENDS = 0.45;
const BENT = 0.42;
const SEES = 4.6;

/**
 * Rooted animals that open in the dark. Lamplight, anything coming at them quickly, or the push of
 * a large body going over draws them in, and the alarm runs from each to its neighbours.
 */
export class Bed {
  readonly each: readonly Rooted[];
  readonly middle: Vec3;
  /** Set for one frame, when most of the bed draws in at once. */
  hush = false;
  /** What they make of the explorer. Whoever looks after them may know better. */
  familiar = new Familiar();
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
        lean: [0, 0],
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
    const { known } = this.familiar;
    const at = visitor.position;
    // Somebody who has been here often, and has nothing to do. All of them would like a look.
    const looks =
      visitor.near && !visitor.craft && (visitor.rest ?? 0) > 2.5
        ? BENT * ease(known, BENDS, 0.9)
        : 0;
    for (const one of this.each) {
      const far = visitor.near ? apart(one.at, visitor.position) : Infinity;
      this.familiar.meets(far);
      const bright = dark > 0.25 && lit(lamps, one.at) > 0.12 + 0.6 * known;
      const minds = 1 + 0.9 * Math.min(4, visitor.speed) + 3 * visitor.noise;
      const rush = far < minds * (1 - 0.75 * known);
      const pushed =
        around.clap * shaken > 0.8 || (passing !== null && apart(one.at, passing.position) < push);
      if (bright || rush || pushed) {
        if (one.shy <= 0 && one.out > 0.3) {
          // A little later for each step away, so that it runs through them as a wave.
          one.wait = pushed && !rush ? (one.turn % 1) * 0.5 : Math.min(0.9, far * 0.06);
          started++;
        }
        one.shy = (3.5 + (one.turn % 2)) * (1 - 0.5 * known);
      }
      one.shy = Math.max(0, one.shy - dt);
      one.wait = Math.max(0, one.wait - dt);
      // They draw in one after another as a storm comes, and stay in until it has gone.
      const want = fed * (1 - 0.92 * dread(around, deep, (one.turn * 0.618) % 1));
      const goal = one.shy > 0 && one.wait <= 0 ? 0.06 : one.shy > 0 ? one.out : want;
      const rate = goal < one.out ? 7 : 0.45;
      one.out += (goal - one.out) * (1 - Math.exp(-rate * dt));
      // The nearest bend furthest, and each comes round in its own time.
      const most = looks && one.shy <= 0 ? looks * (1 - ease(far, 1.2, SEES)) : 0;
      const { lean } = one;
      if (!most && !lean[0] && !lean[1]) continue;
      const flat = Math.max(0.3, Math.hypot(at[0] - one.at[0], at[2] - one.at[2]));
      const slow = 1 - Math.exp(-(0.5 + 0.35 * (one.turn % 1)) * dt);
      lean[0] += ((most * (at[0] - one.at[0])) / flat - lean[0]) * slow;
      lean[1] += ((most * (at[2] - one.at[2])) / flat - lean[1]) * slow;
      if (Math.abs(lean[0]) + Math.abs(lean[1]) < 1e-4) lean.fill(0);
    }
    if (started > Math.max(2, this.each.length * 0.18) && this.alarm <= 0) {
      this.alarm = 12;
      this.hush = true;
    }
  }
}

import type { LargeBody, Mount, Whereabout } from '../contracts';
import type { Colossus } from './colossus';
import { REACH } from './giant-bodies';
import type { GreatOne } from './great-one';
import type { Hoopback } from './hoopback';
import { flipperTip } from './mounts';
import type { Overcast } from './overcast';
import type { Point } from './round';
import { ease } from './sea';
import type { Stoop } from './stoop';
import type { Underhill } from './underhill';

const { cos, hypot, max, min, sin } = Math;

/** Metres before the place where it opens its mouth at which it begins to hold itself still, and is. */
const [STIRS, STILL] = [16, 4];

/** How far one that greets somebody at `near` metres already holds itself still, from 0 to 1. */
export const held = (far: number, near: number): number =>
  1 - ease(far, near + STILL, near + STIRS);

type Still = () => number;
/** A place on the body at rest, wherever that has got to. */
const on =
  (mount: Mount, x: number, y: number, z: number): Whereabout =>
  (out) => {
    mount.place(x, y, z, out);
  };
/** Whatever is part of every one of them: how near it is, and how still. */
const body = (
  one: { readonly far: number },
  still: Still,
  { beats, ...rest }: Omit<LargeBody, 'far' | 'still' | 'beats'> & { readonly beats: () => number },
): LargeBody => ({
  ...rest,
  get beats() {
    return beats();
  },
  get far() {
    return one.far;
  },
  get still() {
    return still();
  },
});

/** Thirty-six metres, with the end of its tail a whole street behind its heart. */
export function colossusBody(one: Colossus, mount: Mount, still: Still): LargeBody {
  const at: Point = [0, 0, 0];
  const flipper =
    (pair: number, side: 1 | -1): Whereabout =>
    (out) => {
      flipperTip(one.beat, pair, side, at);
      mount.place(...at, out);
    };
  return body(one, still, {
    ...{ beats: () => 5.2, pace: 0.9, chest: on(mount, 0, -0.3, -6) },
    limbs: [on(mount, 0, 0, -34.5), flipper(0, 1), flipper(0, -1), flipper(3, 1), flipper(3, -1)],
  });
}

/** The longest of all, with the slowest heart. */
export function greatBody(one: GreatOne, mount: Mount, still: Still): LargeBody {
  const fin =
    (side: 1 | -1): Whereabout =>
    (out) => {
      const stroke = one.beat * 0.55 - 0.6;
      const lean = 0.07 * cos(stroke) + 0.31 * cos(stroke - 1) - 0.03;
      mount.place(side * 5.4 * cos(lean), -0.75 + 4.2 * sin(lean), -21.9 - 0.4 * sin(stroke), out);
    };
  return body(one, still, {
    ...{ beats: () => 6.4, pace: 0.8, chest: on(mount, 0, 0, -8) },
    limbs: [on(mount, 0, 0, -50), fin(1), fin(-1), on(mount, 0, 0, -36)],
  });
}

/** It has no fins. What moves the water is a leg at a time, and each is silent for as long as it stands. */
export function hoopbackBody(one: Hoopback, mount: Mount, still: Still): LargeBody {
  return body(one, still, {
    ...{ beats: () => 4.4, pace: 1, chest: on(mount, 0, 0, 1.5) },
    // Hind feet first.
    limbs: [4, 5, 0, 1].map((i): Whereabout => (out) => {
      const foot = one.feet[i];
      if (!foot) return;
      for (const k of [0, 1, 2] as const) out[k] = foot.at[k];
      out[1] += foot.lift + 0.4;
    }),
  });
}

/** As wide as others are long, so it is heard on both sides at once. */
export function overcastBody(one: Overcast, mount: Mount, still: Still): LargeBody {
  return body(one, still, {
    ...{ beats: () => 3.8, pace: 1.05, chest: on(mount, 0, 0, 0) },
    limbs: [on(mount, 10.6, 0, -4), on(mount, -10.6, 0, -4), on(mount, 0, 0, -11.5)],
  });
}

/** While it is asleep it moves no water, and all that gives it away is its heart. */
export function underhillBody(one: Underhill, mount: Mount, still: Still): LargeBody {
  return body(one, still, {
    ...{ beats: () => 7 - 2.5 * one.wake, pace: 0.88, chest: on(mount, 0, 0, -6.5) },
    limbs: [on(mount, 0, 0, -17.5), on(mount, 2.5, -0.5, -6), on(mount, -2.5, -0.5, -6)],
  });
}

/** A hunter. Its heart goes as fast as its patience does, and stops for nobody once it has roared. */
export function stoopBody(one: Stoop): LargeBody {
  const { spine, temper, rover } = one;
  /** So far back along it, and so far out to its left. */
  const beside =
    (joint: number, aside: () => number): Whereabout =>
    (out) => {
      const at = spine[joint];
      const { nose } = rover;
      if (!at) return;
      const [level, wide] = [max(0.1, hypot(nose[0], nose[2])), aside()];
      out[0] = at[0] + (nose[2] / level) * wide;
      out[1] = at[1];
      out[2] = at[2] - (nose[0] / level) * wide;
    };
  const last = spine.length - 1;
  const back = last * REACH;
  const swings = () => (0.02 + 0.1 * one.push) * (back - 3) * sin(one.beat - back * 0.5);
  const fin = (side: 1 | -1) => beside(3, () => side * (3.4 - 2.4 * one.fold));
  const holds = () => {
    const { mood, eased, clock, nature, roared } = temper;
    const roars = nature.roars ?? 0;
    if (mood !== 'warning' || eased || clock > roars || roared < clock) return 0;
    return ease(clock, roars - 3, roars - 0.6);
  };
  const beats = () => {
    if (temper.mood === 'striking') return 1.1;
    return temper.mood === 'warning' ? 2.3 - 0.9 * min(1, temper.rise) : 2.6;
  };
  return body(one, holds, {
    ...{ beats, pace: 1.12, chest: beside(3, () => 0) },
    limbs: [beside(last, swings), fin(1), fin(-1)],
  });
}

import type { Vec3 } from '../contracts';

const { abs, cos, max, min, sin } = Math;
const clamp = (value: number) => max(0, min(1, value));
const ease = (value: number, from: number, to: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Water that lies in layers over the slopes. None of it is ever quite level. */
interface Sheet {
  readonly y: number;
  /** Metres that it goes up and down by, from one part of the sea to another. */
  readonly rolls: number;
  readonly seed: number;
  /** Where the bed goes down further, it does too: `by` metres, over so many round that place. */
  readonly dips?: readonly (readonly [x: number, z: number, by: number, wide: number])[];
}

/** Two places at which the water is suddenly colder. Sound bends away from them, and hardly any gets through. */
const colds: readonly Sheet[] = [
  { y: -38, rolls: 1.6, seed: 1.3 },
  { y: -83, rolls: 1.8, seed: 4.1, dips: [[150, -590, 21, 85]] },
];
/** Between the two there is one depth that sound does not find its way out of again. It goes on for ever. */
const channel: Sheet = { y: -60, rolls: 1.5, seed: 2.6 };

/** Metres from the middle of a cold layer to where all of it is on the other side. */
const THICK = 1.3;
/** Metres of water that there have to be under it before it begins to be there, and for all of it. */
const ROOM = [5, 12] as const;
/** Somebody who lies on the bed is not under the land yet. */
const SUNK = 2;
/** Metres of water that the channel needs under it, which is only out in the open. */
const OPEN = [9, 20] as const;
/** Metres from the channel in which all of it is heard, and at which nothing more is. */
const [WITHIN, PAST] = [1.6, 6];

const heightOf = ({ y, rolls, seed, dips = [] }: Sheet, x: number, z: number): number => {
  let at = y + rolls * sin(x / 71 + seed) * cos(z / 93 + 2 * seed);
  for (const [a, b, by, wide] of dips)
    at -= by * (1 - ease(Math.hypot(x - a, z - b), 0.4 * wide, wide * 1.4));
  return at;
};

/** A cold layer, seen from somewhere. */
export interface Cold {
  /** The height that it is at there. */
  readonly y: number;
  /** How much of a layer it is, from 0 to 1. */
  readonly much: number;
}

/** What lies in layers in the open sea, and what that does to anybody who listens. */
export class Strata {
  constructor(
    /** The bed under the open sea, or null where nothing is known of it. */
    private readonly bed: (x: number, z: number) => number | null,
  ) {}

  private strength(y: number, [x, at, z]: Vec3, [least, all]: readonly [number, number]): number {
    const bed = this.bed(x, z);
    // Under the land there is other water, which has nothing to do with this.
    return bed === null || at < bed - SUNK ? 0 : ease(y - bed, least, all);
  }

  /** How much of a cold layer there is between two places, from 0 to 1. It is the same both ways. */
  between(a: Vec3, b: Vec3): number {
    let most = 0;
    for (const sheet of colds) {
      const [up, down] = a[1] > b[1] ? [a, b] : [b, a];
      const over = clamp((up[1] - heightOf(sheet, up[0], up[2])) / THICK);
      const y = heightOf(sheet, down[0], down[2]);
      const under = clamp((y - down[1]) / THICK);
      // Most of the time everybody is on the same side, and then nobody has to ask for the bed.
      if (over > 0 && under > 0) most = max(most, over * under * this.strength(y, down, ROOM));
    }
    return most;
  }

  /** The next cold layer below somebody, or above them, or null. */
  next(at: Vec3, way: 'below' | 'above'): Cold | null {
    let best: Cold | null = null;
    for (const sheet of colds) {
      const y = heightOf(sheet, at[0], at[2]);
      if (way === 'below' ? y >= at[1] : y <= at[1]) continue;
      if (best && abs(best.y - at[1]) < abs(y - at[1])) continue;
      const much = this.strength(y, at, ROOM);
      if (much > 0) best = { y, much };
    }
    return best;
  }

  /** The same for whoever listens: it only takes away what comes down from above. */
  over(source: Vec3, ear: Vec3): number {
    return source[1] > ear[1] ? this.between(source, ear) : 0;
  }

  /** Every cold layer at one place, for whoever draws them. */
  sheets(x: number, z: number): readonly Cold[] {
    return colds.map((sheet) => {
      const y = heightOf(sheet, x, z);
      return { y, much: this.strength(y, [x, y, z], ROOM) };
    });
  }

  /** Moves a goal back to the side of the layer that somebody is on already. */
  keep(at: Vec3, goal: [number, number, number], clear: number): void {
    for (const sheet of colds) {
      const y = heightOf(sheet, at[0], at[2]);
      if (at[1] > y) goal[1] = max(goal[1], min(at[1], y + clear));
      else goal[1] = min(goal[1], max(at[1], y - clear));
    }
  }

  /** How much of the channel somebody is in, from 0 to 1. */
  channel(at: Vec3): number {
    const y = heightOf(channel, at[0], at[2]);
    const off = abs(at[1] - y);
    return off >= PAST ? 0 : (1 - ease(off, WITHIN, PAST)) * this.strength(y, at, OPEN);
  }

  /** The height of the channel there. */
  static channelAt(x: number, z: number): number {
    return heightOf(channel, x, z);
  }
}

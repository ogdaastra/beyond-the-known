import type { Vec3 } from '../contracts';
import { noise } from './field-sounds';

const { log, max, min, round } = Math;

/** Where a sound is heard. `open` gives nothing back. */
export type Place =
  'open' | 'gully' | 'stone' | 'hall' | 'room' | 'cabin' | 'water' | 'flooded' | 'cavern' | 'deeps';

export interface Echo {
  /** How long it takes to die away. */
  readonly seconds: number;
  /** Seconds until the nearest wall answers. */
  readonly wall: number;
  /** 0 keeps every edge. Towards 1 only the low part comes back. */
  readonly dull: number;
  readonly level: number;
  /** Metres a sound goes between two walls, in a place of this kind that answers just like this. */
  readonly free?: number;
  /** How fast the answer fades with distance: as fast as the sound at 1, and in a closed place far less. */
  readonly fades: number;
}
export const echoes: Readonly<Record<Exclude<Place, 'open'>, Echo>> = {
  gully: { seconds: 0.9, wall: 0.052, dull: 0.72, level: 0.3, fades: 0.55 },
  stone: { seconds: 1.7, wall: 0.019, dull: 0.6, level: 0.62, free: 6, fades: 0.55 },
  hall: { seconds: 4.2, wall: 0.17, dull: 0.8, level: 0.5, fades: 0.6 },
  room: { seconds: 0.42, wall: 0.006, dull: 0.45, level: 0.5, free: 2.6, fades: 0.3 },
  cabin: { seconds: 0.16, wall: 0.003, dull: 0.7, level: 0.55, fades: 0.5 },
  water: { seconds: 1.3, wall: 0.012, dull: 0.93, level: 0.5, fades: 0.8 },
  flooded: { seconds: 2.6, wall: 0.024, dull: 0.9, level: 0.85, fades: 0.7 },
  cavern: { seconds: 4.4, wall: 0.045, dull: 0.84, level: 1, free: 10, fades: 0.75 },
  deeps: { seconds: 5.4, wall: 0.13, dull: 0.9, level: 0.9, fades: 0.7 },
};

/**
 * What is far off is heard by way of every slope, wave and layer of water between, so more of it is
 * answer than sound. It is there wherever nothing stands round the ear.
 */
export const distances = {
  land: { seconds: 2.4, wall: 0.07, dull: 0.86, level: 0.4, fades: 0.75 },
  sea: { seconds: 3.4, wall: 0.03, dull: 0.94, level: 0.36, fades: 0.75 },
} as const satisfies Readonly<Record<string, Echo>>;

/** One step in size is so many times as wide, and places come in no more than these. */
const STEP = 1.7;
const SMALLEST = -1;
const LARGEST = 2;
/** Shares of a step past the middle between two sizes before it counts as the other one. */
const SURE = 0.15;

/** How many steps larger a place is than others of its kind. `was` is what it was taken for before. */
export function sizeOf(free: number, usual: number, was: number | null = null): number {
  const steps = log(free / usual) / log(STEP);
  if (was !== null && Math.abs(steps - was) < 0.5 + SURE) return was;
  return max(SMALLEST, min(LARGEST, round(steps)));
}

/** Of a larger place each wall answers later, and all of them for longer. */
export function sized(echo: Echo, size: number): Echo {
  if (!size) return echo;
  const by = STEP ** size;
  return {
    ...echo,
    seconds: min(6, echo.seconds * by ** (echo.free && echo.free > 8 ? 0.7 : 0.85)),
    wall: echo.wall * by,
    level: echo.level * by ** -0.55,
  };
}

/** What a room with nothing in it answers like, and in how many steps it gets from there to furnished. */
const BARE = { seconds: 1.3, dull: 0.28, level: 0.85 } as const;
export const EMPTIEST = 3;

/**
 * The same place with less in it. Every soft thing takes its share of the sound each time that it comes
 * by, so the first rug does more than the last chair.
 */
export function emptied(echo: Echo, step: number): Echo {
  if (!step) return echo;
  const furnished = 1 - step / EMPTIEST;
  const slide = (bare: number, full: number) => bare + (full - bare) * furnished;
  return {
    ...echo,
    seconds: 1 / slide(1 / BARE.seconds, 1 / echo.seconds),
    dull: slide(BARE.dull, echo.dull),
    level: slide(BARE.level, echo.level),
  };
}

/** Eight ways along the ground, each followed by the one at its back, and then up and down. */
export const feelers: readonly Vec3[] = [
  ...[0, 45, 90, 135].flatMap((turn): Vec3[] => {
    const [x, z] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
    return [
      [x, 0, z],
      [-x, 0, -z],
    ];
  }),
  [0, 1, 0],
  [0, -1, 0],
];
/** Metres that a place is felt out to. */
export const FEELS = 40;

/**
 * The metres that a sound goes from wall to wall, on average: four times the volume by the surface. It is
 * the same from everywhere in a place, and a long passage is as large as it is wide. `reach` gives the
 * metres to the wall for each of the `feelers`, or null for none.
 */
export function freePath(reach: (way: Vec3) => number | null): number {
  const far = feelers.map((way) => reach(way));
  const across = (i: number) => 1 / max(0.5, (far[i] ?? FEELS) + (far[i + 1] ?? FEELS));
  const flat = across(0) + across(2) + across(4) + across(6);
  // Two ways across at right angles, twice over.
  return 2 / (flat / 2 + across(8));
}

/** Two sides of one room, made from noise. Each ear gets its own, so it has some width. */
export function answer(context: BaseAudioContext, { seconds, wall, dull }: Echo): AudioBuffer {
  const { sampleRate } = context;
  const length = max(1, Math.floor(sampleRate * (seconds + wall)));
  const buffer = context.createBuffer(2, length, sampleRate);
  for (const side of [0, 1]) {
    const random = noise(1201 + side * 7);
    const samples = buffer.getChannelData(side);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate - wall;
      if (t < 0) continue;
      // The echo loses its edge as it goes round.
      const soft = min(0.985, dull + (1 - dull) * 0.6 * (t / seconds));
      last = last * soft + random() * (1 - soft);
      samples[i] = last * Math.exp((-6 * t) / seconds) * min(1, t / 0.004);
    }
    // A few plain reflections in front of the wash, off no two walls at the same moment.
    for (const [n, level] of [0.5, 0.36, 0.27, 0.19].entries()) {
      const at = Math.floor(sampleRate * wall * (1 + n * 0.73 + side * 0.21));
      if (at < length) samples[at] = (samples[at] ?? 0) + level * (1 - dull);
    }
  }
  return buffer;
}

/** Metres from which a sound is beside the ear, and what the room still adds to it there. */
const BESIDE = 3;
const LEAST = 0.45;

/**
 * How much of a sound a place gives back, where the sound itself comes with `carry / away`. The answer
 * comes from the walls, and those are as near as ever when what makes it is not. So the further off
 * something is, the more of it is answer: that is how an ear knows far from faint.
 */
export function shareOf(away: number, carry: number, fades: number): number {
  const near = LEAST + (1 - LEAST) * min(1, away / BESIDE);
  return near * (carry / max(carry, away)) ** fades;
}

/** Metres from which the open air or sea is heard in a sound, and at which it is all there. */
const BEGINS = 10;
const WHOLE = 60;
/** The part of it that something so far off brings with it in the open. */
export function distanceOf(away: number, carry: number, fades: number): number {
  const t = max(0, min(1, (away - BEGINS) / (WHOLE - BEGINS)));
  return t * shareOf(away, carry, fades);
}

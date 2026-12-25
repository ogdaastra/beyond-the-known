import type { Vec3 } from '../contracts';

/**
 * Weather that belongs to one region and never leaves it: red dust over the broken highland, slow
 * storms over the deep, and mist that the lake under the land breathes out. Rules only. Written out
 * by the clock like the rest of the weather, so a save needs nothing but the hour.
 */

/** Seconds of sky: when the first one begins, from one to the next, and how it comes and goes. */
interface Plan {
  readonly first: number;
  readonly every: number;
  readonly rises: number;
  /** From its beginning until it starts to go. */
  readonly lasts: number;
  readonly sinks: number;
}
/** None of the rounds fits into a day or into another round, so every hour gets its turn. */
const plans = {
  dust: { first: 870, every: 1090, rises: 75, lasts: 330, sinks: 170 },
  swell: { first: 420, every: 1430, rises: 150, lasts: 560, sinks: 160 },
  breath: { first: 260, every: 860, rises: 110, lasts: 390, sinks: 130 },
} as const satisfies Record<string, Plan>;
export type LocalKind = keyof typeof plans;
export const localKinds = Object.keys(plans) as readonly LocalKind[];

/** Seconds for which it can be seen coming. */
export const LOCAL_LEAD = 110;
/** Seconds that dust takes to sink through a metre of water, and the metres it is thinned out in. */
const SINKING = 1.1;
const THINNED = 110;

const { cos, exp, floor, max, min, PI, sin } = Math;
const smooth = (value: number, from: number, to: number) => {
  const t = max(0, min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** From 0 to 1, the same for the same number every time. */
const roll = (n: number) => ((sin(n * 91.7) * 437.5) % 1) ** 2;

/** How much of it there is at this second, from 0 to 1. */
export function localAt(kind: LocalKind, seconds: number): number {
  const { first, every, rises, lasts, sinks } = plans[kind];
  const since = seconds - first;
  if (since <= 0) return 0;
  const n = floor(since / every);
  const t = since - n * every;
  return (0.78 + 0.22 * roll(n)) * smooth(t, 0, rises) * (1 - smooth(t, lasts, lasts + sinks));
}

/** How far it has climbed up the sky before it is overhead. */
export function localFront(kind: LocalKind, seconds: number): number {
  const { first, every, rises } = plans[kind];
  const since = seconds - first;
  if (since < -LOCAL_LEAD) return 0;
  const t = ((since % every) + every) % every;
  // The edge goes over last, when there is as much of it on this side.
  const over = since >= 0 ? 1 - smooth(t, 0.7 * rises, 1.6 * rises) : 0;
  return max(smooth(t - every, -LOCAL_LEAD, 0), over);
}

/** The wind that carries the dust. It drops first, and leaves the dust hanging in still air. */
export function dustWind(seconds: number): number {
  const { first, every, rises, lasts } = plans.dust;
  const since = seconds - first;
  if (since <= 0) return 0;
  const t = since % every;
  return smooth(t, 0, 0.6 * rises) * (1 - smooth(t, lasts - 70, lasts + 20));
}

/** What has settled on the sea is still on its way down long after the air is clear. */
export function siltAt(seconds: number, depth: number): number {
  return localAt('dust', seconds - depth * SINKING) * exp(-depth / THINNED);
}

/** Seconds from one long wave to the next, and metres between their crests. */
export const WAVE = 11;
const LONG = 170;
/** The lake takes as long over a breath as the light over it. */
const BREATH = 24;

/** Where in one of the long waves a place is: 1 under a crest and -1 under a trough. */
export function heaveAt(seconds: number, [x, , z]: Vec3, [wx, wz]: readonly [number, number]) {
  return cos(2 * PI * (seconds / WAVE - (x * wx + z * wz) / LONG));
}

/**
 * Which way the water goes with it, in metres a second. Under a long wave everything goes round in
 * a slow ring and comes back to where it was. Nobody is ever carried off by it.
 */
export function localFlow(
  { swell, breath }: { readonly swell: number; readonly breath: number },
  seconds: number,
  at: Vec3,
  wind: readonly [number, number],
  depth: number,
  out: [number, number, number],
): boolean {
  out[0] = out[1] = out[2] = 0;
  if (swell < 0.01 && breath < 0.01) return false;
  // It takes hold a little way down, so that nobody who floats is tugged about at the surface.
  const reach = smooth(depth, 0.4, 5);
  if (swell >= 0.01) {
    const push = 0.85 * swell * reach * exp(-depth / 60);
    const turn = 2 * PI * (seconds / WAVE - (at[0] * wind[0] + at[2] * wind[1]) / LONG);
    out[0] = wind[0] * push * cos(turn);
    out[2] = wind[1] * push * cos(turn);
    out[1] = -0.35 * push * sin(turn);
  }
  if (breath >= 0.01) out[1] += 0.2 * breath * reach * sin((2 * PI * seconds) / BREATH);
  return true;
}

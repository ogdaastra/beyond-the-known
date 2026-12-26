/** Seconds from one swell to the next. The whole sea keeps to it. */
const BEAT = 12;
/** Seconds that a swell takes to come up under a pair of wings, to carry them, and to let go. */
const [RISE, CARRY, FADE] = [0.45, 1.6, 1.5];
/** Seconds before it comes that the wings start to lift for it. */
const GATHER = 1.7;

const smooth = (t: number) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};
const since = (elapsed: number) => ((elapsed % BEAT) + BEAT) % BEAT;

/** How hard the swell of the sea is pushing, from 0 to 1. For most of a beat it does not. */
export function swell(elapsed: number): number {
  const t = since(elapsed);
  return smooth(t / RISE) * (1 - smooth((t - RISE - CARRY) / FADE));
}

/** The number of the swell that came last. */
export const swellCount = (elapsed: number) => Math.floor(elapsed / BEAT);

/** Whole seconds since the last swell, from 0 to 11. */
export const swellSecond = (elapsed: number) => Math.floor(since(elapsed));

/**
 * Where a wing is that waits for a swell and rides it: up to 1 just before it comes, swept down to
 * -0.7 as it takes hold, and back to 0.
 */
export function wingbeat(elapsed: number): number {
  const t = since(elapsed);
  const up = smooth((t - (BEAT - GATHER)) / GATHER);
  const down = 1 - 1.7 * smooth(t / 0.7);
  return t < CARRY ? down : up - 0.7 * (1 - smooth((t - CARRY) / 2.2));
}

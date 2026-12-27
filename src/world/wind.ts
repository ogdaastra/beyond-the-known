/**
 * Wind that comes and goes. Rules only, written out by the clock like the weather. Everything here is
 * told a moment before it is felt: cloud runs before the wind is down on the ground, and a gust bends
 * what stands upwind before it arrives. The waves that it raises are in `src/core/waves.ts`.
 */

const { max, min, PI, sin } = Math;
const smooth = (value: number, from: number, to: number) => {
  const t = max(0, min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const wave = (seconds: number, every: number, from: number) =>
  sin((2 * PI * seconds) / every + from);

/** Fair weather has windy spells of some minutes: 0 is hardly a breath, and 1 is fresh. */
export function breezeAt(seconds: number): number {
  const spell = 0.62 * wave(seconds, 412, -2.4) + 0.38 * wave(seconds, 163, 0.6);
  return smooth(spell, -0.25, 0.8) * smooth(seconds, 60, 200);
}

/** Seconds by which cloud is ahead of the wind on the ground. */
export const CLOUD_AHEAD = 40;

/** Metres a second at which a gust goes over the land. */
const GUST_SPEED = 9;
/** Metres either way over which a gust is taken to be as steep as it is here. */
const NEAR = 25;

/** A gust comes up fast and dies slowly. */
const surge = (seconds: number, every: number, from: number) => {
  const turn = (2 * PI * seconds) / every + from;
  return sin(turn + 0.55 * sin(turn));
};
/** The wind of this very second, as a share of the steady wind. */
export const gustAt = (seconds: number): number =>
  0.8 +
  0.24 * surge(seconds, 17.3, 0) +
  0.15 * surge(seconds, 9.1, 1.7) +
  0.1 * surge(seconds, 4.7, 4.1);

/** How much stronger that is for every metre downwind, for whatever stands near. */
export const gustSlope = (seconds: number): number =>
  (gustAt(seconds - NEAR / GUST_SPEED) - gustAt(seconds + NEAR / GUST_SPEED)) / (2 * NEAR);

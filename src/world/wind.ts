import type { Vec3 } from '../contracts';

/**
 * Wind that comes and goes, and the sea that it raises. Rules only, written out by the clock like the
 * weather. Everything here is told a moment before it is felt: cloud runs before the wind is down on
 * the ground, a gust bends what stands upwind before it arrives, and the sea is slower than both.
 */

const { cos, exp, max, min, PI, sin } = Math;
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

/** Two seas that cross each other: metres a second, seconds, metres and radians off the wind. */
const seas = [
  { fast: 1.25, every: 5.3, long: 42, off: 0.25 },
  { fast: 0.75, every: 3.7, long: 23, off: -0.6 },
] as const;
/** Metres down at which nothing of a storm is left. */
export const STILL_WATER = 16;

/**
 * How storm waves throw a swimmer about, in metres a second. `depth` is the water over the eye.
 * Everything goes round and comes back, so nobody is carried off, and every metre down there is less.
 */
export function tossAt(
  rough: number,
  seconds: number,
  [x, , z]: Vec3,
  [wx, wz]: readonly [number, number],
  depth: number,
  out: [number, number, number],
): boolean {
  out[0] = out[1] = out[2] = 0;
  const calm = 1 - smooth(depth, 0.45 * STILL_WATER, STILL_WATER);
  if (rough < 0.02 || calm <= 0) return false;
  for (const { fast, every, long, off } of seas) {
    const [ax, az] = [wx * cos(off) - wz * sin(off), wz * cos(off) + wx * sin(off)];
    const push = rough * calm * fast * exp((-2 * PI * max(0, depth)) / long);
    const turn = 2 * PI * (seconds / every - (x * ax + z * az) / long);
    out[0] += ax * push * cos(turn);
    out[2] += az * push * cos(turn);
    // At the surface somebody rides over the waves, and does not go through them.
    out[1] -= push * (0.35 + 0.5 * smooth(depth, 0.3, 2.5)) * sin(turn);
  }
  return true;
}

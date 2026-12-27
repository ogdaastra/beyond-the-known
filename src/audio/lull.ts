import type { Vec3 } from '../contracts';

/** A side that has stopped making a sound, because of what is there. */
export interface Lull {
  /** A unit vector towards whatever it is. */
  readonly way: Vec3;
  /** How quiet it is there, from 0 to 1. */
  readonly much: number;
}

/** Cosines: past the first of them nothing has noticed yet, and within the second everything has. */
const [ASIDE, FACING] = [-0.1, 0.5];

/** How much of a lull is to be heard in a direction, from 0 to 1. */
export function facing([x, y, z]: Vec3, [ax, ay, az]: Vec3): number {
  const t = Math.max(0, Math.min(1, (x * ax + y * ay + z * az - ASIDE) / (FACING - ASIDE)));
  return t * t * (3 - 2 * t);
}

/** How quiet it is in one direction, where it is so quiet all round. It is never less than that. */
export function quietToward(way: Vec3, quiet: number, lulls: readonly Lull[]): number {
  let most = quiet;
  for (const lull of lulls) most = Math.max(most, lull.much * facing(way, lull.way));
  return most;
}

/** A cold layer over the head: how high it is, and how little comes through it, from 0 to 1. */
export interface Lid {
  readonly y: number;
  readonly much: number;
}

/** Heights of a direction, as sines: below the first nothing is missing, and over the second all is. */
const [BELOW, ABOVE] = [-0.45, 0.25];

/** The same under a lid. It is on no side. What is level with the head has lost most of itself too. */
export function quietUnder(way: Vec3, quiet: number, much: number): number {
  const t = Math.max(0, Math.min(1, (way[1] - BELOW) / (ABOVE - BELOW)));
  return Math.max(quiet, much * t * t * (3 - 2 * t));
}

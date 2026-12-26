import type { Vec3 } from '../../contracts';
import { places } from './places';

/**
 * Small natural places on the open bed of the sea and on dry land, each where the ground gives a
 * reason for it. They are what somebody comes past on a long way between the places that were built.
 */
export const waysideKinds = [
  ...(['timber', 'flues', 'slabs', 'eggs', 'sorted'] as const),
  // On dry land.
  ...(['split', 'coil'] as const),
] as const;
export type WaysideKind = (typeof waysideKinds)[number];

export interface Wayside {
  readonly kind: WaysideKind;
  /** Which of its two shapes. */
  readonly look: 0 | 1;
  readonly at: Vec3;
  /** Radians about +Y. */
  readonly heading: number;
  readonly size: number;
  /** It stands in the red country, and is made of the same rock. */
  readonly red?: true;
}

/** Half its length and half its width, where it meets the ground. */
export const stances: Readonly<Record<WaysideKind, readonly [along: number, across: number]>> = {
  timber: [3.2, 1.2],
  flues: [2.2, 2.2],
  slabs: [3.6, 2.4],
  eggs: [1.8, 0.8],
  sorted: [1.5, 1.5],
  split: [1.7, 1.4],
  coil: [2.3, 1.5],
};

export const waysides: readonly Wayside[] = places;

/** What plants and buildings keep clear of. */
export const footprints = waysides.map(({ kind, at, size }) => ({
  at: [at[0], at[2]] as const,
  y: at[1],
  radius: size * (Math.hypot(...stances[kind]) + 0.6),
}));

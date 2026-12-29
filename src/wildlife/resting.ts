import type { Vec3 } from '../contracts';

/** A long level stretch of the open bed, and which way something would lie on it. */
export interface Resting {
  readonly at: Vec3;
  readonly heading: number;
}

/** Written by tools/terrain/scatter/resting.ts. */
export const restings: readonly Resting[] = [
  {
    at: [184, -67.1, -299],
    heading: 2.09,
  },
  {
    at: [408, -36.6, -523],
    heading: 1.31,
  },
  {
    at: [583, -36.6, -551],
    heading: 3.67,
  },
  {
    at: [-621, -37.4, 394],
    heading: 0.26,
  },
  {
    at: [478, -32.3, 184],
    heading: 2.36,
  },
  {
    at: [709, -33.8, 212],
    heading: 3.4,
  },
  {
    at: [429, -38.6, -705],
    heading: 3.67,
  },
  {
    at: [-537, -36.7, -579],
    heading: 3.67,
  },
  {
    at: [639, -32.1, -75],
    heading: 4.71,
  },
  {
    at: [-551, -35.1, 646],
    heading: 2.62,
  },
  {
    at: [-691, -40.2, 576],
    heading: 0.26,
  },
  {
    at: [-712, -37.6, -453],
    heading: 5.76,
  },
  {
    at: [-439, -87.2, -446],
    heading: 4.19,
  },
  {
    at: [-565, -94, -383],
    heading: 5.5,
  },
  {
    at: [-264, -91.3, -628],
    heading: 5.5,
  },
  {
    at: [-131, -86.4, -705],
    heading: 5.24,
  },
  {
    at: [-642, -98.6, 93],
    heading: 2.62,
  },
];

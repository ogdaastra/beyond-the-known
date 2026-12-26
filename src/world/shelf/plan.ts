import type { Vec3 } from '../../contracts';

/** The middle of the shutter, at its foot. It looks east. */
export const gate = [-18, -26, -224] as Vec3;
/** The landing behind it, over the drop. */
export const landing = { at: [-18.35, -25.95, -224] as Vec3, r: 4 };
/** What stands in the drop is cut hollow round this. */
export const hollow = { at: [-30, -39, -224] as Vec3, foot: -52.8 };
/** Pairs of blades, from the landing to the far side: where they stand, and how high they go. */
export const blades = [
  { x: -23.4, top: -19.6 },
  { x: -26.7, top: -21.2 },
  { x: -30, top: -24.4 },
  { x: -33.3, top: -29 },
  { x: -36.7, top: -35 },
] as const;
/** The dish on the bench. */
export const ladle = [0, -26, -224] as Vec3;
/** Four runners that go down over the edge of the shelf, one, two and three parts from each other. */
export const runners = [
  { x: -6.2, top: -6.4, end: -190 },
  { x: -4.05, top: -5, end: -192 },
  { x: 0.25, top: -3.4, end: -201.5 },
  { x: 6.7, top: -4.6, end: -198 },
] as const;
/** The wall of pipes is struck from here. */
export const pile = { at: [8.5, -13, -184] as Vec3, r: 10 };

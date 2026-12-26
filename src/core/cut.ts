/**
 * How rock and metal are cut in the red country: one upright plane, and flat ones across it. The land
 * is baked, the hoops are built and the faces are drawn by the same two angles.
 */
export const cut = {
  /** Which way the upright plane runs, in radians from +X towards +Z. */
  turn: 1.79,
  /** Metres that the flat ones go up for each metre towards +X. */
  lean: 0.13,
} as const;

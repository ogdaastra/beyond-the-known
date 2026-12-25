/**
 * Where the moving and lit parts of the scanner sit on its model, in metres round the grip. The
 * model is made from the same numbers in tools/asset-pipeline/scanner.ts.
 */
export const SCANNER = {
  /** Height of the line that the body, the ring and the light all lie on. */
  axis: 0.074,
  /** The ring at the tip that the light goes through, and the lens behind it. */
  ring: { z: -0.226, radius: 0.0275 },
  lens: -0.206,
  /** The pane over the hand. It leans back so that it faces the eyes. */
  pane: { y: 0.117, z: -0.018, lean: -0.42, wide: 0.106, high: 0.058 },
  /** A row of lamps let into the top of the body, from the front to the back. */
  lamps: { from: -0.172, to: -0.076, count: 8 },
} as const;

/** The top of its body at that point along it, and how that falls away towards the front. */
export const SPINE = 0.0445;
export const spine = (z: number): number => SCANNER.axis + 0.016 + (z + 0.062) * SPINE;

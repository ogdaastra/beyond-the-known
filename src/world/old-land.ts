import type { Vec3 } from '../contracts';

/**
 * Where the ground is just as it was before the last three regions were made: the first region with
 * the works north of it, and the island of the city. Everything new begins past the edge of these.
 */
const same: readonly (readonly [x0: number, z0: number, x1: number, z1: number])[] = [
  [-350, -250, 126, 336],
  [156, 18, 372, 222],
];
/** Metres round a point that have to be the same too, so that a large home is all on old ground. */
const ROUND = 18;

export function sameLand([x, , z]: Vec3): boolean {
  return same.some(
    ([x0, z0, x1, z1]) =>
      x > x0 + ROUND && x < x1 - ROUND && z > z0 + ROUND && z < z1 - ROUND,
  );
}

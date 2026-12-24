import type { Vec3 } from '../contracts';
import { toMouth } from './sounding/plan';

/**
 * Where the ground is just as it was before the last three regions were made: the first region with
 * the works north of it, and the island of the city. Everything new begins past the edge of these.
 */
const same: readonly (readonly [x0: number, z0: number, x1: number, z1: number])[] = [
  [-350, -250, 126, 336],
  [156, 18, 372, 222],
];
/** Where the far land has sunk since the fourth, and where the sea bed round it has changed with it. */
const sank: readonly (readonly [x0: number, z0: number, x1: number, z1: number])[] = [
  [270, -460, 700, -170],
  [370, 370, 720, 730],
  [-540, 462, -215, 768],
  [-215, 490, 215, 768],
  [-690, 390, -500, 530],
];
/** Metres round a point that have to be the same too, so that a large home is all on old ground. */
const ROUND = 18;

/** Metres round the two holes in the floor of the trench where it is not as it was. */
const HOLES = 80;

/** Whether the ground round a point is just as it was in a save from this land. */
export function sameLand(land: number, [x, , z]: Vec3): boolean {
  if (
    sank.some(
      ([x0, z0, x1, z1]) => x > x0 - ROUND && x < x1 + ROUND && z > z0 - ROUND && z < z1 + ROUND,
    )
  )
    return false;
  // The third had all of the rest but the holes. The second was the third without what lies round it.
  if (land === 4) return true;
  if (land === 3) return toMouth(x, z) > HOLES;
  if (land !== 2) return false;
  return same.some(
    ([x0, z0, x1, z1]) => x > x0 + ROUND && x < x1 - ROUND && z > z0 + ROUND && z < z1 - ROUND,
  );
}

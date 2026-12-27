import type { Vec3 } from '../../contracts';

/**
 * Where the caves between the shelf and the deep come out. A little of the gas from under their roofs
 * gets away here, and what makes its own light crowds round the water that comes out with it, so that
 * a mouth can be told from the rest of a slope before it is reached. Each is a foot on the bed.
 */
export const seeps: readonly Vec3[] = [
  // Between the places near the shore.
  [-346, -40, -129],
  [523, -33.4, -4],
  // Along the edge of the shelf.
  [-164, -43.5, -204],
  [30, -41.3, -269],
  [-148, -63.6, -216],
  [-340, -41.6, -252],
  [-324, -61.3, -320],
  [520, -46.9, -128],
];
/** Both ends of the old river as well, where the water runs too fast to let any gas go. */
const mouths: readonly Vec3[] = [...seeps, [-74, -46.4, -116], [14, -28, 482]];
/** Metres from a mouth to where nothing of it is left. */
const ROUND = 14;

/** 1 at the mouth of a cave, and 0 away from all of them. */
export function atMouth(x: number, z: number): number {
  let most = 0;
  for (const [mx, , mz] of mouths) most = Math.max(most, 1 - Math.hypot(x - mx, z - mz) / ROUND);
  return Math.min(1, 1.6 * most);
}

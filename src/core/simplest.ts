import type { BufferGeometry } from 'three';
import { apart, drawn, fewer } from './fewer';
import { canSimplify, simplerShapes, triangles, type SimplerShape } from './simplify';

/** How far the copies stray, as shares of the radius of the shape. */
const STRAYS = [0.006, 0.0125, 0.03, 0.07, 0.15, 0.3] as const;
/** One with more triangles than this share of the one before it is not worth keeping. */
const WORTH = 0.75;

/**
 * Ever simpler copies of a shape, from whichever way of leaving something out gets by with the fewest
 * triangles. This takes too long for a frame, so it is for a worker.
 */
export function simplestShapes(source: BufferGeometry): SimplerShape[] {
  if (!canSimplify(source)) return [];
  const all = simplerShapes(source);
  const known = drawn(source);
  if (!source.boundingSphere) source.computeBoundingSphere();
  const radius = source.boundingSphere?.radius ?? 0;
  if (known && radius > 0)
    for (const { index, error } of fewer(
      known,
      STRAYS.map((share) => share * radius),
    ))
      all.push({ geometry: apart(source, index), error });
  all.sort((a, b) => a.error - b.error);
  let least = triangles(source);
  return all.filter(({ geometry }) => {
    const count = triangles(geometry);
    if (count > least * WORTH) {
      geometry.dispose();
      return false;
    }
    least = count;
    return true;
  });
}

import type { RegionDefinition } from '../contracts';

/**
 * How the regions lie. Each one is a handful of round patches that run into each other, and every
 * place belongs to whichever region reaches it best. So no border is straight, and a region can
 * turn up again a long way from the rest of itself.
 */

export type Shaped = Pick<RegionDefinition, 'bounds' | 'patches' | 'under'>;

const { abs, hypot, max, min, sin } = Math;

/** Metres over which two patches of one region melt together. */
const MELT = 36;
/** Bends the ground under the patches, so that their edges wander. The same for every region. */
const bent: [number, number] = [0, 0];
function bend(x: number, z: number): void {
  bent[0] = x + 15 * sin(z / 47 + 1.4 * sin(x / 83)) + 5 * sin(z / 15 + x / 29);
  bent[1] = z + 15 * sin(x / 53 + 1.7 * sin(z / 71)) + 5 * sin(x / 17 - z / 31);
}

/** Metres to the edge of a region, below zero inside it. */
export function gapTo({ bounds, patches }: Shaped, x: number, z: number): number {
  if (!patches) {
    const u = max(bounds.min[0] - x, x - bounds.max[0]),
      v = max(bounds.min[2] - z, z - bounds.max[2]);
    return u > 0 && v > 0 ? hypot(u, v) : max(u, v);
  }
  bend(x, z);
  let least = Infinity;
  for (const [px, pz, r] of patches) {
    const d = hypot(bent[0] - px, bent[1] - pz) - r;
    const h = max(MELT - abs(least - d), 0) / MELT;
    least = min(least, d) - (least === Infinity ? 0 : h * h * MELT * 0.25);
  }
  return least;
}

const inside = ({ bounds: { min: low, max: high } }: Shaped, x: number, y: number, z: number) =>
  x >= low[0] && x < high[0] && y >= low[1] && y < high[1] && z >= low[2] && z < high[2];

/** The region that a point is in. One that lies under the others comes first where it reaches. */
export function regionOf<T extends Shaped>(
  regions: readonly T[],
  x: number,
  y: number,
  z: number,
): T | null {
  let best: T | null = null,
    least = Infinity;
  for (const region of regions) {
    if (!inside(region, x, y, z)) continue;
    const gap = gapTo(region, x, z);
    if (region.under) {
      if (gap < 0) return region;
    } else if (gap < least) {
      least = gap;
      best = region;
    }
  }
  return best;
}

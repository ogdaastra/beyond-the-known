import type { Presence, RegionDefinition, Vec3 } from '../contracts';

/** Metres short of a place at which it can first be felt. */
const BEFORE = 40;
/** Metres into a place at which nothing of the last one is left. */
const WITHIN = 88;

type Place = Pick<RegionDefinition, 'bounds'> & { readonly id: Presence['region'] };

function apart([x, , z]: Vec3, { bounds: { min, max } }: Place): number {
  return Math.hypot(Math.max(min[0] - x, 0, x - max[0]), Math.max(min[2] - z, 0, z - max[2]));
}

/**
 * How much of each place is around a position. It follows the distance walked and nothing else, so
 * it is slow to start, builds the whole way in, and runs backwards for somebody who turns round.
 *
 * The answer is one list, rewritten by every call.
 */
export function createPresence(places: readonly Place[]) {
  const shares = places.map(({ id }) => ({ region: id, weight: 0 }));
  const gaps = places.map(() => 0);
  return (position: Vec3): readonly Presence[] => {
    places.forEach((place, i) => {
      gaps[i] = apart(position, place);
    });
    for (const [i, share] of shares.entries()) {
      let next = Infinity;
      for (const [j, gap] of gaps.entries()) if (j !== i) next = Math.min(next, gap);
      const t = Math.min(1, Math.max(0, (next - (gaps[i] ?? 0) + BEFORE) / (BEFORE + WITHIN)));
      share.weight = t * t * t * (t * (t * 6 - 15) + 10);
    }
    return shares;
  };
}

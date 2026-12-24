import type { Presence, Vec3 } from '../contracts';
import { gapTo, type Shaped } from './patches';

/** Metres short of a place at which it can first be felt. */
const BEFORE = 40;
/** Metres into a place at which nothing of the last one is left. */
const WITHIN = 88;
/** The same for a place that lies under the others. There is rock between, so it is much closer. */
const UNDER_BEFORE = 4;
const UNDER_WITHIN = 30;

type Place = Shaped & { readonly id: Presence['region'] };

const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const share = (gap: number, before: number, within: number) =>
  ease(Math.min(1, Math.max(0, (before - gap) / (before + within))));

/**
 * How much of each place is around a position. It follows the distance walked and nothing else, so
 * it is slow to start, builds the whole way in, and runs backwards for somebody who turns round.
 *
 * The answer is one list, rewritten by every call.
 */
export function createPresence(places: readonly Place[]) {
  const shares = places.map(({ id }) => ({ region: id, weight: 0 }));
  const gaps = places.map(() => 0);
  return ([x, y, z]: Vec3): readonly Presence[] => {
    let over = 1;
    places.forEach((place, i) => {
      gaps[i] = Math.max(0, gapTo(place, x, z));
      const part = shares[i];
      if (!place.under || !part) return;
      const beneath = y < place.bounds.max[1] && y >= place.bounds.min[1];
      part.weight = beneath ? share(gapTo(place, x, z), UNDER_BEFORE, UNDER_WITHIN) : 0;
      over -= part.weight;
    });
    for (const [i, part] of shares.entries()) {
      if (places[i]?.under) continue;
      let next = Infinity;
      for (const [j, gap] of gaps.entries())
        if (j !== i && !places[j]?.under) next = Math.min(next, gap);
      part.weight = over * share((gaps[i] ?? 0) - next, BEFORE, WITHIN);
    }
    return shares;
  };
}

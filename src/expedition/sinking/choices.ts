import type { Ground, Habitats, HomeSave } from '../habitats';
import { depthOf, land, type Landing, type Site } from './landing';

/** One place that a home could go down to, seen from the page. */
export interface Offer extends Landing {
  readonly site: Site;
  /** Metres of sea over its floor. */
  readonly depth: number;
}

export interface Asking {
  readonly habitats: Habitats;
  /** Everywhere that a home can come down. */
  readonly sites: readonly Site[];
  /** The deepest that the home, the suit and whatever is docked to it can all go. */
  readonly deepest: number;
  /** The land round a place, which may be far from anything that is loaded. */
  ground(site: Site): Promise<Ground>;
  /** How much there is to find near a place that nobody has found yet. */
  worth(site: Site): number;
}

/** Fewer metres than this deeper is not a journey. */
const DEEPER = 8;
/** Without anything deeper, a home may go somewhere about as deep. */
const LEVEL = 4;
/** Metres over the ground between the old place and the new one, and how many count for a find. */
const FAR = 130;
const STRIDE = 220;
/** How many depths are offered, and how many places are tried for each. */
const OFFERS = 3;
const TRIES = 6;

/** Where a home could go from here: up to three depths, shallowest first. */
export async function offers(asking: Asking, saved: HomeSave): Promise<Offer[]> {
  const { habitats, sites, deepest } = asking;
  const now = depthOf(habitats, saved.pieces);
  const away = ({ at }: Site) => Math.hypot(at[0] - saved.origin[0], at[2] - saved.origin[2]);
  const within = (from: number) =>
    sites.filter((site) => {
      const depth = -site.at[1];
      return depth >= from && depth <= deepest && away(site) > FAR;
    });
  const down = within(now + DEEPER);
  const open = down.length ? down : within(Math.max(0, now - LEVEL));
  if (!open.length) return [];
  const depths = open.map(({ at }) => -at[1]);
  const [least, most] = [Math.min(...depths), Math.max(...depths)];
  const bands: Site[][] = Array.from({ length: OFFERS }, () => []);
  for (const site of open) {
    const share = most - least < DEEPER ? 0 : (-site.at[1] - least) / (most - least);
    bands[Math.min(OFFERS - 1, Math.floor(share * OFFERS))]?.push(site);
  }
  const worth = (site: Site) => asking.worth(site) + Math.min(2, away(site) / STRIDE);
  const found = await Promise.all(
    bands.map(async (band) => {
      const best = band
        .map((site) => ({ site, worth: worth(site) }))
        .sort((a, b) => b.worth - a.worth)
        .slice(0, TRIES);
      let rest: Offer | null = null;
      for (const { site } of best) {
        const landing = land(habitats, saved, site, await asking.ground(site));
        if (!landing) continue;
        const depth = depthOf(habitats, landing.saved.pieces);
        if (depth > deepest) continue;
        const offer = { ...landing, site, depth };
        if (!offer.lost.length) return offer;
        if (!rest || offer.lost.length < rest.lost.length) rest = offer;
      }
      return rest;
    }),
  );
  return found.filter((offer) => offer !== null);
}

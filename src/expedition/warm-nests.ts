import type { Vec3 } from '../contracts';
import { HOLLOW } from './cabin-nest';
import type { Expedition } from './expedition';
import type { Home } from './habitats';

/** Something round and padded in a home, for whatever has to be kept warm. */
export interface WarmNest {
  readonly home: number;
  readonly piece: number;
  /** The bottom of its hollow, and the height of the floor under it. */
  readonly at: Vec3;
  readonly floor: number;
  readonly warm: boolean;
}

const EGG = [{ item: 'itm_brood_egg', count: 1 }] as const;
const WEED = [{ item: 'itm_ribbon_weed', count: 1 }] as const;

/** Every nest in every home, and whether its coil is on. */
export const warmNests = (
  { habitats }: Expedition,
  lit: (home: Home) => boolean,
): readonly WarmNest[] =>
  habitats.homes.flatMap((home) =>
    home.pieces
      .filter(({ module }) => habitats.module(module).shape === 'nest')
      .map((piece) => {
        const { x, y, z } = habitats.pose(home, piece);
        const [, floor] = home.toWorld(x, y, z);
        const at = home.toWorld(x, y + HOLLOW, z);
        return { home: home.id, piece: piece.id, at, floor, warm: lit(home) && !home.rationed };
      }),
  );

/** What somebody who raises an animal has about them. */
export const nursery = (kit: Expedition) => ({
  egg: () => kit.pack.count(EGG[0].item) > 0,
  room: () => kit.pack.fits(EGG),
  give: () => kit.pack.fits(EGG) && kit.gather(EGG),
  take: () => kit.spend(EGG),
  food: () => kit.pack.count(WEED[0].item) > 0,
  feed: () => kit.spend(WEED),
});

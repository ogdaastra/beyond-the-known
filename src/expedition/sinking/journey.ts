import type { Vec3 } from '../../contracts';
import type { Expedition } from '../expedition';
import { berthKey, type Ground, type Home, type HomeSave } from '../habitats';
import { land, regained, salvaged, standing, type Landing, type Site } from './landing';

/** Where a home goes: down to a place on the bottom, or back up to where it stood before. */
export type Aim = { readonly to: 'down'; readonly site: Site } | { readonly to: 'back' };

/** How a home would come to rest there, by the ground as it is now. Null if it cannot. */
export function touchdown(
  { habitats }: Expedition,
  home: Home,
  aim: Aim,
  ground: Ground,
): Landing | null {
  const saved = habitats.save(home);
  if (aim.to === 'down') return land(habitats, saved, aim.site, ground);
  return saved.stood ? regained(habitats, saved, saved.stood, ground) : null;
}

/** Whoever is in a home that goes to another place, and how they stand there. */
export interface Rider {
  readonly feet: Vec3;
  readonly yaw: number;
}

/**
 * The home goes to its new place in one step, with everything that belongs to it: what is in its
 * lockers, whatever is docked to it, what lies on its floors, and whoever is in it. Before that it
 * is wholly in the one place, and after it wholly in the other, so it can be saved at any moment.
 */
export function relocate(
  { habitats, fleet, survival, stackSize }: Expedition,
  home: Home,
  aim: Aim,
  landing: Landing,
  rider: Rider,
): { readonly home: Home; readonly rider: Rider } | null {
  const before = habitats.save(home);
  const saved: HomeSave = {
    ...salvaged(habitats, landing, stackSize),
    // It always goes back to where it was built, however many times it has gone down since.
    ...{ stood: aim.to === 'back' ? undefined : (before.stood ?? standing(habitats, before)) },
  };
  const docks = new Set(home.pieces.map((piece) => berthKey(home, piece)));
  const docked = fleet.vessels.flatMap((vessel) =>
    vessel.berth && docks.has(vessel.berth.key) ? [{ vessel, key: vessel.berth.key }] : [],
  );
  const lying = survival.bags.flatMap((bag) =>
    habitats.roomAt(bag.position)?.home === home ? [{ bag, at: home.toLocal(bag.position) }] : [],
  );
  const feet = home.toLocal(rider.feet);
  const moved = habitats.move(saved);
  if (!moved) return null;
  const berths = new Map(habitats.berths().map((berth) => [berth.key, berth]));
  for (const { vessel, key } of docked) {
    const berth = berths.get(key);
    if (!berth) {
      // Its dock has come off. It floats where it was.
      vessel.berth = null;
      continue;
    }
    vessel.position.splice(0, 3, ...berth.at);
    vessel.heading = berth.heading;
    vessel.berth = berth;
  }
  if (lying.length) {
    const moves = new Map(lying.map(({ bag, at }) => [bag, moved.toWorld(...at)]));
    survival.bags = survival.bags.map((bag) => {
      const position = moves.get(bag);
      return position ? { ...bag, position } : bag;
    });
  }
  return {
    home: moved,
    rider: { feet: moved.toWorld(...feet), yaw: rider.yaw + moved.heading - home.heading },
  };
}

import type { ContentService, Vec3 } from '../../contracts';
import type { OpenBench } from '../bench-menu';
import type { Expedition } from '../expedition';
import type { HabitatSystem } from '../habitat-system';
import { berthKey, type Ground, type Home, type Piece } from '../habitats';
import { offers } from './choices';
import { touchdown, type Aim } from './journey';
import { rating, type Site } from './landing';
import { PlugPage, type Limit } from './plug-page';
import { SinkingSystem, type Company } from './sinking-system';
import { sites as places } from './sites';

const sites: readonly Site[] = places.map(([x, y, z, over]) => ({ at: [x, y, z], over }));
/** Metres round a place within which its land is measured. */
const ROUND = 40;
/** Metres from a home that somebody goes to look for something. */
const NEAR = 95;

interface Outside extends Company {
  /** The land round a place that may be a long way off, without going there. */
  survey(at: Vec3, metres: number): Promise<Pick<Ground, 'heightAt'>>;
  /** Everything that can be found, and whether it has been. */
  readonly finds: Pick<ContentService['bundle'], 'discoveries'>;
  found(id: string): boolean;
}

/** Homes that can go down with everybody in them. The plug in the floor is what starts it. */
export function sinkHomes(
  root: HTMLElement,
  kit: Expedition,
  house: HabitatSystem,
  open: OpenBench,
  outside: Outside,
): SinkingSystem {
  const system = new SinkingSystem(root, kit, house, outside);
  const { habitats, fleet, survival } = kit;
  const finds = outside.finds.discoveries.flatMap(({ id, location, deprecated }) =>
    location && !deprecated ? [{ id, at: location.position }] : [],
  );
  const docked = (home: Home) => {
    const keys = new Set(home.pieces.map((piece) => berthKey(home, piece)));
    return fleet.vessels.filter(({ berth }) => berth && keys.has(berth.key));
  };
  /** Nobody is taken where their rooms, their suit or what is docked there would give way. */
  const limit = (home: Home): Limit => {
    const { metres, room } = rating(habitats, home.pieces);
    return [
      { metres, by: `the ${room.toLowerCase()}` },
      { metres: survival.rated, by: 'your suit' },
      ...docked(home).map(({ traits, name }) => ({
        metres: traits.depth,
        by: `the ${name} docked here`,
      })),
    ].reduce((least, one) => (one.metres < least.metres ? one : least));
  };
  const surveyed = async (at: Vec3): Promise<Ground> => {
    const far = await outside.survey(at, ROUND);
    return {
      heightAt: (x, z, below) => far.heightAt(x, z, below),
      depthAt: ([, y]) => Math.max(0, -y),
      blocked: () => false,
      sites: (item) => outside.ground().sites(item),
    };
  };
  house.plug = (home: Home, piece: Piece) => {
    const { metres } = limit(home);
    const page = new PlugPage({
      ...{ kit, home, limit: limit(home) },
      docked: docked(home).flatMap(({ name, berth }) => {
        const at = home.pieces.find((piece) => berthKey(home, piece) === berth?.key);
        return at ? [{ name, at: at.id }] : [];
      }),
      refusal: () => system.refusal(home),
      begin: (aims: readonly Aim[]) => system.begin(home, aims),
      sound: async () => {
        const saved = habitats.save(home);
        const { stood } = home;
        const [down, back] = await Promise.all([
          offers(
            {
              ...{ habitats, sites, deepest: metres },
              ground: ({ at }) => surveyed(at),
              worth: ({ at: [x, y, z] }) =>
                finds.filter(
                  ({ id, at }) =>
                    Math.hypot(at[0] - x, at[2] - z) < NEAR &&
                    Math.abs(at[1] - y) < NEAR / 2 &&
                    !outside.found(id),
                ).length,
            },
            saved,
          ),
          stood &&
            surveyed(stood.origin).then((land) => touchdown(kit, home, { to: 'back' }, land)),
        ]);
        return { down, back: back ?? null };
      },
    });
    const { name } = habitats.module(piece.module);
    open({ name, storage: home.storage, power: home.power, page, beside: home.name }, 'make');
  };
  return system;
}

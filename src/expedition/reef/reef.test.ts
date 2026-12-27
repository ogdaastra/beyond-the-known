import { Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { moduleDefinitionSchema } from '../../contracts';
import { ModelShop, modelOf } from '../habitat-models';
import { Habitats, homeSchema, type Home } from '../habitats';
import { guestsOf, planOf, rowsAt, settle, type Lodger, type Site } from './plan';
import { skinOf } from './seats';
import { settlers } from './settlers';
import { kept, zonesOf } from './zones';
import { ConeGeometry } from 'three';

const files = import.meta.glob<unknown[]>('../../../content/modules/*.json', {
  eager: true,
  import: 'default',
});
const modules = Object.values(files)
  .flat()
  .map((entry) => moduleDefinitionSchema.parse(entry));
const shop = new ModelShop();
const form = new ConeGeometry(0.4, 1, 8).translate(0, 0.5, 0);
const look = (name: string): Lodger => ({
  ...{ stance: settlers[name]?.on === 'side' ? 'wall' : 'up', girth: [0.9, 1.3], form },
  weight: 600,
});
function stand() {
  const habitats = new Habitats(
    modules,
    () => 10,
    () => 0,
  );
  const piece = (id: number, module: string, x: number, z: number, turn: number) => ({
    ...{ id, module, x, y: 0, z, turn, host: null, bay: null, depth: 14 },
  });
  habitats.restore([
    homeSchema.parse({
      ...{ id: 1, origin: [0, -14, 0], heading: 0.4, charge: 60, storage: [] },
      pieces: [
        ...[piece(1, 'hab_room', 0, 0, 0), piece(2, 'hab_airlock', 4.5, 0, 0)],
        ...[piece(3, 'hab_corridor', -5, 0, 0), piece(4, 'hab_room', -10, 0, 0)],
        ...[piece(5, 'hab_window', -10, 4, 3), piece(6, 'hab_corridor', 0, -5, 1)],
        ...[piece(7, 'hab_dome', 0, -10, 0), piece(8, 'hab_dock', -14.5, 0, 2)],
      ],
    }),
  ]);
  const home = habitats.homes[0] as Home;
  const zones = zonesOf(
    habitats,
    home,
    (one) => shop.get(modelOf(habitats.module(one.module))).glass,
  );
  return { habitats, home, zones };
}

it('times', () => {
  const { habitats, home, zones } = stand();
  const guests = guestsOf({ polyps: 0.4, tables: 0.3, whip: 0.2, starlet: 0.1 }, look);
  for (const piece of home.pieces) {
    const t = performance.now();
    const { hull } = shop.get(modelOf(habitats.module(piece.module)));
    const t1 = performance.now();
    if (!hull) throw new Error();
    const { x, y, z, angle } = habitats.pose(home, piece);
    const m = new Matrix4().makeRotationY(angle).setPosition(x, y, z);
    const s = skinOf(hull, 7);
    const skin = {
      each: s.each,
      seats: s.seats.map(({ at, out }) => ({
        at: at.clone().applyMatrix4(m),
        out: out.clone().transformDirection(m),
      })),
    };
    const t2 = performance.now();
    const free = skin.seats.filter(
      ({ at, out }) => !kept(zones, new Vector3().copy(at).addScaledVector(out, 0.07), piece.id),
    );
    const t3 = performance.now();
    const site: Site = {
      ...{ seed: 4 + piece.id, own: piece.id, skin, zones, surface: 14, most: 3.4 },
      ...{ budget: 520, stands: 0.62 },
    };
    const sprigs = planOf(site, guests);
    console.log(
      piece.module,
      hull.getAttribute('position').count / 3,
      skin.seats.length,
      free.length,
      sprigs.length,
      [t1 - t, t2 - t1, t3 - t2, performance.now() - t3].map(Math.round).join(),
      zones.panes.length,
      rowsAt(sprigs, 0.5, m).size,
    );
  }
  expect(settle(new Map([['polyps', 3]]), 5)).toEqual({ polyps: 1 });
}, 60_000);

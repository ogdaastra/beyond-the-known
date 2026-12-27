import { ConeGeometry, Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { moduleDefinitionSchema, type GameServices } from '../../contracts';
import { ModelShop, modelOf } from '../habitat-models';
import { Habitats, homeSchema } from '../habitats';
import { WHOLE } from './age';
import { Reefs, type Garden } from './index';
import { guestsOf, planOf, rowsAt, settle, type Lodger, type Sprig } from './plan';
import { roofOf } from './quarters';
import { skinOf } from './seats';
import { settlers } from './settlers';
import { kept, zonesOf } from './zones';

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
  const [home] = habitats.homes;
  if (!home) throw new Error('No home');
  const zones = zonesOf(
    habitats,
    home,
    (one) => shop.get(modelOf(habitats.module(one.module))).glass,
  );
  return { habitats, home, zones };
}

const FLOOR = -15.4;
/** What is behind a wall has room on every side. */
const THICK = [
  [0.25, 0],
  [-0.25, 0],
  [0, 0.25],
  [0, -0.25],
] as const;
const mixture = { polyps: 0.3, tables: 0.2, whip: 0.2, starlet: 0.1, 'deep-swag': 0.2 };
/** Everything that ever grows on that home, with the piece that each holds on to. */
function grow(settled: Record<string, number> = mixture) {
  const { habitats, home, zones } = stand();
  home.settled = settled;
  const grafts = new Map<string, ReadonlyMap<string, Float32Array>>();
  const garden: Garden = {
    neighbours: () => null,
    lodger: look,
    graft: (id, rows) => (rows ? grafts.set(id, rows) : grafts.delete(id)),
  };
  const sky = { seconds: 50 * WHOLE };
  const reefs = new Reefs(habitats, shop, garden);
  reefs.init({
    ...{ sky, clock: { elapsed: 0 } },
    render: { camera: { position: new Vector3() } },
    world: {
      heightAt: () => FLOOR,
      groundAt: () => ({ y: FLOOR, up: 1, toward: [0, 0], kind: 'sand', damp: 1, open: 1 }),
    },
  } as unknown as GameServices);
  const pass = (seconds: number) => {
    sky.seconds += seconds;
    for (let i = 0; i < 400; i++) reefs.update(1);
  };
  const count = () =>
    [...grafts.values()]
      .flatMap((rows) => [...rows.values()])
      .reduce((n, r) => n + r.length / 16, 0);
  return { habitats, home, zones, reefs, grafts, pass, count, sky };
}

it('leaves every door, window, dock and opening free, and stays outside', () => {
  const { home, habitats, zones, grafts, pass, count } = grow();
  habitats.date(0, 0);
  pass(0);
  expect(count()).toBeGreaterThan(150);
  expect(zones.ways.length).toBeGreaterThan(20);
  // Whatever each of them grows on, it is in nobody's way.
  const free = { ...zones, hulls: new Map() };
  const points = form.getAttribute('position');
  const tip = new Vector3();
  const pose = new Matrix4();
  for (const rows of grafts.values())
    for (const [kind, all] of rows)
      for (let at = 0; at < all.length; at += 16) {
        pose.fromArray(all, at);
        for (let i = 0; i < points.count; i += 3) {
          const [x, y, z] = tip.fromBufferAttribute(points, i).applyMatrix4(pose).toArray();
          const inside = THICK.every(([dx, dz]) => habitats.roomAt([x + dx, y, z + dz]));
          expect(inside, kind).toBe(false);
          expect(kept(free, tip.set(...home.toLocal([x, y, z])), null), kind).toBe(false);
          expect(y).toBeLessThan(0);
        }
      }
});

it('grows on by itself, the same way every time, and never gets less', () => {
  const [one, other] = [grow(), grow()];
  for (const { home, sky } of [one, other])
    for (const piece of home.pieces) piece.since = sky.seconds;
  one.pass(0);
  expect(one.count()).toBe(0);
  let before = 0;
  for (let i = 0; i < 5; i++) {
    one.pass(WHOLE / 4);
    expect(one.count()).toBeGreaterThanOrEqual(before);
    before = one.count();
  }
  // Nobody was there for all that time.
  other.pass((5 * WHOLE) / 4);
  expect(other.count()).toBe(before);
  expect(before).toBeGreaterThan(150);
  expect(other.grafts).toEqual(one.grafts);
});

it('starts again on a room that is added, and leaves the old ones as they are', () => {
  const { habitats, home, grafts, pass, reefs, sky } = grow();
  habitats.date(0, 0);
  pass(0);
  const old = grafts.get('1:4');
  const chair = home.pieces.find(({ id }) => id === 1);
  if (!chair) throw new Error('No room');
  home.pieces = [...home.pieces, { ...chair, id: 9, x: 4.5, z: 9, since: undefined }];
  habitats.date(sky.seconds, sky.seconds);
  pass(1);
  expect(grafts.get('1:4')).toEqual(old);
  expect(grafts.get('1:9')?.size).toBe(0);
  pass(WHOLE);
  expect(grafts.get('1:9')?.size).toBeGreaterThan(0);
  habitats.homes.length = 0;
  reefs.update(1);
  expect(grafts.size).toBe(0);
});

it('takes on what lives around it, and a few strays where nothing does', () => {
  const rich = settle(
    new Map([
      ['tables', 9],
      ['whip', 4],
      ['polyps', 0],
      ['seagrass', 90],
    ]),
    5,
  );
  expect(Object.keys(rich)).toEqual(expect.arrayContaining(['tables', 'whip']));
  expect(rich).not.toHaveProperty('seagrass');
  const bare = settle(new Map(Object.keys(settlers).map((name) => [name, 0])), 5);
  expect(Object.keys(bare)).toHaveLength(5);
  expect(Object.values(bare).reduce((a, b) => a + b)).toBeCloseTo(1, 1);
});

it('puts the plants on the hull, and the first of them first', () => {
  const { habitats, home, zones } = stand();
  const [piece] = home.pieces;
  const hull = piece && shop.get(modelOf(habitats.module(piece.module))).hull;
  if (!hull) throw new Error('No hull');
  const work = planOf(
    {
      ...{ seed: 5, own: piece.id, skin: skinOf(hull, 7), zones, surface: 14 },
      ...{ most: 3.4, budget: 1080, stands: 1.2 },
    },
    guestsOf(mixture, look),
  );
  let plan: readonly Sprig[] | undefined;
  for (let next = work.next(); !plan; next = work.next()) if (next.done) plan = next.value;
  expect(plan.length).toBeGreaterThan(20);
  expect(plan.map(({ born }) => born)).toEqual(plan.map(({ born }) => born).sort((a, b) => a - b));
  // What only grows on a wall hangs on one.
  for (const { kind, pose } of plan)
    if (kind === 'deep-swag') expect(Math.abs(pose.elements[5])).toBeLessThan(0.75);
  const young = rowsAt(plan, 0.3, new Matrix4());
  const grown = rowsAt(plan, 2, new Matrix4());
  const sum = (rows: Map<string, Float32Array>) =>
    [...rows.values()].reduce((n, { length }) => n + length, 0) / 16;
  expect(sum(young)).toBeLessThan(sum(grown));
  expect(sum(grown)).toBe(plan.length);
});

it('knows where on a roof there is room to walk', () => {
  const { habitats, home } = stand();
  const [room] = home.pieces;
  const hull = room && shop.get(modelOf(habitats.module(room.module))).hull;
  if (!hull) throw new Error('No hull');
  const roof = roofOf(home, { x: 0, y: 0, z: 0, angle: 0 }, skinOf(hull, 7));
  if (!roof) throw new Error('No roof');
  const free = (x: number, z: number) => {
    const [wx, , wz] = home.toWorld(x, 0, z);
    return roof.land.clear(wx, wz);
  };
  // All the way round the hub in the middle, and not on that or past the edge.
  for (let a = 0; a < 6.28; a += 0.1)
    expect(free(1.35 * Math.cos(a), 1.35 * Math.sin(a)), a.toFixed(1)).toBe(true);
  expect(free(0, 0)).toBe(false);
  expect(free(3, 0)).toBe(false);
});

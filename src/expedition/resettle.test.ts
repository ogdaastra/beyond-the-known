import { expect, it } from 'vitest';
import {
  itemDefinitionSchema,
  moduleDefinitionSchema,
  vehicleDefinitionSchema,
  type Vec3,
} from '../contracts';
import { Fleet } from './fleet';
import { Habitats, type HomeSave, type Piece } from './habitats';
import { resettle, type Survey } from './resettle';

const read = (files: Record<string, unknown[]>) => Object.values(files).flat();
const modules = read(
  import.meta.glob<unknown[]>('../../content/modules/*.json', { eager: true, import: 'default' }),
).map((m) => moduleDefinitionSchema.parse(m));
const crafts = read(
  import.meta.glob<unknown[]>('../../content/vehicles/*.json', { eager: true, import: 'default' }),
).map((v) => vehicleDefinitionSchema.parse(v));
const items = read(
  import.meta.glob<unknown[]>('../../content/items/*.json', { eager: true, import: 'default' }),
).map((i) => itemDefinitionSchema.parse(i));

/** A beach that shelves away to the north, with a tall rock where there used to be level ground. */
const height = (x: number, z: number) =>
  Math.hypot(x - 40, z - 40) < 14 ? 30 : Math.max(-16, Math.min(6, z / 5));
const survey = (extra: Partial<Survey> = {}): Survey => ({
  heightAt: height,
  depthAt: ([x, y, z]) => (height(x, z) < 0 ? Math.max(0, -y) : 0),
  blocked: () => false,
  sites: () => [],
  load: () => Promise.resolve(),
  landing: [0, 6, 60],
  ...extra,
});

const piece = (id: number, module: string, depth: number, rest: Partial<Piece> = {}): Piece => ({
  ...{ id, module, x: 0, y: 0, z: 0, turn: 0, host: null, bay: null, depth },
  ...rest,
});
const house = (id: number, origin: Vec3): HomeSave => {
  const depth = Math.max(0, -origin[1]);
  return {
    ...{ id, origin: [...origin], heading: 0, charge: 12, title: 'Mine' },
    storage: [{ item: 'itm_iron_slate', count: 5 }],
    pieces: [
      piece(1, 'hab_room', depth),
      piece(2, 'hab_airlock', depth, { x: 4.5 }),
      piece(3, 'hab_locker', depth, { host: 1, bay: 0 }),
      piece(4, 'hab_solar', depth, { y: -0.3, z: -6.5 }),
      piece(5, 'hab_dock', depth, { x: -4.5, turn: 2 }),
    ].filter(({ module }) => depth || module !== 'hab_dock'),
  };
};

function outfit(homes: HomeSave[], vessels: Vec3[] = []) {
  const now = () => 0;
  const habitats = new Habitats(modules, () => 10, now);
  habitats.restore(homes);
  const fleet = new Fleet(
    new Map(crafts.map((one) => [one.id, one])),
    new Map(items.map((one) => [one.id, one])),
    () => 10,
    now,
  );
  fleet.berths = () => habitats.berths();
  for (const [i, position] of vessels.entries()) {
    const definition = crafts.find(({ craft }) => craft === 'manta');
    if (!definition) throw new Error('No vehicle');
    fleet.launch({ definition, at: position, heading: i, problem: null });
  }
  return { habitats, fleet, bags: [] };
}
const nobody = { position: [0, 6, 60], wet: false } as const;

it('moves a home out of the rock, onto its legs, with all that is in it', async () => {
  const kit = outfit([house(1, [40, 6.3, 40])]);
  const ground = survey();
  await resettle(kit, nobody, ground);
  const [home] = kit.habitats.capture();
  if (!home) throw new Error('Lost');
  const [x, y, z] = home.origin;
  expect(Math.hypot(x - 40, z - 40)).toBeGreaterThan(14);
  expect(Math.hypot(x - 40, z - 40)).toBeLessThan(40);
  expect(y - height(x, z)).toBeGreaterThan(0.2);
  expect(y - height(x, z)).toBeLessThan(2.8);
  expect(kit.habitats.homes[0]?.storage.count('itm_iron_slate')).toBe(5);
  expect(home).toMatchObject({ id: 1, title: 'Mine', charge: 12 });
  // The array in its yard follows the ground it stands on.
  const solar = home.pieces.find(({ module }) => module === 'hab_solar');
  expect(y + (solar?.y ?? 0)).toBeCloseTo(height(x, z - 6.5), 5);
});

it('leaves an array far out on its cable where it stands when the home has to move', async () => {
  const saved = house(1, [40, 6.3, 40]);
  saved.pieces.push(piece(9, 'hab_solar', 0, { x: 100, y: 3, z: 50 }));
  const kit = outfit([saved]);
  await resettle(kit, nobody, survey());
  const [home] = kit.habitats.homes;
  const array = home?.pieces.find(({ id }) => id === 9);
  if (!home || !array) throw new Error('Lost');
  expect(Math.hypot(home.origin[0] - 40, home.origin[2] - 40)).toBeGreaterThan(14);
  const [x, y, z] = home.toWorld(array.x, array.y, array.z);
  expect([x, z]).toEqual([expect.closeTo(140, 5), expect.closeTo(90, 5)]);
  expect(y).toBeCloseTo(height(x, z), 5);
});

it('keeps a sealed home in the sea with its dock, and what was held there', async () => {
  const kit = outfit([house(1, [0, -9, -60])], [[-8.52, -7.9, -60]]);
  expect(kit.fleet.vessels[0]?.berth).not.toBeNull();
  const inside: Vec3 = [0.5, -8.98, -59];
  const at = await resettle(kit, { position: inside, wet: false }, survey());
  const [home] = kit.habitats.homes;
  if (!home) throw new Error('Lost');
  expect(home.pieces.every(({ depth }) => depth > 0)).toBe(true);
  const [berth] = kit.habitats.berths();
  expect(kit.fleet.vessels[0]?.position).toEqual(berth?.at);
  // Whoever was in it still is.
  expect(home.toLocal(at)).toEqual([
    expect.closeTo(0.5, 5),
    expect.closeTo(0.02, 5),
    expect.closeTo(1, 5),
  ]);
});

it('sets walkers on dry ground, divers in deep enough water, and hulls clear of the bed', async () => {
  const kit = outfit([], [[0, -15.5, -200]]);
  const [x, y, z] = await resettle(kit, { position: [40, 6, 40], wet: false }, survey());
  expect(y).toBeCloseTo(height(x, z), 0);
  expect(y).toBeLessThan(7);
  const diver = await resettle(kit, { position: [0, -30, -100], wet: true }, survey());
  expect(diver[1]).toBeGreaterThan(-15.5);
  expect(kit.fleet.vessels[0]?.position[1]).toBeCloseTo(-14.7);
});

it('puts a rover on ground that carries it, with whoever is in it, and ends its course', async () => {
  const kit = outfit([]);
  const definition = crafts.find(({ craft }) => craft === 'strider');
  if (!definition) throw new Error('No rover');
  const { fleet } = kit;
  const vessel = fleet.launch({ definition, at: [40, 6, 40], heading: 1, problem: null });
  vessel.aboard = { feet: [0, 0.4, 1], yaw: 0 };
  vessel.course = 1;
  const stand = (_craft: string, x: number, z: number, heading: number) =>
    height(x, z) > 0 && height(x, z) < 7
      ? {
          position: [x, height(x, z) + 0.55, z] as Vec3,
          turn: [0, Math.sin(heading / 2), 0, Math.cos(heading / 2)] as const,
        }
      : null;
  const at = await resettle(kit, { position: [40, 8, 40], wet: false }, survey({ stand }));
  const [x, y, z] = vessel.position;
  expect(at).toEqual([x, y, z]);
  expect(Math.hypot(x - 40, z - 40)).toBeGreaterThan(13);
  expect(y).toBeCloseTo(height(x, z) + 0.55);
  expect(vessel.heading).toBeCloseTo(1);
  expect(vessel.course).toBeNull();
  expect(vessel.aboard).not.toBeNull();
});

it('goes back to the landing when there is nowhere nearer, and loses nothing if land is missing', async () => {
  const cliffs = survey({
    heightAt: (x, z) =>
      Math.hypot(x, z - 60) < 40 ? 6 : 6 + 9 * Math.abs(Math.sin(x) + Math.sin(z)),
    depthAt: () => 0,
  });
  const at = await resettle(outfit([]), { position: [900, 6, 900], wet: false }, cliffs);
  expect(Math.hypot(at[0], at[2] - 60)).toBeLessThan(40);

  const kit = outfit([house(1, [40, 6.3, 40]), house(2, [0, 6.3, 45])]);
  const homes = kit.habitats.capture();
  const broken = survey({ load: () => Promise.reject(new Error('Offline')) });
  await expect(resettle(kit, nobody, broken)).rejects.toThrow('Offline');
  expect(kit.habitats.capture()).toEqual(homes);
});

it('leaves everything alone where the land has not changed', async () => {
  // In a cave, which nothing that looks at the ground from above would ever pick.
  const homes = [house(1, [40, 6.3, 40])];
  const kit = outfit(homes, [[60, -2, -30]]);
  const at: Vec3 = [41, 6.4, 41];
  const kept = ([x, , z]: Vec3) => Math.hypot(x - 40, z - 40) < 90;
  expect(await resettle(kit, { position: at, wet: false }, survey({ kept }))).toEqual(at);
  expect(kit.habitats.capture()[0]).toMatchObject({ origin: [40, 6.3, 40] });
  expect(kit.fleet.vessels[0]?.position).toEqual([60, -2, -30]);
});

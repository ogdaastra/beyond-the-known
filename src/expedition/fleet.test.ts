import { beforeEach, expect, it } from 'vitest';
import { itemDefinitionSchema, vehicleDefinitionSchema, type Vec3 } from '../contracts';
import { Fleet, vesselSchema, type Berth, type Waters } from './fleet';
import { Inventory } from './inventory';
import { FLOAT } from './manta';
import { Reserve } from './reserve';

const load = (files: Record<string, unknown[]>) => Object.values(files).flat();
const items = load(
  import.meta.glob<unknown[]>('../../content/items/*.json', { eager: true, import: 'default' }),
).map((entry) => itemDefinitionSchema.parse(entry));
const vehicles = load(
  import.meta.glob<unknown[]>('../../content/vehicles/*.json', { eager: true, import: 'default' }),
).map((entry) => vehicleDefinitionSchema.parse(entry));
const manta = vehicles.find(({ id }) => id === 'veh_manta');
if (!manta) throw new Error('No craft');

let clock = 0;
beforeEach(() => {
  clock = 0;
});
const stack = (item: string) => items.find(({ id }) => id === item)?.stack ?? 10;
const make = () =>
  new Fleet(
    new Map(vehicles.map((vehicle) => [vehicle.id, vehicle])),
    new Map(items.map((item) => [item.id, item])),
    stack,
    () => clock,
  );
/** Open sea over a flat bed. */
const sea = (bed = -20, extra: Partial<Waters> = {}): Waters => ({
  heightAt: () => bed,
  depthAt: ([, y]) => (bed < 0 ? Math.max(0, -y) : 0),
  blocked: () => false,
  ...extra,
});
const north = { eye: [0, 1, 0] as Vec3, look: [0, -0.2, -1] as Vec3 };
const launched = (fleet = make(), waters = sea()) => {
  const proposal = fleet.propose(manta, north, waters);
  expect(proposal.problem).toBeNull();
  return { fleet, vessel: fleet.launch(proposal) };
};
const pack = (...ids: string[]) => {
  const bag = new Inventory(8, stack);
  bag.add(ids.map((item) => ({ item, count: 1 })));
  return bag;
};

it('launches afloat from the shore, and level with a diver', () => {
  const fleet = make();
  const shore = fleet.propose(manta, north, sea());
  expect(shore.at[1]).toBeCloseTo(-FLOAT);
  expect(shore.at[2]).toBeLessThan(-4);
  expect(shore.heading).toBeCloseTo(0);
  const deep = fleet.propose(manta, { eye: [0, -9, 0], look: [1, 0, 0] }, sea());
  expect(deep.at[1]).toBeCloseTo(-9);
  expect(deep.heading).toBeCloseTo(-Math.PI / 2);
  // Never set down in the sand.
  const low = fleet.propose(manta, { eye: [0, -19.5, 0], look: [1, 0, 0] }, sea());
  expect(low.at[1]).toBeGreaterThan(-19);
});

it('says why a launch cannot happen', () => {
  const fleet = make();
  const problem = (waters: Waters) => fleet.propose(manta, north, waters).problem;
  expect(problem(sea(3))).toContain('deep water');
  expect(problem(sea(-0.8))).toContain('deep water');
  expect(problem(sea(-20, { heightAt: () => null }))).toContain('not mapped');
  expect(problem(sea(-20, { blocked: () => true }))).toContain('solid');
  launched(fleet);
  expect(problem(sea())).toContain('Another vehicle');
  for (const x of [20, 40, 60, 80, 100])
    fleet.launch(fleet.propose(manta, { eye: [x, 1, 0], look: north.look }, sea()));
  expect(fleet.propose(manta, { eye: [130, 1, 0], look: north.look }, sea()).problem).toContain(
    'apart first',
  );
});

it('trades one strength for another with each module, and gives it back', () => {
  const { fleet, vessel } = launched();
  const bag = pack('itm_pressure_frame', 'itm_race_fans', 'itm_soft_ducts', 'itm_iron_slate');
  const stock = { ...vessel.traits };
  expect(fleet.fit(vessel, bag, 0)).toBeNull();
  expect(vessel.traits.depth).toBeGreaterThan(stock.depth);
  expect(vessel.traits.speed).toBeLessThan(stock.speed);
  expect(bag.count('itm_pressure_frame')).toBe(0);
  expect(fleet.fit(vessel, bag, 1)).toBeNull();
  expect(vessel.traits.noise).toBeGreaterThan(1);
  expect(vessel.traits.drain).toBeGreaterThan(stock.drain);
  expect(fleet.fit(vessel, bag, 3)).toContain('not made for');
  expect(fleet.unfit(vessel, bag, 0)).toBeNull();
  expect(fleet.unfit(vessel, bag, 1)).toBeNull();
  expect(vessel.traits).toEqual(stock);
  expect(bag.count('itm_race_fans')).toBe(1);
});

it('lets its pilot scan for as long as it has a scanner of its own', () => {
  const { fleet, vessel } = launched();
  expect(vessel.traits.scans).toBe(false);
  const bag = pack('itm_hull_scanner');
  expect(fleet.fit(vessel, bag, 0)).toBeNull();
  expect(vessel.traits.scans).toBe(true);
  expect(fleet.unfit(vessel, bag, 0)).toBeNull();
  expect(vessel.traits.scans).toBe(false);
});

it('keeps one of each module, in as many bays as it has', () => {
  const { fleet, vessel } = launched();
  const bag = pack('itm_sounder', 'itm_wide_lamps', 'itm_long_cell', 'itm_soft_ducts');
  bag.add([{ item: 'itm_sounder', count: 1 }]);
  const index = (item: string) => bag.contents().findIndex((slot) => slot?.item === item);
  expect(fleet.fit(vessel, bag, index('itm_sounder'))).toBeNull();
  expect(fleet.fit(vessel, bag, index('itm_sounder'))).toContain('already');
  expect(fleet.fit(vessel, bag, index('itm_wide_lamps'))).toBeNull();
  expect(fleet.fit(vessel, bag, index('itm_long_cell'))).toBeNull();
  expect(fleet.fit(vessel, bag, index('itm_soft_ducts'))).toContain('in use');
  expect(bag.count('itm_soft_ducts')).toBe(1);
});

it('never drops cargo to take out the module that makes room for it', () => {
  const { fleet, vessel } = launched();
  const bag = pack('itm_cargo_pod');
  expect(fleet.fit(vessel, bag, 0)).toBeNull();
  const { spaces } = vessel.traits;
  expect(spaces).toBeGreaterThan(manta.spaces);
  const full = stack('itm_iron_slate') * spaces;
  vessel.cargo.add([{ item: 'itm_iron_slate', count: full }]);
  expect(fleet.unfit(vessel, bag, 0)).toContain('too full');
  expect(vessel.cargo.count('itm_iron_slate')).toBe(full);
  expect(vessel.bays.count('itm_cargo_pod')).toBe(1);
  expect(bag.count('itm_cargo_pod')).toBe(0);
});

it('comes apart only when it is empty and nobody is flying it', () => {
  const { fleet, vessel } = launched();
  expect(fleet.hold(vessel)).toBeNull();
  vessel.cargo.add([{ item: 'itm_iron_slate', count: 1 }]);
  expect(fleet.hold(vessel)).toContain('hold');
  vessel.cargo.remove([{ item: 'itm_iron_slate', count: 1 }]);
  fleet.fit(vessel, pack('itm_sounder'), 0);
  expect(fleet.hold(vessel)).toContain('modules');
  vessel.piloted = true;
  expect(fleet.hold(vessel)).toContain('controls');
});

it('charges slowly at the surface, and not on the sea bed', () => {
  const { fleet, vessel } = launched();
  vessel.power.charge = 0;
  fleet.settle(vessel);
  clock += 100;
  expect(vessel.power.charge).toBeGreaterThan(4);
  vessel.position[1] = -12;
  vessel.power.charge = 5;
  fleet.settle(vessel);
  clock += 100;
  expect(vessel.power.charge).toBeCloseTo(5);
});

it('lies in whichever dock it comes to rest in', () => {
  const { fleet, vessel } = launched();
  const berth: Berth = {
    key: '1:2',
    at: [30, -12, 5],
    heading: 1,
    power: new Reserve(40, 0, () => clock),
    step: [33, -13, 5],
  };
  fleet.berths = () => [berth];
  expect(fleet.free(berth)).toBe(true);
  vessel.position.splice(0, 3, 30.1, -12, 5);
  fleet.moor();
  expect(vessel.berth).toBe(berth);
  expect(fleet.free(berth)).toBe(false);
  expect(fleet.free(berth, vessel)).toBe(true);
});

it('comes back from a save with its place, state, cargo and modules', () => {
  const { fleet, vessel } = launched();
  fleet.fit(vessel, pack('itm_cargo_pod'), 0);
  vessel.cargo.add([{ item: 'itm_iron_slate', count: 14 }]);
  vessel.position.splice(0, 3, -61, -18.5, -40);
  vessel.heading = 2.1;
  vessel.hull = 0.42;
  vessel.power.charge = 31;
  vessel.piloted = true;
  vessel.lights = false;
  const saved = fleet.capture().map((entry) => vesselSchema.parse(structuredClone(entry)));
  const again = make();
  const [first] = saved;
  if (!first) throw new Error('Nothing saved');
  // A vehicle that a later version dropped is left out, and only one can have its pilot aboard.
  again.restore([...saved, { ...first, id: 2 }, { ...first, id: 3, vehicle: 'veh_gone' }]);
  expect(again.vessels).toHaveLength(2);
  expect(again.capture()[0]).toEqual(saved[0]);
  expect(again.vessels[0]?.traits).toEqual(vessel.traits);
  expect(again.vessels.filter(({ piloted }) => piloted)).toHaveLength(1);
  expect(again.launch(again.propose(manta, north, sea())).id).toBe(3);
});

it('reads a save from before vehicles could be switched off or flown', () => {
  const { fleet } = launched();
  const [entry] = fleet.capture();
  const { piloted, lights, ...older } = entry ?? {};
  expect([piloted, lights]).toEqual([false, true]);
  expect(vesselSchema.parse(older)).toMatchObject({ piloted: false, lights: true });
});

const strider = vehicles.find(({ id }) => id === 'veh_strider');
const rolled = (fleet = make()) => {
  if (!strider) throw new Error('No rover');
  const plan = { definition: strider, at: [4, 9, 2] as Vec3, heading: 1, problem: null };
  return { fleet, vessel: fleet.launch({ ...plan, tilt: [0.1, -0.2] }) };
};

it('keeps a rover as it was left: how it lies, its cradle, its course and who is in it', () => {
  const { fleet, vessel } = rolled();
  expect(vessel.tilt).toEqual([0.1, -0.2]);
  vessel.cradle = { item: 'itm_skimmer', charge: 0.3 };
  vessel.aboard = { feet: [0.2, 0.43, 1], yaw: -1 };
  vessel.course = 2;
  vessel.lit = false;
  expect(fleet.hold(vessel)).toContain('aboard');
  vessel.aboard = null;
  expect(fleet.hold(vessel)).toContain('cradle');
  vessel.aboard = { feet: [0.2, 0.43, 1], yaw: -1 };
  const other = make();
  other.restore(fleet.capture().map((entry) => vesselSchema.parse(structuredClone(entry))));
  expect(other.vessels[0]).toMatchObject({
    tilt: [0.1, -0.2],
    cradle: { item: 'itm_skimmer', charge: 0.3 },
    aboard: { feet: [0.2, 0.43, 1], yaw: -1 },
    course: 2,
    lit: false,
  });
});

it('reads a vehicle saved before there were rovers', () => {
  const { fleet } = launched();
  const [entry] = fleet.capture();
  const older: Record<string, unknown> = { ...entry };
  for (const key of ['tilt', 'aboard', 'course', 'cradle', 'lit'])
    Reflect.deleteProperty(older, key);
  expect(vesselSchema.parse(older)).toEqual(entry);
});

it('charges a rover by daylight while somebody sleeps, and what is in its cradle from its cell', () => {
  const { fleet, vessel } = rolled();
  vessel.power.charge = 40;
  vessel.cradle = { item: 'itm_skimmer', charge: 0 };
  fleet.pass(100, 1);
  const day = vessel.power.charge - 40;
  expect(day).toBeGreaterThan(5);
  expect(vessel.cradle.charge).toBe(1);
  fleet.pass(100, 0);
  const night = vessel.power.charge - 40 - day;
  expect(night).toBeGreaterThan(0);
  expect(night).toBeLessThan(day / 5);
});

it('fits the arms and the jets of a suit, and only a suit', () => {
  const fleet = make();
  const atlas = vehicles.find(({ craft }) => craft === 'atlas');
  if (!atlas) throw new Error('No suit');
  const suit = fleet.launch({ ...fleet.propose(manta, north, sea()), definition: atlas });
  const stock = { ...suit.traits };
  expect(stock).toMatchObject({ cutting: 1, thrust: 1 });
  const made = items.filter(({ fits }) => fits?.vehicle === 'atlas');
  expect(made.length).toBeGreaterThan(3);
  for (const { id, fits } of made) {
    const bag = pack(id);
    expect(fleet.fit(suit, bag, 0), id).toBeNull();
    const { cutting = 1, thrust = 1 } = fits?.effects ?? {};
    expect(suit.traits, id).toMatchObject({ cutting, thrust });
    expect(fleet.unfit(suit, bag, 0), id).toBeNull();
    expect(suit.traits, id).toEqual(stock);
    const { vessel } = launched();
    expect(fleet.fit(vessel, pack(id), 0), id).toContain('not made for');
  }
});

it('saves what is still in the claw as if it lay in the hold', () => {
  const { fleet, vessel } = launched();
  vessel.claw = [{ item: 'itm_iron_slate', count: 2 }];
  for (let i = 0; i < 2; i++)
    expect(fleet.capture()[0]?.cargo).toContainEqual({ item: 'itm_iron_slate', count: 2 });
  // Being saved, which happens every few seconds, does not take it out of the claw.
  expect(vessel.claw).toHaveLength(1);
  expect(vessel.cargo.count('itm_iron_slate')).toBe(0);
});

it('begins with a machine, new or from an old save, and keeps what comes of it', () => {
  const { fleet, vessel } = launched();
  expect(vessel.life?.grown).toBe(0);
  const [saved] = fleet.capture();
  const { life: _, ...old } = saved ?? {};
  const later = make();
  later.restore([vesselSchema.parse(old)]);
  const [again] = later.vessels;
  expect(again?.life?.grown).toBe(0);
  if (again?.life) again.life.company = 9000;
  const last = make();
  last.restore(later.capture().map((one) => vesselSchema.parse(JSON.parse(JSON.stringify(one)))));
  expect(last.vessels[0]?.life?.company).toBe(9000);
});

it('lets part of it get away from a wreck, and into the next one', () => {
  const { fleet, vessel } = launched();
  if (!vessel.life) throw new Error('No life');
  vessel.life.company = 9000;
  fleet.lose(vessel);
  fleet.lose(vessel);
  expect(vessel.life.company).toBe(0);
  expect(fleet.remnant?.company).toBe(4500);
  const later = make();
  later.restore([], fleet.remnant);
  const next = later.launch(later.propose(manta, north, sea()));
  expect(later.settleIn(next)).toBe(true);
  expect(next.life?.company).toBe(4500);
  expect(later.remnant).toBeNull();
  expect(later.settleIn(next)).toBe(false);
});

it('goes by the name on its hull, and keeps that and its paint with the save', () => {
  const { fleet, vessel } = launched();
  expect(vessel.name).toBe('Manta');
  expect(fleet.capture()[0]).not.toHaveProperty('livery');
  vessel.livery?.call('The Dotty');
  vessel.livery?.paint({ skin: 'portaloo' });
  // Every sentence says "the" before it already.
  expect(vessel.name).toBe('Dotty');

  const again = make();
  again.restore(fleet.capture().map((one) => vesselSchema.parse(JSON.parse(JSON.stringify(one)))));
  expect(again.vessels[0]?.name).toBe('Dotty');
  expect(again.vessels[0]?.livery?.worn.skin).toBe('portaloo');
  vessel.livery?.call('The');
  expect(vessel.name).toBe('The');
  vessel.livery?.call(' ');
  expect(vessel.name).toBe('Manta');
});

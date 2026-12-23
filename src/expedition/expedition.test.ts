import { expect, test, vi } from 'vitest';
import type {
  ItemDefinition,
  RecipeDefinition,
  SalvagePart,
  VehicleDefinition,
} from '../contracts';
import { Expedition } from './expedition';

const base = { schemaVersion: 1 as const, description: 'x', icon: 'dust', tint: '#ffffff' };
const items: ItemDefinition[] = [
  { ...base, id: 'sand', name: 'Sand', category: 'mineral', stack: 10 },
  { ...base, id: 'fibre', name: 'Fibre', category: 'organic', stack: 10 },
  { ...base, id: 'glass', name: 'Glass', category: 'component', stack: 10 },
  { ...base, id: 'flask', name: 'Flask', category: 'supply', stack: 5, use: { breath: 0.5 } },
  {
    ...base,
    id: 'frame',
    name: 'Frame',
    category: 'equipment',
    stack: 1,
    equipment: { slot: 'back', effects: { packSlots: 8 } },
  },
  {
    ...base,
    id: 'fins',
    name: 'Fins',
    category: 'equipment',
    stack: 1,
    equipment: { slot: 'feet', effects: { swimSpeed: 1.5 } },
  },
  {
    ...base,
    id: 'soles',
    name: 'Soles',
    category: 'equipment',
    stack: 1,
    equipment: { slot: 'feet', effects: { runSpeed: 1.2 } },
  },
];
const tool = (id: string, toolTier: number, gatherSpeed: number): ItemDefinition => ({
  ...base,
  id,
  name: id,
  category: 'equipment',
  stack: 1,
  equipment: { slot: 'hand', effects: { toolTier, gatherSpeed } },
});
items.push(tool('pick', 1, 1.6), tool('cutter', 2, 1.2));
const glass: RecipeDefinition = {
  schemaVersion: 1,
  id: 'make_glass',
  result: { item: 'glass', count: 1 },
  ingredients: [{ item: 'sand', count: 3 }],
  group: 'components',
  seconds: 1,
  power: 30,
  unlock: 'materials',
};
const fins: RecipeDefinition = {
  ...glass,
  id: 'make_fins',
  result: { item: 'fins', count: 1 },
  ingredients: [{ item: 'fibre', count: 1 }],
  unlock: 'blueprint',
  fragments: 2,
  power: 0,
};
const locker: SalvagePart = {
  part: 'locker',
  label: 'Open',
  toolTier: 0,
  seconds: 1,
  yields: [{ item: 'glass', count: 2 }],
};
const plate: SalvagePart = {
  ...locker,
  part: 'plate',
  yields: [],
  blueprint: 'make_fins',
};
const salvage = ['one', 'two', 'three'].map((id) => ({
  schemaVersion: 1 as const,
  id,
  name: 'Sled',
  model: 'sled',
  at: [0, 0] as [number, number],
  heading: 0,
  parts: [locker, plate],
}));

function setup() {
  let now = 0;
  const emit = vi.fn();
  const kit = new Expedition({ items, recipes: [glass, fins], salvage }, { emit }, () => now);
  return {
    kit,
    emit,
    advance: (seconds: number) => (now += seconds),
    set: (n: number) => (now = n),
  };
}

test('handling every ingredient reveals a recipe once', () => {
  const { kit, emit } = setup();
  expect(kit.known()).toEqual([]);
  kit.gather([{ item: 'sand', count: 2 }]);
  kit.gather([{ item: 'sand', count: 2 }]);
  expect(kit.known().map(({ id }) => id)).toEqual(['make_glass']);
  expect(emit.mock.calls.filter(([type]) => type === 'recipe:learned')).toHaveLength(1);
  expect(kit.learn('make_fins')).toBe(true);
  expect(kit.learn('make_fins')).toBe(false);
});

test('fabrication draws on both stores and spends nothing when it cannot finish', () => {
  const { kit, advance } = setup();
  kit.gather([{ item: 'sand', count: 8 }]);
  kit.stow(0, kit.craft, 2);
  expect(kit.describe(glass, kit.craft)?.ingredients).toEqual([
    { item: 'sand', count: 3, held: 8 },
  ]);
  expect(kit.fabricate(glass, kit.craft)).toBe(true);
  expect([kit.pack.count('sand'), kit.craft.storage.count('sand')]).toEqual([5, 0]);
  expect(kit.pack.count('glass')).toBe(1);
  // The first pane used most of the charge. A flat bench recovers with time.
  expect(kit.describe(glass, kit.craft)?.blocked).toBe('power');
  expect(kit.fabricate(glass, kit.craft)).toBe(false);
  expect(kit.pack.count('sand')).toBe(5);
  advance(120);
  expect(kit.fabricate(glass, kit.craft)).toBe(true);
  advance(1000);
  expect(kit.fabricate(glass, kit.craft)).toBe(false);
  expect(kit.pack.count('sand')).toBe(2);
});

test('a full pack sends the result to the locker, and blocks when both are full', () => {
  const { kit } = setup();
  for (let i = 0; i < 16; i++) kit.gather([{ item: 'sand', count: 10 }]);
  expect(kit.fabricate(glass, kit.craft)).toBe(true);
  expect(kit.craft.storage.count('glass')).toBe(1);
  for (let i = 0; i < 24; i++) kit.craft.storage.addUpTo('fibre', 10);
  kit.craft.storage.takeFrom(0);
  kit.craft.storage.addUpTo('fibre', 10);
  kit.craft.power.charge = 40;
  const before = JSON.stringify([kit.pack.capture(), kit.craft.storage.capture()]);
  expect(kit.describe(glass, kit.craft)?.blocked).toBe('room');
  expect(kit.fabricate(glass, kit.craft)).toBe(false);
  expect(JSON.stringify([kit.pack.capture(), kit.craft.storage.capture()])).toBe(before);
  expect(kit.craft.power.charge).toBe(40);
});

test('a full pack refuses the whole haul', () => {
  const { kit, emit } = setup();
  for (let i = 0; i < 16; i++) kit.pack.add([{ item: 'fibre', count: 10 }]);
  expect(kit.gather([{ item: 'sand', count: 1 }])).toBe(false);
  expect(emit).toHaveBeenLastCalledWith('inventory:full', { item: 'sand' });
});

test('equipment swaps with what it replaces and changes the loadout', () => {
  const { kit } = setup();
  kit.pack.add([
    { item: 'fins', count: 1 },
    { item: 'soles', count: 1 },
  ]);
  expect(kit.equip(0)).toBe(true);
  expect(kit.loadout.swimSpeed).toBe(1.5);
  expect(kit.equip(1)).toBe(true);
  expect(kit.loadout).toMatchObject({ swimSpeed: 1, runSpeed: 1.2 });
  expect(kit.pack.count('fins')).toBe(1);
  expect(kit.unequip('feet')).toBe(true);
  expect(kit.pack.count('soles')).toBe(1);
  expect(kit.unequip('feet')).toBe(false);
});

test('a loaded frame stays on while its slots are in use', () => {
  const { kit } = setup();
  kit.pack.add([{ item: 'frame', count: 1 }]);
  kit.equip(0);
  expect(kit.pack.capacity).toBe(24);
  for (let i = 0; i < 16; i++) kit.pack.add([{ item: 'sand', count: 10 }]);
  const before = kit.pack.capture();
  expect(kit.unequip('back')).toBe(false);
  expect(kit.wornIn('back')?.id).toBe('frame');
  expect(kit.pack.capture()).toEqual(before);
  kit.pack.takeFrom(3);
  expect(kit.unequip('back')).toBe(true);
  expect(kit.pack.capacity).toBe(16);
  expect(kit.pack.count('frame')).toBe(1);
});

test('saves round-trip, reset completely and survive a clock that jumps backwards', () => {
  const { kit, set } = setup();
  set(5000);
  kit.pack.add([{ item: 'frame', count: 1 }]);
  kit.equip(0);
  kit.gather([{ item: 'sand', count: 9 }]);
  kit.learn('make_fins');
  kit.resting.set('dep:3', 6000);
  kit.resting.set('dep:4', 100);
  kit.track('make_glass');
  kit.recover({ id: 'one' }, plate);
  kit.drive = 0.4;
  kit.craft.power.charge = 5;
  const provider = kit.saveProvider();
  const saved = provider.parse(JSON.parse(JSON.stringify(provider.capture())));
  expect(saved.resting).toEqual({ 'dep:3': 6000 });
  kit.reset();
  expect([kit.pack.used, kit.known().length, kit.worn.size, kit.resting.size]).toEqual([
    0, 0, 0, 0,
  ]);
  expect([kit.opened.size, kit.drive]).toEqual([0, 1]);
  provider.restore(saved);
  expect([[...kit.opened], kit.drive]).toEqual([['one:plate'], 0.4]);
  // A save from before wrecks and drives opens with none searched and a full charge.
  expect(provider.parse({ ...saved, opened: undefined, drive: undefined })).toMatchObject({
    opened: [],
    drive: 1,
  });
  set(300);
  kit.settle();
  expect(provider.capture()).toEqual({ ...saved, resting: { 'dep:3': 6000 } });
  set(310);
  expect(kit.craft.power.charge).toBeCloseTo(7);
  expect(() => provider.parse({ pack: [{ item: 'sand', count: -1 }] })).toThrow();
});

test('supplies are used one at a time and only when held', () => {
  const { kit } = setup();
  expect(kit.consume('flask')).toBe(false);
  kit.pack.add([{ item: 'flask', count: 2 }]);
  expect(kit.consume('flask')).toBe(true);
  expect(kit.consume('sand')).toBe(false);
  expect(kit.pack.count('flask')).toBe(1);
});

test('a wreck fixture gives up its contents once, or keeps all of them', () => {
  const { kit } = setup();
  for (let i = 0; i < 16; i++) kit.pack.add([{ item: 'sand', count: 10 }]);
  expect(kit.recover({ id: 'one' }, locker)).toBe(false);
  expect(kit.opened.size).toBe(0);
  kit.pack.takeFrom(3);
  expect(kit.recover({ id: 'one' }, locker)).toBe(true);
  expect(kit.recover({ id: 'one' }, locker)).toBe(false);
  expect(kit.pack.count('glass')).toBe(2);
});

test('a blueprint comes together from any two different plates', () => {
  const { kit, emit } = setup();
  expect(kit.knows(fins)).toBe(false);
  kit.recover({ id: 'three' }, plate);
  kit.recover({ id: 'three' }, plate);
  expect(kit.fragments(fins)).toEqual({ found: 1, needed: 2 });
  expect(kit.knows(fins)).toBe(false);
  kit.recover({ id: 'one' }, plate);
  expect(kit.knows(fins)).toBe(true);
  kit.recover({ id: 'two' }, plate);
  const learned = emit.mock.calls.filter(([event]) => event === 'recipe:learned');
  expect(learned).toHaveLength(1);
});

test('takes up whichever carried tool suits the job', () => {
  const { kit } = setup();
  expect([kit.canWork(0), kit.canWork(1)]).toEqual([true, false]);
  expect(kit.takeUpTool(1)).toBe(false);
  kit.pack.add([
    { item: 'cutter', count: 1 },
    { item: 'pick', count: 1 },
  ]);
  expect(kit.takeUpTool(1)).toBe(true);
  expect(kit.wornIn('hand')?.id).toBe('pick');
  expect(kit.takeUpTool(2)).toBe(true);
  expect(kit.wornIn('hand')?.id).toBe('cutter');
  expect(kit.pack.count('pick')).toBe(1);
  expect(kit.canWork(3)).toBe(false);
});

test('plates give away a vehicle, and only then the modules made for it', () => {
  const craft: VehicleDefinition = {
    ...base,
    id: 'veh_skiff',
    name: 'Skiff',
    craft: 'skiff',
    ingredients: [{ item: 'glass', count: 2 }],
    unlock: 'blueprint',
    fragments: 2,
    depth: 30,
    speed: 6,
    cell: 100,
    drain: 0.4,
    spaces: 4,
    bays: 2,
    lightMetres: 20,
  };
  const pod: ItemDefinition = {
    ...base,
    id: 'pod',
    name: 'Pod',
    category: 'equipment',
    stack: 1,
    fits: { vehicle: 'skiff', effects: { spaces: 4 } },
  };
  const makePod: RecipeDefinition = {
    ...glass,
    id: 'make_pod',
    result: { item: 'pod', count: 1 },
    ingredients: [{ item: 'fibre', count: 1 }],
  };
  const wrecks = salvage.map((sled) => ({
    ...sled,
    parts: [{ ...plate, blueprint: 'veh_skiff' }],
  }));
  const emit = vi.fn();
  const kit = new Expedition(
    { items: [...items, pod], recipes: [glass, makePod], salvage: wrecks, vehicles: [craft] },
    { emit },
    () => 0,
  );
  const learned = () =>
    emit.mock.calls
      .filter(([type]) => type === 'recipe:learned')
      .map(([, detail]) => (detail as { recipe: string }).recipe);
  // Everything for the module is in hand, but there is nothing to fit it to yet.
  kit.gather([{ item: 'fibre', count: 1 }]);
  expect(kit.known()).toEqual([]);
  const [one, two] = wrecks;
  if (!one || !two) throw new Error('No wrecks');
  const part = one.parts[0];
  if (!part) throw new Error('No plate');
  kit.recover(one, part);
  expect(kit.fragments(craft)).toEqual({ found: 1, needed: 2 });
  expect(learned()).toEqual([]);
  kit.recover(two, part);
  expect(kit.knownVehicles()).toEqual([craft]);
  expect(learned()).toEqual(['veh_skiff', 'make_pod']);
  expect(kit.known().map(({ id }) => id)).toEqual(['make_pod']);
});

test('a drive changes places with the one in a cradle, and nothing is lost for want of room', () => {
  const drive = (id: string): ItemDefinition => ({
    ...base,
    id,
    name: id,
    category: 'equipment',
    stack: 1,
    equipment: { slot: 'drive', effects: { driveSpeed: 6 } },
  });
  const kit = new Expedition(
    { items: [...items, drive('short'), drive('long')], recipes: [], salvage: [] },
    { emit: vi.fn() },
    () => 0,
  );
  expect(kit.driveAt()).toBeNull();
  // Out of the cradle and straight into the hands.
  expect(kit.swapDrive('short')).toBe(true);
  expect([kit.driveAt(), kit.loadout.driveSpeed]).toEqual(['short', 6]);
  expect(kit.swapDrive('long')).toBe(true);
  expect(kit.worn.get('drive')).toBe('long');
  expect(kit.pack.used).toBe(0);
  expect(kit.swapDrive(null)).toBe(true);
  expect([kit.driveAt(), kit.loadout.driveSpeed]).toEqual([null, 0]);
  // One that is only carried counts as well.
  kit.gather([{ item: 'short', count: 1 }]);
  expect(kit.driveAt()).toBe('short');
  expect(kit.swapDrive('long')).toBe(true);
  expect([kit.pack.count('short'), kit.worn.get('drive')]).toEqual([0, 'long']);
});

import { expect, test, vi } from 'vitest';
import type { ItemDefinition, RecipeDefinition } from '../contracts';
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
  power: 0,
};

function setup() {
  let now = 0;
  const emit = vi.fn();
  const kit = new Expedition({ items, recipes: [glass, fins] }, { emit }, () => now);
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
  kit.craft.power.charge = 5;
  const provider = kit.saveProvider();
  const saved = provider.parse(JSON.parse(JSON.stringify(provider.capture())));
  expect(saved.resting).toEqual({ 'dep:3': 6000 });
  kit.reset();
  expect([kit.pack.used, kit.known().length, kit.worn.size, kit.resting.size]).toEqual([
    0, 0, 0, 0,
  ]);
  provider.restore(saved);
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

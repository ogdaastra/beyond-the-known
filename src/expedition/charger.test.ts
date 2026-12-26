import { expect, it } from 'vitest';
import type { ItemDefinition } from '../contracts';
import { TypedEventBus } from '../core';
import { BAYS, CELL_POWER, emptyBays, percent, topUp } from './charger';
import { Expedition } from './expedition';
import { Reserve } from './reserve';

const base = { schemaVersion: 1 as const, description: 'x', icon: 'dust', tint: '#ffffff' };
const items: ItemDefinition[] = [
  { ...base, id: 'cell', name: 'Power cell', category: 'supply', stack: 10, use: { charge: 1 } },
  { ...base, id: 'sand', name: 'Sand', category: 'mineral', stack: 1 },
  {
    ...base,
    id: 'sled',
    name: 'Sled',
    category: 'equipment',
    stack: 1,
    equipment: { slot: 'drive', effects: { driveSpeed: 5, driveSeconds: 100 } },
  },
];

function setOut(...pack: (readonly [item: string, count: number, charge?: number])[]) {
  const kit = new Expedition({ items, recipes: [], fragments: [] }, new TypedEventBus(), () => 0);
  kit.pack.add(pack.map(([item, count, charge]) => ({ item, count, charge })));
  return kit;
}
/** A kit with the sled on their hands, and this much left in it. */
function towed(charge: number, ...pack: Parameters<typeof setOut>) {
  const kit = setOut(['sled', 1, charge], ...pack);
  expect(kit.equip(0)).toBe(true);
  return kit;
}
const charges = (kit: Expedition) =>
  kit.pack
    .contents()
    .flatMap((slot) =>
      slot?.item === 'cell' ? Array.from({ length: slot.count }, () => slot.charge ?? 1) : [],
    )
    .sort();

it('fills batteries together, and leaves its source a share of its own', () => {
  const power = new Reserve(100, 0, () => 0);
  const after = topUp([0, 0.5, null, 1], power, 30);
  expect(after).toEqual([0.5, 1, null, 1]);
  expect(100 - power.charge).toBeCloseTo(CELL_POWER);
  // Nothing to do, so nothing changes.
  const full = [1, null, null, null];
  expect(topUp(full, power, 60)).toBe(full);

  const low = new Reserve(100, 0, () => 0);
  low.charge = 33;
  const share = topUp([0, 0, null, null], low, 6000);
  expect(share[0]).toBeCloseTo(3 / CELL_POWER / 2);
  expect(low.charge).toBeCloseTo(30);
  expect(topUp(share, low, 60)).toBe(share);
});

it('never calls a battery empty or full that is not', () => {
  expect([0, 0.002, 0.63, 0.98, 1].map(percent)).toEqual(['0%', '1%', '63%', '98%', '100%']);
});

it('takes the old battery out, and puts the fullest one from the pack in', () => {
  const kit = towed(0.2, ['cell', 1, 0.4], ['cell', 2]);
  expect(kit.eject('drive')).toBeNull();
  // Between the two it has no power at all, and nothing is lost if they stop here.
  expect(kit.drive).toBe(0);
  expect(charges(kit)).toEqual([0.2, 0.4, 1]);
  expect(kit.ownDrive()?.charge).toBe(1);
  kit.insert();
  expect(kit.drive).toBe(1);
  kit.insert();
  expect(charges(kit)).toEqual([0.2, 0.4, 1]);
});

it('says why a battery cannot be changed, and changes nothing', () => {
  expect(towed(0.5).eject('drive')).toMatch(/No power cell/);
  expect(towed(0.5, ['cell', 1, 0]).eject('drive')).toMatch(/empty/);
  expect(towed(0.5, ['cell', 1, 0.3]).eject('drive')).toMatch(/more charge/);
  expect(towed(1, ['cell', 1]).eject('drive')).toMatch(/already charged/);
  const full = towed(0.5, ['cell', 2]);
  full.pack.add(Array.from({ length: full.pack.capacity - 1 }, () => ({ item: 'sand', count: 1 })));
  expect(full.eject('drive')).toMatch(/room/);
  expect(charges(full)).toEqual([1, 1]);
  expect(full.drive).toBe(0.5);
});

it('gives something large only as much of a battery as it can hold', () => {
  const kit = setOut(['cell', 1]);
  expect(kit.drain(0.25)).toBe(0.25);
  expect(charges(kit)).toEqual([0.75]);
  expect(kit.drain(2)).toBe(0.75);
  expect(charges(kit)).toEqual([0]);
  expect(kit.drain(1)).toMatch(/empty/);
});

it('keeps the charge of what is taken off, stored and saved', () => {
  const kit = towed(0.35, ['cell', 1, 0.6]);
  expect(kit.unequip('drive')).toBe(true);
  expect(kit.ownDrive()?.charge).toBeCloseTo(0.35);
  kit.charger = [0.1, null, null, null];
  const saved = kit.saveProvider().capture();
  const other = setOut();
  const provider = other.saveProvider();
  provider.restore(provider.parse(JSON.parse(JSON.stringify(saved))));
  expect(other.ownDrive()?.charge).toBeCloseTo(0.35);
  expect(charges(other)).toEqual([0.6]);
  expect(other.charger).toEqual([0.1, null, null, null]);
});

it('reads a save from before batteries had a charge as one with full batteries', () => {
  const kit = setOut(['cell', 3]);
  const saved = JSON.parse(JSON.stringify(kit.saveProvider().capture())) as unknown;
  expect(JSON.stringify(saved)).not.toMatch(/"charger"|"cells"|"count":3,"charge"/);
  const other = setOut();
  const provider = other.saveProvider();
  provider.restore(provider.parse(saved));
  expect(charges(other)).toEqual([1, 1, 1]);
  expect(other.charger).toEqual(emptyBays);
});

it('does the one thing that makes sense at a charger', () => {
  const kit = setOut(['cell', 1, 0], ['cell', 1, 0.5], ['cell', 1]);
  const power = new Reserve(40, 0, () => 0);
  const tend = (cells = kit.charger) => {
    const done = kit.tend(cells);
    if (typeof done === 'string') throw new Error(done);
    kit.charger = done.cells;
  };
  const label = () => kit.chargerLabel(kit.charger, power).text;
  expect(label()).toBe('Charge 2 power cells');
  tend();
  expect(kit.charger).toEqual([0, 0.5, null, null]);
  expect(charges(kit)).toEqual([1]);
  // Too early, but they can have the best one.
  expect(label()).toBe('Take power cell · 50%');

  kit.charger = [0.7, 1, 1, null];
  expect(label()).toBe('Take 2 power cells · charged');
  tend();
  expect(kit.charger).toEqual([0.7, null, null, null]);
  expect(charges(kit)).toEqual([1, 1, 1]);

  // With no bay free, what is charged makes room for what is not.
  const busy = setOut(['cell', 2, 0]);
  busy.charger = [1, 0.4, 0.4, 0.4];
  expect(busy.chargerLabel(busy.charger, power).text).toBe('Swap power cell for a charged one');
  const swapped = busy.tend(busy.charger);
  expect(swapped).toMatchObject({ cells: [0, 0.4, 0.4, 0.4], gained: 0 });
  expect(charges(busy)).toEqual([0, 1]);

  const none = setOut();
  expect(none.chargerLabel(emptyBays, power)).toMatchObject({ blocked: true });
  expect(none.tend(emptyBays)).toMatch(/Bring/);
  power.charge = 5;
  expect(kit.chargerLabel(kit.charger, power).text).toContain('waiting for power');
  expect(emptyBays).toHaveLength(BAYS);
});

it('charges on the craft while they are somewhere else', () => {
  const kit = setOut();
  kit.charger = [0, null, null, null];
  for (let i = 0; i < 61; i++) kit.charge(1);
  expect(kit.charger[0]).toBe(1);
});

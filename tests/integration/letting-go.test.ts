import { readdirSync, readFileSync } from 'node:fs';
import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import type { DepositDefinition, GameServices, ItemDefinition, Vec3 } from '../../src/contracts';
import { Expedition } from '../../src/expedition/expedition';
import { LettingGo, type Dropped } from '../../src/expedition/letting-go';
import { leftOver, whatIsLeft } from '../../src/expedition/lost-goods';
import { draw, lostShape } from '../../src/expedition/lost-shapes';
import { printed } from '../../src/expedition/printed';

const read = <T>(folder: string): T[] =>
  readdirSync(`content/${folder}`)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => JSON.parse(readFileSync(`content/${folder}/${name}`, 'utf8')) as T | T[]);
const items = read<ItemDefinition>('items');
const deposits = read<DepositDefinition>('deposits');

/** Somebody over a flat bed at 20 m, with things in their pack. */
function diver(inside: Vec3 | null = null) {
  const heeds = new Map<string, (news: never) => void>();
  const bus = {
    on: (name: string, heed: (news: never) => void) => {
      heeds.set(name, heed);
      return () => heeds.delete(name);
    },
    emit: (name: string, news: never) => {
      heeds.get(name)?.(news);
    },
  };
  const camera = new PerspectiveCamera();
  camera.position.set(0, -17, 0);
  camera.updateMatrixWorld();
  const kit = new Expedition(
    { items, recipes: [], modules: [], vehicles: [], fragments: [], experiments: [] },
    bus,
    () => 0,
  );
  const lost: { readonly what: Dropped; readonly from: Vec3; readonly rest: Vec3 }[] = [];
  const decoys: ConstructorParameters<typeof LettingGo>[2] = { spent: null };
  const system = new LettingGo(
    kit,
    { lose: (what, from, rest) => lost.push({ what, from, rest }) },
    decoys,
    () => inside,
    () => 0,
  );
  system.init({
    ...{ bus, render: { camera }, clock: { paused: false, elapsed: 0 } },
    world: { heightAt: () => -20, sampleWater: () => ({ submerged: true }) },
    physics: { raycast: () => null },
  } as unknown as GameServices);
  return { kit, lost, decoys, system };
}

describe('letting go', () => {
  it('puts all of what is thrown away on the ground', () => {
    const { kit, lost } = diver();
    kit.pickUp('itm_solder', 5);
    kit.discard(0);
    expect(kit.pack.count('itm_solder')).toBe(0);
    expect(lost).toHaveLength(3);
    expect(lost.reduce((sum, { what }) => sum + what.count, 0)).toBe(5);
    for (const { from, rest } of lost) {
      expect(rest[1]).toBe(-20);
      expect(from[1]).toBeGreaterThan(rest[1]);
      expect(Math.hypot(rest[0], rest[2])).toBeLessThan(2);
    }
  });

  it('puts it outside if they are in a home', () => {
    const { kit, lost } = diver([0, -17, 0]);
    kit.pickUp('itm_copper_ore', 1);
    kit.discard(0);
    expect(lost).toHaveLength(1);
    expect(Math.hypot(lost[0]?.rest[0] ?? 0, lost[0]?.rest[2] ?? 0)).toBeGreaterThan(5);
  });

  it('lets an empty one slip a little later, but nothing that leaves nothing behind', () => {
    const { kit, lost, system } = diver();
    kit.pickUp('itm_air_flask', 1);
    kit.pickUp('itm_copper_ore', 1);
    kit.consume('itm_air_flask');
    kit.consume('itm_copper_ore');
    system.update(1);
    expect(lost).toHaveLength(0);
    system.update(9);
    expect(lost.map(({ what }) => what)).toEqual([
      { item: 'itm_air_flask', count: 1, spent: true },
    ]);
  });

  it('never swaps a spent lamp while somebody looks at it, unless they do it themselves', () => {
    const { lost, decoys } = diver();
    expect(decoys.spent?.('itm_drift_lamp', [0, -19, -6], false)).toBe(false);
    expect(decoys.spent?.('itm_drift_lamp', [0, -19, 6], false)).toBe(true);
    expect(decoys.spent?.('itm_drift_lamp', [0, -19, -6], true)).toBe(true);
    expect(lost).toHaveLength(2);
  });
});

describe('what lies about', () => {
  it('has a shape of its own, whatever it is', () => {
    const models = new Map(
      deposits.flatMap(({ model, yields }) => yields.map(({ item }) => [item, model] as const)),
    );
    for (const { id, category, icon, deprecated } of items) {
      // What can be printed has a test of its own.
      if (deprecated || (id in printed && !leftOver(id))) continue;
      const model = (category === 'keepsake' ? icon : models.get(id)) ?? null;
      const drawn = draw({ item: id, spent: leftOver(id), model });
      expect(drawn?.solid.getAttribute('position').count ?? 0, id).toBeGreaterThan(60);
    }
  }, 30_000);

  it('lies on the ground, small enough to be carried, and is simpler from far off', () => {
    for (const item of ['itm_pack_frame', 'itm_hull_panel', 'itm_air_flask']) {
      const shape = lostShape({ item, spent: false, model: null });
      const [near, , far] = shape?.levels ?? [];
      near?.computeBoundingBox();
      expect(near?.boundingBox?.min.y).toBeCloseTo(0, 3);
      expect(shape?.half).toBeLessThan(0.27);
      expect(far?.index?.count ?? Infinity).toBeLessThan((near?.index?.count ?? 0) / 2);
    }
  });

  it('is worth something even when it is empty', () => {
    const known = new Set(items.map(({ id }) => id));
    const left = items.filter(({ id }) => leftOver(id));
    expect(left.length).toBeGreaterThan(8);
    for (const { id } of left) expect(known.has(whatIsLeft(id) ?? ''), id).toBe(true);
  });
});

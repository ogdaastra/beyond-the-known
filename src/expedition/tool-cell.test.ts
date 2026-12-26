import { expect, it } from 'vitest';
import type { GameServices, ItemDefinition } from '../contracts';
import { TypedEventBus } from '../core';
import { Expedition } from './expedition';
import { emptyWords, ToolCell } from './tool-cell';

const base = { schemaVersion: 1 as const, description: 'x', icon: 'dust', tint: '#ffffff' };
const items: ItemDefinition[] = [
  { ...base, id: 'cell', name: 'Power cell', category: 'supply', stack: 10, use: { charge: 1 } },
  ...(['cutter', 'pick'] as const).map((id): ItemDefinition => ({
    ...base,
    id,
    name: id === 'pick' ? 'Pick' : 'Arc cutter',
    category: 'equipment',
    stack: 1,
    equipment: {
      slot: 'hand',
      effects: id === 'pick' ? { toolTier: 1 } : { toolTier: 2, cutSeconds: 100 },
    },
  })),
];

function held(charge: number, cells = 1, still = false) {
  const bus = new TypedEventBus();
  const kit = new Expedition({ items, recipes: [], fragments: [] }, bus, () => 0);
  kit.pack.add([{ item: 'cutter', count: 1, charge }]);
  kit.equip(0);
  if (cells) kit.pack.add([{ item: 'cell', count: cells }]);
  const [heard, told]: string[][] = [[], []];
  bus.on('audio:cue', ({ cue }) => heard?.push(cue));
  bus.on('ui:notification', ({ text }) => told?.push(text));
  const tool = new ToolCell(kit, () => still);
  const input = { bindings: () => ({ recharge: ['KeyB'] }) } as unknown as GameServices['input'];
  tool.init({ bus, clock: { paused: false }, input } as unknown as GameServices);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) tool.update(1 / 60);
  };
  return { kit, tool, bus, run, input, heard: heard ?? [], told: told ?? [] };
}

it('warns once when a cutter is low, and once when it is empty', () => {
  const { kit, run, told } = held(0.3);
  run(0.1);
  expect(told).toEqual([]);
  kit.wear(2, 15);
  run(0.5);
  expect(told).toEqual(['Arc cutter charge is low.']);
  kit.wear(2, 50);
  run(0.5);
  expect(told).toHaveLength(2);
  expect(told[1]).toBe('Arc cutter empty. Press B to change its power cell.');
});

it('changes the battery with their hands, and is ready afterwards', () => {
  const { kit, tool, run, heard } = held(0);
  run(0.1);
  expect(tool.wanting).toBe(true);
  expect(tool.recharge()).toBeNull();
  expect(tool.swapping).toBe(true);
  run(0.8);
  expect([heard, kit.canWork(2)]).toEqual([['cell_out'], false]);
  run(1.5);
  expect(heard).toEqual(['cell_out', 'cell_fit']);
  expect([tool.swapping, tool.wanting, kit.canWork(2)]).toEqual([false, false, true]);
});

it('does it at once without the movement', () => {
  const { kit, tool, run } = held(0, 1, true);
  tool.recharge();
  run(1 / 60);
  expect([tool.swapping, kit.canWork(2)]).toEqual([false, true]);
});

it('takes the empty cutter out of the pack to change it', () => {
  const { kit, tool, run } = held(0);
  kit.pack.add([{ item: 'pick', count: 1 }]);
  kit.takeUpTool(1);
  expect(kit.wornIn('hand')?.id).toBe('pick');
  expect(tool.recharge()).toBeNull();
  run(3);
  expect(kit.wornIn('hand')?.id).toBe('cutter');
  expect(kit.canWork(2)).toBe(true);
});

it('leaves a full cutter in the pack, and the pick in the hand', () => {
  const { kit, tool } = held(1);
  kit.pack.add([{ item: 'pick', count: 1 }]);
  kit.takeUpTool(1);
  kit.equip(kit.pack.contents().findIndex((slot) => slot?.item === 'pick'));
  expect(tool.recharge()).toMatch(/already charged/);
  expect(kit.wornIn('hand')?.id).toBe('pick');
});

it('says on the spot what is wrong with a job that needs the cutter', () => {
  const { kit, input } = held(0);
  expect(emptyWords(kit, input, 2)).toBe('Arc cutter empty, press B');
  expect(emptyWords(kit, input, 0)).toBeNull();
  expect(emptyWords(held(0.5).kit, input, 2)).toBeNull();
  expect(emptyWords(held(0, 0).kit, input, 2)).toBe('Arc cutter empty, no charged power cell');
});

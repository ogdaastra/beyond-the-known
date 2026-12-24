import { Group } from 'three';
import { expect, it, vi } from 'vitest';
import { TypedEventBus } from '../core';
import { entityId, puzzleDefinitionSchema, type EntityId } from '../contracts';
import { puzzleSave } from './puzzle-save';
import { ControlBank } from './control-bank';
import { BasinMechanism, basinMechanism } from './mechanism';

function setup() {
  const bus = new TypedEventBus();
  const notifyPuzzleSolved = vi.fn(() => []);
  const targets: EntityId[] = [];
  const release = vi.fn();
  const unit = new BasinMechanism(
    {
      register: (id) => {
        targets.push(id);
        return release;
      },
    },
    [0, 1, 0],
  );
  const removeCollider = vi.fn();
  const scene = new Group();
  unit.init({
    bus,
    render: { add: (part) => scene.add(part), remove: vi.fn() },
    physics: { addCollider: () => ({ id: targets.length }), removeCollider },
    discovery: { notifyPuzzleSolved },
  });
  const use = (index: number) => {
    bus.emit('interaction:performed', { target: targets[index] ?? entityId('other'), verb: 'use' });
  };
  return {
    bus,
    unit,
    scene,
    notifyPuzzleSolved,
    use,
    release,
    removeCollider,
    provider: puzzleSave([unit.binding()]),
  };
}
it('moves its parts there by and by, and at once for a save that is loaded', () => {
  const { unit, scene, use, provider } = setup();
  const start = provider.capture();
  const mark = scene.getObjectByName('basin_control_1');
  if (!mark) throw new Error('No mark');
  const low = mark.position.y;
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) unit.update(1 / 60);
  };
  use(0);
  expect(mark.position.y).toBe(low);
  run(0.1);
  expect(mark.position.y).toBeGreaterThan(low);
  expect(mark.position.y).toBeLessThan(low + 0.19);
  run(1);
  expect(mark.position.y).toBeCloseTo(low + 0.19);
  provider.restore(start);
  expect(mark.position.y).toBeCloseTo(low);
});
it('solves without prior knowledge and latches until restore', () => {
  const { use, notifyPuzzleSolved, provider } = setup();
  const start = provider.capture();
  use(8);
  for (let i = 0; i < 4; i++) use(0);
  expect(provider.capture()).toEqual(start);
  use(2);
  use(1);
  expect(notifyPuzzleSolved).not.toHaveBeenCalled();
  use(2);
  use(2);
  expect(notifyPuzzleSolved).toHaveBeenCalledOnce();
  const solved = provider.capture();
  provider.restore(start);
  provider.restore(solved);
  use(1);
  expect(provider.capture()).toEqual(solved);
  expect(notifyPuzzleSolved).toHaveBeenCalledOnce();
});
it('rejects bad saves and unregisters every target and collider', () => {
  const { unit, release, removeCollider, provider, use } = setup();
  const before = provider.capture();
  expect(() => provider.parse({})).toThrow();
  expect(() => {
    provider.restore({ [Object.keys(before)[0] ?? 'invalid']: [1, 2, 9] });
  }).toThrow();
  unit.dispose();
  unit.dispose();
  use(2);
  expect(provider.capture()).toEqual(before);
  expect(release).toHaveBeenCalledTimes(3);
  expect(removeCollider).toHaveBeenCalledTimes(3);
});

it('checkpoints an action once and never writes back on restore', () => {
  const { bus, use, provider } = setup();
  const checkpoint = vi.fn();
  bus.on('save:requested', checkpoint);
  use(0);
  expect(checkpoint).toHaveBeenCalledWith({ reason: 'checkpoint' });
  provider.restore(provider.capture());
  expect(checkpoint).toHaveBeenCalledOnce();
});

it('emits one local response per accepted action and none on load', () => {
  const { bus, provider, use } = setup();
  const cue = vi.fn<(event: { position: readonly number[] | null }) => void>();
  bus.on('audio:cue', cue);
  use(1);
  provider.restore(provider.capture());
  use(7);
  expect(cue).toHaveBeenCalledOnce();
  expect(cue.mock.calls[0]?.[0].position).toHaveLength(3);
});

it('selects only active basin content and ignores author-facing explanations', () => {
  const interactions = { register: vi.fn() };
  const definition = puzzleDefinitionSchema.parse({
    schemaVersion: 1,
    id: 'puz_basin_upper_conduit',
    region: 'arrival_basin',
    mechanism: 'Test',
    explainedBy: ['unknown'],
    spoilerTier: 0,
  });
  expect(basinMechanism({ puzzle: () => undefined }, interactions, [0, 1, 0])).toBeNull();
  expect(
    basinMechanism(
      { puzzle: () => ({ ...definition, deprecated: true }) },
      interactions,
      [0, 1, 0],
    ),
  ).toBeNull();
  expect(
    basinMechanism({ puzzle: () => ({ ...definition, region: 'other' }) }, interactions, [0, 1, 0]),
  ).toBeNull();
  expect(basinMechanism({ puzzle: () => definition }, interactions, [0, 1, 0])).toBeInstanceOf(
    BasinMechanism,
  );
});
it('supports other control ranges and latches until a validated restore', () => {
  const target = [1, 1];
  const bank = new ControlBank(0, 1, target);
  target[0] = 0;
  expect(bank.advance(2)).toBe(false);
  expect(bank.advance(1)).toBe(true);
  expect(bank.solved).toBe(false);
  const partial = bank.capture();
  expect(bank.advance(0)).toBe(true);
  expect(bank.solved).toBe(true);
  expect(bank.advance(0)).toBe(false);
  for (const bad of [[0, 2], [0], [-1, 0], [0.5, 0], null])
    expect(() => {
      bank.restore(bad);
    }).toThrow();
  expect(bank.solved).toBe(true);
  bank.restore(partial);
  partial[1] = 0;
  expect(bank.at(1)).toBe(1);
  expect(bank.solved).toBe(false);
});

it('validates and latches each independent route using the original save format', () => {
  const second = [2, 1];
  const bank = new ControlBank(1, 3, [1, 2], second);
  second[0] = 3;
  for (const i of [0, 1]) {
    bank.restore([1, 1]);
    expect(bank.advance(i)).toBe(true);
    const state = bank.capture();
    expect(bank.solved).toBe(true);
    expect(bank.advance(1 - i)).toBe(false);
    bank.restore(state);
    expect(bank.solved).toBe(true);
  }
  expect(() => new ControlBank(1, 3, [1, 2], [2, 4])).toThrow();
  expect(() => bank.circuit([2])).toThrow();
});
it('can tune from either direction without altering the original latch or granting evidence early', () => {
  const { provider, unit, use, notifyPuzzleSolved } = setup();
  const start = provider.capture();
  use(0);
  use(0);
  use(1);
  expect(unit.calibrated).toBe(true);
  expect(notifyPuzzleSolved).not.toHaveBeenCalled();
  const alternate = provider.capture();
  use(0);
  expect(unit.calibrated).toBe(false);
  provider.restore(alternate);
  expect(unit.calibrated).toBe(true);
  provider.restore(start);
  expect(unit.calibrated).toBe(false);
  use(1);
  use(2);
  use(2);
  expect(unit.calibrated).toBe(true);
  expect(notifyPuzzleSolved).toHaveBeenCalledOnce();
});

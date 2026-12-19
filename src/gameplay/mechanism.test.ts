import { expect, it, vi } from 'vitest';
import { TypedEventBus } from '../core';
import { entityId, type EntityId } from '../contracts';
import { BasinMechanism } from './mechanism';

function setup() {
  const bus = new TypedEventBus();
  const notifyPuzzleSolved = vi.fn(() => []);
  const targets: EntityId[] = [];
  const release = vi.fn();
  const unit = new BasinMechanism({
    register: (id) => {
      targets.push(id);
      return release;
    },
  });
  const removeCollider = vi.fn();
  unit.init({
    bus,
    render: { add: vi.fn(), remove: vi.fn() },
    physics: { addCollider: () => ({ id: targets.length }), removeCollider },
    discovery: { notifyPuzzleSolved },
  });
  const use = (index: number) => {
    bus.emit('interaction:performed', { target: targets[index] ?? entityId('other'), verb: 'use' });
  };
  return {
    bus,
    unit,
    notifyPuzzleSolved,
    use,
    release,
    removeCollider,
    provider: unit.saveProvider(),
  };
}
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

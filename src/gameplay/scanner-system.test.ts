import { expect, it, vi } from 'vitest';
import {
  saveSlotId,
  discoveryDefinitionSchema,
  discoveryId,
  entityId,
  type GameEventMap,
  type EntityId,
} from '../contracts';
import { TypedEventBus } from '../core';
import mock from '../../content/_mock/discoveries/mock_discoveries.json';
import { ScannerSystem } from './scanner-system';

const a = entityId('test_a');
const b = entityId('test_b');
const id = discoveryId('mock_symbol_a');
const definition = discoveryDefinitionSchema.parse(mock.find((d) => d.id === id));

function setup() {
  const scanner = new ScannerSystem();
  const bus = new TypedEventBus<GameEventMap>();
  const completed = vi.fn();
  bus.on('scanner:scan-completed', completed);
  const clock = { paused: false };
  const isDown = vi.fn(() => true);
  const record = vi.fn(() => true);
  const discovery = vi.fn<() => typeof definition | undefined>(() => definition);
  scanner.init({ bus, clock, input: { isDown }, content: { discovery }, discovery: { record } });
  const remove = scanner.register(a, id);
  const focus = (target: EntityId | null) => {
    bus.emit('interaction:focus-changed', { target, verb: target ? 'scan' : null });
  };
  focus(a);
  return { scanner, bus, clock, isDown, record, discovery, completed, focus, remove };
}

it.each([30, 60, 144])('records a mock scan once per continuous hold at %i fps', (fps) => {
  const { scanner, record, completed, isDown } = setup();
  for (let i = 1; i < fps; i++) scanner.update(1 / fps);
  expect(record).not.toHaveBeenCalled();
  scanner.update(1 / fps);
  scanner.update(2);
  expect(isDown).toHaveBeenCalledWith('scan');
  expect(record).toHaveBeenCalledExactlyOnceWith(id);
  expect(completed).toHaveBeenCalledExactlyOnceWith({ target: a, discovery: id });
  isDown.mockReturnValue(false);
  scanner.update(0.1);
  isDown.mockReturnValue(true);
  record.mockReturnValue(false);
  scanner.update(1);
  expect(completed).toHaveBeenLastCalledWith({ target: a, discovery: null });
});

it('goes on, and does not begin again, when the same target is announced under other words', () => {
  const { scanner, record, completed, focus } = setup();
  scanner.update(0.6);
  focus(a);
  scanner.update(0.4);
  expect(record).toHaveBeenCalledOnce();
  focus(a);
  scanner.update(2);
  expect(completed).toHaveBeenCalledOnce();
});

it('cancels partial holds on release, pause, loss, target change and load', () => {
  const { scanner, bus, record, clock, isDown, focus } = setup();
  scanner.register(b, id);
  scanner.update(0.8);
  isDown.mockReturnValue(false);
  scanner.update(0.1);
  isDown.mockReturnValue(true);
  scanner.update(0.8);
  clock.paused = true;
  scanner.update(2);
  clock.paused = false;
  scanner.update(0.8);
  focus(null);
  scanner.update(2);
  focus(a);
  scanner.update(0.8);
  focus(b);
  scanner.update(0.8);
  bus.emit('save:loaded', { slot: saveSlotId('slot_1') });
  scanner.update(0.8);
  expect(record).not.toHaveBeenCalled();
  scanner.update(0.2);
  expect(record).toHaveBeenCalledOnce();
});

it('reports a scan without adding missing, retired or non-scan evidence', () => {
  const { scanner, discovery, record, completed, focus } = setup();
  for (const value of [
    undefined,
    { ...definition, deprecated: true },
    { ...definition, trigger: 'interact' as const },
  ]) {
    focus(null);
    focus(a);
    discovery.mockReturnValue(value);
    scanner.update(1);
  }
  expect(record).not.toHaveBeenCalled();
  expect(completed).toHaveBeenCalledTimes(3);
  expect(completed).toHaveBeenLastCalledWith({ target: a, discovery: null });
});

it('cleans up on unload and disposal and ignores stale cleanups', () => {
  const { scanner, remove, record, focus } = setup();
  expect(() => scanner.register(a, id)).toThrow(/Duplicate/);
  scanner.update(0.9);
  remove();
  scanner.update(2);
  scanner.register(a, id);
  remove();
  scanner.update(0.1);
  expect(record).not.toHaveBeenCalled();
  scanner.update(0.9);
  scanner.dispose();
  focus(a);
  scanner.update(2);
  expect(record).toHaveBeenCalledOnce();
});

it.each(['scan', 'listen', 'read'] as const)('records what is there to %s', (trigger) => {
  const { scanner, discovery, record } = setup();
  discovery.mockReturnValue({ ...definition, trigger });
  scanner.update(1);
  expect(record).toHaveBeenCalledExactlyOnceWith(id);
  expect(scanner.find(a)).toBe(id);
  expect(scanner.find(b)).toBeNull();
});

it('exposes the actual held fraction and clears it immediately when interrupted', () => {
  const { scanner, clock, isDown, focus } = setup();
  scanner.update(0.4);
  expect(scanner.progress).toBeCloseTo(0.4);
  clock.paused = true;
  scanner.update(1);
  expect(scanner.progress).toBe(0);
  clock.paused = false;
  scanner.update(0.2);
  focus(b);
  expect(scanner.progress).toBe(0);
  scanner.update(1);
  expect(scanner.progress).toBe(0);
  focus(a);
  scanner.update(2);
  expect(scanner.progress).toBe(1);
  isDown.mockReturnValue(false);
  scanner.update(0);
  expect(scanner.progress).toBe(0);
});

import { beforeEach, expect, it, vi } from 'vitest';
import type { GameEventMap, GameServices } from '../contracts';
import { TypedEventBus } from '../core';
import { ClosedEyes } from './closed-eyes';

let bus: TypedEventBus;
let down: boolean;
let free: boolean;
let eyes: ClosedEyes;
const clock = { paused: false };
const heeds = vi.fn<(much: number) => void>();
const changed = vi.fn<(shut: boolean) => void>();
const run = (seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) eyes.update(1 / 60);
};

beforeEach(() => {
  bus = new TypedEventBus();
  [down, free, clock.paused] = [false, true, false];
  heeds.mockReset();
  changed.mockReset();
  bus.on('player:eyes-changed', ({ shut }) => {
    changed(shut);
  });
  eyes = new ClosedEyes({ free: () => free, heeds });
  const input = { isDown: () => down };
  eyes.init({ bus, clock, input } as unknown as GameServices);
});

it('shuts slowly, listens better and better in the dark, and opens at once', () => {
  run(1);
  expect(heeds).not.toHaveBeenCalled();
  down = true;
  run(0.5);
  expect(eyes.shut).toBeCloseTo(0.4, 1);
  expect([eyes.dark, eyes.heed]).toEqual([false, 0]);
  run(1);
  expect(eyes.shut).toBe(1);
  const soon = eyes.heed;
  expect(soon).toBeGreaterThan(0.2);
  run(5);
  expect(eyes.heed).toBeGreaterThan(0.95);
  down = false;
  run(0.6);
  expect(eyes.shut).toBe(0);
  expect(eyes.heed).toBeLessThan(0.1);
  run(2);
  expect(heeds).toHaveBeenLastCalledWith(0);
  expect(changed.mock.calls).toEqual([[true], [false]]);
});

it('opens for a blow, and stays open until the key has come up', () => {
  down = true;
  run(4);
  eyes.startle();
  run(1);
  expect(eyes.shut).toBe(0);
  down = false;
  run(0.1);
  down = true;
  run(2);
  expect(eyes.dark).toBe(true);
  // A menu opens. The key that is still down when it shuts begins nothing.
  free = false;
  run(1);
  free = true;
  run(1);
  expect(eyes.shut).toBe(0);
});

it('stands still with the game, and a save begins with open eyes', () => {
  down = true;
  run(2);
  const { shut, heed } = eyes;
  clock.paused = true;
  run(2);
  expect([eyes.shut, eyes.heed]).toEqual([shut, heed]);
  bus.emit('save:loaded', { slot: 'auto' } as unknown as GameEventMap['save:loaded']);
  expect([eyes.shut, eyes.heed]).toEqual([0, 0]);
  expect(heeds).toHaveBeenLastCalledWith(0);
});

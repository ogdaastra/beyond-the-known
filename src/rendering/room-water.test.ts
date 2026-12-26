import { Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createRoomWater } from './room-water';

/** A lock two and a half metres high, with somebody standing in it. */
function lock({ bare = false, still = false } = {}) {
  const water = createRoomWater();
  const { material } = water.scene.children[0] as unknown as {
    material: { uniforms: Record<string, { value: number }> };
  };
  const eye = new Vector3(0, 1.6, 0);
  const walls = new Matrix4();
  const step = (level: number, murk = 1, id = 'lock') => {
    water.set({ id, walls, level, floor: 0, drain: [0, 0], murk, bare });
    water.advance(1 / 60, eye, still);
  };
  /** From one height to another in so many seconds. */
  const run = (from: number, to: number, seconds: number, each: () => void = () => undefined) => {
    const steps = Math.round(seconds * 60);
    for (let i = 1; i <= steps; i++) {
      step(from + ((to - from) * i) / steps);
      each();
    }
  };
  return { water, step, run, of: (name: string) => material.uniforms[name]?.value ?? Number.NaN };
}

it('is seen while it drains and for a few seconds after, and then costs nothing', () => {
  const { water, step, run } = lock();
  step(0);
  expect(water.shows).toBe(false);
  run(2.42, 0, 2.1, () => {
    expect(water.shows).toBe(true);
  });
  run(0, 0, 1);
  expect(water.shows).toBe(true);
  run(0, 0, 4);
  expect(water.shows).toBe(false);
});

it('is the sea for as long as the lock is open to it', () => {
  const { water, step } = lock();
  step(2.42, 0);
  expect(water.shows).toBe(false);
  step(2.42, 0.5);
  expect(water.shows).toBe(true);
});

it('runs hard one way, hard the other, and lies down in between', () => {
  const { run, of } = lock();
  run(2.42, 0.4, 1.75);
  expect(of('rush')).toBeGreaterThan(0.9);
  run(0.4, 0.4, 3);
  expect(Math.abs(of('rush'))).toBeLessThan(0.05);
  run(0.4, 2.42, 1.75);
  expect(of('rush')).toBeLessThan(-0.9);
});

it('runs off the glass as their eyes come free, unless they wear a mask that sees to it', () => {
  const pilot = lock({ bare: true });
  pilot.run(2.42, 1.7, 0.6);
  expect(pilot.of('sheet')).toBe(0);
  pilot.run(1.7, 1.5, 0.2);
  expect(pilot.of('sheet')).toBeGreaterThan(0.7);
  const diver = lock();
  diver.run(2.42, 1.5, 0.8);
  expect(diver.of('sheet')).toBe(0);
});

it('only sinks with reduced motion', () => {
  const { water, run, of } = lock({ bare: true, still: true });
  run(2.42, 1, 1.2);
  expect(water.shows).toBe(true);
  expect([of('moves'), of('sheet')]).toEqual([0, 0]);
});

it('forgets one room in the next, and everything as they leave', () => {
  const { water, step, run, of } = lock();
  run(2.42, 0, 2.1);
  step(0, 1, 'another');
  expect(water.shows).toBe(false);
  run(2.42, 0, 2.1);
  water.set(null);
  expect(water.shows).toBe(false);
  expect(of('wetness')).toBe(0);
});

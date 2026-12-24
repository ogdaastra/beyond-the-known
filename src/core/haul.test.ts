import { expect, it } from 'vitest';
import { haul, type Hauled } from './haul';

const run = (part: Hauled, pace: number, gather: number, dt = 1 / 60) => {
  const speeds: number[] = [];
  for (let i = 0; i < 6000 && part.at !== part.goal; i++) {
    const { at } = part;
    haul(part, dt, pace, gather);
    speeds.push((part.at - at) / dt);
  }
  return speeds;
};

it('starts slowly, runs, and comes to rest where it should', () => {
  const part = { at: 0, goal: 3 };
  const speeds = run(part, 1.5, 0.5);
  expect(part.at).toBe(3);
  expect(speeds[0]).toBeLessThan(0.1);
  expect(Math.max(...speeds)).toBeCloseTo(1.5);
  expect(speeds.at(-2)).toBeLessThan(0.3);
  // Half a second more than it would take without any weight.
  expect(speeds.length / 60).toBeGreaterThan(2.3);
  expect(speeds.length / 60).toBeLessThan(2.8);
});

it('turns round without a jerk when it should be somewhere else', () => {
  const part: Hauled = { at: 0, goal: 3 };
  for (let i = 0; i < 60; i++) haul(part, 1 / 60, 1.5, 0.5);
  part.goal = 0;
  const speeds = run(part, 1.5, 0.5);
  expect(speeds[0]).toBeGreaterThan(1);
  expect(part.at).toBe(0);
});

it('is there at once for somebody who wants nothing to move', () => {
  const part = { at: 0, goal: -2 };
  expect(haul(part, 1 / 60, 1, 0.3, true)).toBe(true);
  expect(part.at).toBe(-2);
  expect(haul(part, 1 / 60, 1, 0.3, true)).toBe(false);
});

it('never passes its mark, however long a step takes', () => {
  for (const dt of [0.004, 0.02, 0.1, 0.5]) {
    const part = { at: 0, goal: 1 };
    for (let i = 0; i < 2000; i++) {
      haul(part, dt, 2, 0.3);
      expect(part.at).toBeLessThanOrEqual(1);
    }
    expect(part.at).toBe(1);
  }
});

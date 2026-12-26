import { expect, it } from 'vitest';
import { swell, swellCount, swellSecond, wingbeat } from './swell';

const seconds = Array.from({ length: 1200 }, (_, i) => 240 + i / 100);

it('pushes once every twelve seconds, and leaves the rest of them alone', () => {
  const pushing = seconds.filter((t) => swell(t) > 0.5).length / 100;
  expect(pushing).toBeGreaterThan(2);
  expect(pushing).toBeLessThan(3.2);
  expect(swell(241)).toBe(1);
  expect(swell(252)).toBe(0);
  for (const t of [244, 246, 248, 250, 251.9]) expect(swell(t)).toBe(0);
  expect([swellCount(251.9), swellCount(252.1)]).toEqual([20, 21]);
  expect([swellSecond(240.5), swellSecond(251.9)]).toEqual([0, 11]);
});

it('lifts the wings before it and never jerks them', () => {
  expect(wingbeat(251.99)).toBeCloseTo(1, 2);
  expect(wingbeat(253)).toBeLessThan(-0.6);
  expect(wingbeat(247)).toBeCloseTo(0);
  for (const t of seconds) {
    expect(Math.abs(wingbeat(t + 0.01) - wingbeat(t))).toBeLessThan(0.04);
    expect(Math.abs(swell(t + 0.01) - swell(t))).toBeLessThan(0.04);
  }
});

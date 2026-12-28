import { expect, it } from 'vitest';
import { glareOf } from '../core/glare';
import { wakes, winces } from './eyelids';

it('opens the eyes in two tries, and leaves them open', () => {
  expect(wakes(0)).toBe(0);
  expect(wakes(1)).toBeGreaterThan(0.3);
  expect(wakes(1.42)).toBeLessThan(0.1);
  expect(wakes(3)).toBe(1);
  expect(wakes(Infinity)).toBe(1);
});

it('is dazzled only by a sun that is up, clear, and in the middle of the view', () => {
  const sky = { sun: [0, 0.5, -0.866] as const, daylight: 1, cloud: 0 };
  expect(glareOf([0, 0.5, -0.866], sky)).toBeCloseTo(1, 1);
  expect(glareOf([0, 0, 1], sky)).toBe(0);
  expect(glareOf([0, 0.5, -0.866], { ...sky, cloud: 1 })).toBe(0);
  expect(glareOf([0, -0.5, -0.866], { ...sky, sun: [0, -0.5, -0.866] })).toBe(0);
});

it('presses the lids together in a wince, and opens them again with care', () => {
  expect(winces(0)).toBe(0);
  expect(winces(0.25)).toBeGreaterThan(0.9);
  expect(winces(0.62)).toBeLessThan(0.6);
  expect(winces(0.62)).toBeGreaterThan(0.4);
  expect(winces(2)).toBe(0);
  expect(winces(Infinity)).toBe(0);
});

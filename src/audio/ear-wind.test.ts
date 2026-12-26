import { expect, it } from 'vitest';
import { atEars, earLevels } from './ear-wind';

const north = [0, -1] as const;

it('is loud in both ears for whoever faces the wind, and low for whoever turns their back', () => {
  const [left, right] = atEars([0, 1], north);
  expect(left).toBeCloseTo(right);
  expect(left).toBeGreaterThan(0.65);
  const [behind] = atEars([0, -1], north);
  expect(behind).toBeLessThan(0.4 * left);
});

it('is in the ear that the wind comes from', () => {
  // From the east, which is to the right of somebody looking north.
  const [left, right] = atEars([-1, 0], north);
  expect(right).toBeGreaterThan(3 * left);
  const [there, here] = atEars([1, 0], north);
  expect(there).toBeCloseTo(right);
  expect(here).toBeCloseTo(left);
});

it('says nothing in still air, and beats only once it blows', () => {
  expect(earLevels(0.12, 1)).toEqual({ roar: 0, beat: 0 });
  const breeze = earLevels(0.34, 1);
  expect(breeze.roar).toBeGreaterThan(0);
  expect(breeze.beat).toBe(0);
  const gale = earLevels(1, 1);
  expect(gale.roar).toBeGreaterThan(5 * breeze.roar);
  expect(gale.beat).toBeGreaterThan(0.4);
});

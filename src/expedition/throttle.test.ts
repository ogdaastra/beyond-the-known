import { expect, it } from 'vitest';
import { Throttle } from './throttle';

const dt = 1 / 60;
const none = { up: false, down: false, boost: false };

function press(lever: Throttle, keys: Partial<typeof none>, seconds: number): void {
  for (let t = 0; t < seconds; t += dt) lever.step(dt, { ...none, ...keys });
  for (let t = 0; t < 0.3; t += dt) lever.step(dt, none);
}

it('stays where it is left', () => {
  const lever = new Throttle();
  press(lever, { up: true }, 0.7);
  const left = lever.value;
  expect(left).toBeGreaterThan(0.4);
  expect(left).toBeLessThan(0.6);
  press(lever, {}, 20);
  expect(lever.value).toBe(left);
  lever.rest();
  expect(lever.asked).toBe(0);
});

it('moves by a step for a tap, however short', () => {
  const lever = new Throttle();
  press(lever, { up: true }, dt);
  expect(lever.value).toBeCloseTo(0.1, 1);
  press(lever, { down: true }, dt);
  expect(lever.value).toBeCloseTo(0, 1);
});

it('stops at nothing before it goes astern', () => {
  const lever = new Throttle();
  press(lever, { up: true }, 0.7);
  press(lever, { down: true }, 5);
  expect(lever.value).toBe(0);
  press(lever, { down: true }, 5);
  expect(lever.value).toBe(-1);
  press(lever, { up: true }, 5);
  expect(lever.value).toBe(0);
});

it('boosts on one more press at full, and one press down only ends that', () => {
  const lever = new Throttle();
  press(lever, { up: true }, 5);
  expect([lever.value, lever.boosting]).toEqual([1, false]);
  press(lever, { up: true }, 0.1);
  expect([lever.asked, lever.boosting]).toEqual([1, true]);
  press(lever, { down: true }, 1);
  expect([lever.value, lever.boosting]).toEqual([1, false]);
  press(lever, { down: true }, 0.5);
  expect(lever.value).toBeLessThan(0.8);
});

it('boosts for as long as its key is held, or from one tap to the next', () => {
  const lever = new Throttle();
  for (let t = 0; t < 1; t += dt) lever.step(dt, { ...none, boost: true });
  expect([lever.asked, lever.boosting]).toEqual([1, true]);
  lever.step(dt, none);
  expect([lever.asked, lever.boosting]).toEqual([0, false]);
  // There is nothing to add to while it stands at nothing.
  press(lever, { boost: true }, 0.1);
  expect(lever.boosting).toBe(false);
  press(lever, { up: true }, 0.7);
  press(lever, { boost: true }, 0.1);
  expect(lever.boosting).toBe(true);
  press(lever, { boost: true }, 0.1);
  expect(lever.boosting).toBe(false);
});

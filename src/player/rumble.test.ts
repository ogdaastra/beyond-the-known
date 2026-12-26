import { expect, it, vi } from 'vitest';
import { Rumble } from './rumble';

it('ends a tap by itself, and tells the motors only once that it is over', () => {
  const motors = vi.fn();
  const rumble = new Rumble(motors);
  rumble.tap({ low: 0.8, high: 0.2, long: 0.1 });
  for (let i = 0; i < 40; i++) rumble.update(1 / 60);
  const said = motors.mock.calls as number[][];
  expect(Math.max(...said.map(([low]) => low ?? 0))).toBeCloseTo(0.8, 1);
  expect(said.at(-1)).toEqual([0, 0, 0]);
  expect(said.filter(([low]) => low === 0)).toHaveLength(1);
});

it('loses no tap that is shorter than the time between two words to the motors', () => {
  const motors = vi.fn();
  const rumble = new Rumble(motors);
  rumble.update(1 / 144);
  rumble.tap({ high: 0.5, long: 0.02 });
  for (let i = 0; i < 12; i++) rumble.update(1 / 144);
  expect(
    Math.max(...(motors.mock.calls as number[][]).map(([, high]) => high ?? 0)),
  ).toBeGreaterThan(0.45);
});

it('goes on with a hum for as long as it is asked to, and never past full', () => {
  const motors = vi.fn();
  const rumble = new Rumble(motors);
  for (let i = 0; i < 60; i++) {
    rumble.hum(0.7);
    rumble.hum(0.7);
    rumble.update(1 / 60);
  }
  // Again before the last one runs out, and no more than that.
  expect(motors.mock.calls.length).toBeGreaterThan(8);
  expect(motors.mock.calls.length).toBeLessThan(20);
  expect(motors).toHaveBeenLastCalledWith(1, 0, 0);
  rumble.quiet();
  expect(motors).toHaveBeenLastCalledWith(0, 0, 0);
});

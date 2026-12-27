import { expect, it } from 'vitest';
import { BOOST } from './manta';
import { Throttle } from './throttle';

const dt = 1 / 60;
const none = { up: false, down: false, boost: false };

function press(lever: Throttle, keys: Partial<typeof none>, seconds: number): number[] {
  const track: number[] = [];
  const step = (keys_: Partial<typeof none>) => {
    lever.step(dt, { ...none, ...keys_ });
    track.push(lever.asked);
  };
  for (let t = 0; t < seconds; t += dt) step(keys);
  for (let t = 0; t < 0.5; t += dt) step({});
  return track;
}
/** The longest that it stood still between its two ends, and the furthest that it went in one step. */
function sweep(track: readonly number[]): { rests: number; jump: number } {
  let [rests, jump] = [0, 0];
  for (const [i, asked] of track.entries()) {
    const by = Math.abs(asked - (track[i - 1] ?? asked));
    jump = Math.max(jump, by);
    if (i > 0 && by < 1e-4 && asked > -1 && asked < BOOST) rests++;
  }
  return { rests, jump };
}

it('goes from full astern to everything the motors have in one sweep, and back again', () => {
  const lever = new Throttle();
  press(lever, { down: true }, 4);
  expect(lever.asked).toBe(-1);
  for (const [keys, end] of [
    [{ up: true }, BOOST],
    [{ down: true }, -1],
  ] as const) {
    const track = press(lever, keys, 3.5);
    expect(lever.asked).toBe(end);
    expect(sweep(track).rests).toBe(0);
    expect(sweep(track).jump).toBeLessThan(0.02);
  }
});

it('stays where it is left', () => {
  const lever = new Throttle();
  press(lever, { up: true }, 0.7);
  const left = lever.value;
  expect(left).toBeGreaterThan(0.35);
  expect(left).toBeLessThan(0.65);
  press(lever, {}, 20);
  expect(lever.value).toBe(left);
  // Past full ahead it does the same.
  press(lever, { up: true }, 1.05);
  const hot = lever.burn;
  expect([hot > 0, hot < 1]).toEqual([true, true]);
  press(lever, {}, 20);
  expect(lever.burn).toBe(hot);
  lever.rest();
  expect(lever.asked).toBe(0);
});

it('moves a little for a tap, however short', () => {
  const lever = new Throttle();
  press(lever, { up: true }, dt);
  expect(lever.value).toBeCloseTo(0.06, 2);
  press(lever, { down: true }, dt);
  expect(lever.value).toBe(0);
  press(lever, { down: true }, dt);
  expect(lever.value).toBeCloseTo(-0.06, 2);
});

it('settles on nothing and on full ahead when it is let go of right beside them', () => {
  for (const [near, home] of [
    [0.03, 0],
    [-0.03, 0],
    [0.97, 1],
    [1.03, 1],
  ] as const) {
    const lever = new Throttle();
    lever.value = near;
    press(lever, {}, 1);
    expect(lever.value).toBe(home);
  }
});

it('gives everything while its key is held, or from one tap to the next, without a jump', () => {
  const lever = new Throttle();
  for (let t = 0; t < 1; t += dt) lever.step(dt, { ...none, boost: true });
  expect(lever.burn).toBe(1);
  press(lever, {}, 0.5);
  expect(lever.asked).toBe(0);
  // There is nothing to add to while it stands at nothing.
  press(lever, { boost: true }, 0.1);
  expect(lever.asked).toBe(0);
  press(lever, { up: true }, 0.7);
  const left = lever.value;
  expect(sweep(press(lever, { boost: true }, 0.1)).jump).toBeLessThan(0.12);
  expect(lever.burn).toBe(1);
  press(lever, { boost: true }, 0.1);
  expect(lever.asked).toBe(left);
  // Pulled back, it comes down from there and not from where it was.
  press(lever, { boost: true }, 0.1);
  press(lever, { down: true }, 0.2);
  expect(lever.asked).toBeGreaterThan(1.3);
});

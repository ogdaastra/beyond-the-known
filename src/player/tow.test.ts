import { expect, it } from 'vitest';
import { FIXED_TIMESTEP_SECONDS as dt, type Vec3 } from '../contracts';
import { Tow } from './tow';

const ahead: Vec3 = [0, 0, -1];
function run(tow: Tow, seconds: number, heading: Vec3 | null, brake = false, handling = 1) {
  let peak = 0;
  for (let t = 0; t < seconds; t += dt) {
    tow.step(dt, heading, brake, 5, handling);
    peak = Math.max(peak, tow.speed);
  }
  return peak;
}

it('starts with a surge, settles to a cruise, and needs a rest before the next one', () => {
  const tow = new Tow();
  expect(run(tow, 1, ahead)).toBeGreaterThan(6);
  run(tow, 3, ahead);
  expect(tow.speed).toBeCloseTo(5, 1);
  expect(tow.load).toBeCloseTo(0.7);
  run(tow, 0.4, null);
  expect(run(tow, 1, ahead)).toBeLessThan(5.2);
  run(tow, 2, null);
  expect(run(tow, 1, ahead)).toBeGreaterThan(6);
});

it('coasts when released, stops sooner on the brake, and harder still with better handling', () => {
  const left = (brake: boolean, handling = 1) => {
    const tow = new Tow();
    run(tow, 3, ahead);
    run(tow, 0.4, null, brake, handling);
    return tow.speed;
  };
  expect(left(false)).toBeGreaterThan(3);
  expect(left(true)).toBeLessThan(1);
  expect(left(true, 1.6)).toBeLessThan(left(true));
});

it('loses only the motion that something solid took', () => {
  const tow = new Tow();
  run(tow, 3, [0.6, 0, -0.8]);
  const [x] = tow.velocity;
  tow.meet([0.05, 0, -0.08], [0.05, 0, 0]);
  expect(tow.velocity[0]).toBe(x);
  expect(tow.velocity[2]).toBeCloseTo(0);
  tow.stop();
  expect(tow.speed).toBe(0);
});

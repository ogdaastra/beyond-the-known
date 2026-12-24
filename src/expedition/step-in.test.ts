import { expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { SettleIn, stepIn } from './step-in';

const from: Vec3 = [2, 1.62, 3];
const door: Vec3 = [2.4, 2.3, 1.4];

it('climbs to a door without a jump, and bows under its edge at the end', () => {
  const start = stepIn(from, door, 0, 0.4, -0.2);
  expect(start).toEqual({ eye: from, yaw: 0.4, pitch: -0.2, roll: 0 });
  let last = start.eye;
  for (let t = 0.01; t <= 1; t += 0.01) {
    const { eye } = stepIn(from, door, t, 0.4, -0.2);
    expect(Math.hypot(eye[0] - last[0], eye[1] - last[1], eye[2] - last[2])).toBeLessThan(0.05);
    last = eye;
  }
  // They stoop below the way that leads straight there.
  expect(last[1]).toBeGreaterThan(from[1]);
  expect(last[1]).toBeLessThan(from[1] + 0.7 * (door[1] - from[1]));
  // They are nearly there by then, and never beyond it.
  expect(Math.hypot(last[0] - door[0], last[2] - door[2])).toBeLessThan(0.5);
});

it('sinks into a seat and ends with level eyes, just above it', () => {
  const settle = new SettleIn();
  let look = 0;
  let last = Infinity;
  for (let i = 0; i <= 60; i++) {
    const [up, nod] = settle.step(i / 60);
    expect(Math.abs(up - (i ? last : up))).toBeLessThan(0.02);
    last = up;
    look += nod;
  }
  expect(last).toBeCloseTo(0, 5);
  expect(look).toBeCloseTo(0, 5);
});

import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Body } from './body';
import { swung, Tether, type Hang } from './tether';

const DT = 1 / 60;
const NORTH = new Vector3(0, 0, -1);

/** Somebody who goes `aside` and `ahead` for so many seconds, with their eyes on the north. */
function go(tether: Tether, seconds: number, aside: number, ahead: number, share = 1): Hang[] {
  const { motion } = new Body();
  motion.aside = aside;
  const course = new Vector3(aside, 0, 0).addScaledVector(NORTH, ahead);
  return Array.from({ length: Math.round(seconds / DT) }, () => {
    motion.pace = Number(!!(aside || ahead));
    motion.gait += (motion.pace * DT * 3.4) / 2.6;
    const { trail, ...hang } = tether.walk(DT, motion, course, 0, share);
    return { ...hang, trail: [...trail] as const };
  });
}

it('trails behind somebody who steps aside, swings past when they stop, and comes to rest', () => {
  const tether = new Tether();
  const off = go(tether, 0.4, 3.4, 0);
  expect(Math.max(...off.map(({ roll }) => roll))).toBeGreaterThan(0.06);
  const after = go(tether, 4, 0, 0);
  expect(Math.min(...after.map(({ roll }) => roll))).toBeLessThan(-0.04);
  // People aim at what is on it, so there is an end to that.
  for (const { roll, pitch, yaw, lift, trail } of after.slice(-30))
    for (const one of [roll, pitch, yaw, lift, ...trail]) expect(Math.abs(one)).toBeLessThan(2e-4);
});

it('rocks with the steps, and never so far that it cannot be read', () => {
  const tether = new Tether();
  go(tether, 1.5, 0, 6);
  const walk = go(tether, 3, 0, 6).map(({ roll }) => roll);
  expect(Math.max(...walk) - Math.min(...walk)).toBeGreaterThan(0.05);
  expect(Math.max(...go(tether, 3, 40, 40).map(({ roll }) => roll))).toBeLessThanOrEqual(0.21);
});

it('stays where it is for somebody who wants nothing to move by itself', () => {
  for (const { roll, pitch } of go(new Tether(), 1, 3.4, 3.4, 0)) {
    expect(roll).toBeCloseTo(0);
    expect(pitch).toBeCloseTo(0);
  }
});

it('turns about its foot, and comes out of there', () => {
  const foot = new Vector3(0, 0.01, 0.01);
  const hang = { roll: 0.1, pitch: 0.1, yaw: 0, lift: 0, trail: [0, 0, 0, 0] } as const;
  expect(
    foot
      .clone()
      .applyMatrix4(swung(hang, foot, 0.5))
      .distanceTo(foot),
  ).toBeLessThan(1e-9);
  const top = new Vector3(0, 0.21, 0.01).applyMatrix4(swung(hang, foot, 1));
  // Its top goes to the left and comes nearer.
  expect(top.x).toBeLessThan(-0.015);
  expect(top.z).toBeGreaterThan(0.025);
});

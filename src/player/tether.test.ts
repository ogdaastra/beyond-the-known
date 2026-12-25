import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Body } from './body';
import { swung, Tether, type Hang } from './tether';

const DT = 1 / 60;
const NORTH = new Vector3(0, 0, -1);

/** Somebody who goes `aside` and `ahead` for so many seconds, with their eyes on the north. */
function go(
  tether: Tether,
  seconds: number,
  aside: number,
  ahead: number,
  share = 1,
  run = 0,
): Hang[] {
  const { motion } = new Body();
  motion.aside = aside;
  motion.run = run;
  const course = new Vector3(aside, 0, 0).addScaledVector(NORTH, ahead);
  return Array.from({ length: Math.round(seconds / DT) }, () => {
    motion.pace = Number(!!(aside || ahead));
    // Two and a half steps a second at a walk, and more at a run.
    motion.gait += motion.pace * DT * (1.3 + 0.55 * run);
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

it('rocks with the steps, no harder at a run, and never so far that it cannot be read', () => {
  /** How far each part of it goes, and how fast at the most, once they are well on their way. */
  const rocked = (ahead: number, run: number) => {
    const tether = new Tether();
    go(tether, 1.5, 0, ahead, 1, run);
    const all = go(tether, 3, 0, ahead, 1, run);
    return (['roll', 'pitch', 'yaw', 'lift'] as const).map((part) => {
      const at = all.map((hang) => hang[part]);
      const steps = at.slice(1).map((now, i) => Math.abs(now - (at[i] ?? 0)));
      return [Math.max(...at) - Math.min(...at), Math.max(...steps)] as const;
    });
  };
  const [walk, sprint] = [rocked(3.4, 0), rocked(6, 1)];
  expect(walk[0]?.[0]).toBeGreaterThan(0.02);
  for (const [i, [far, fast]] of walk.entries()) {
    expect(sprint[i]?.[0]).toBeLessThanOrEqual(far);
    expect(sprint[i]?.[1]).toBeLessThanOrEqual(1.1 * fast);
  }
  const wild = go(new Tether(), 3, 40, 40).map(({ roll }) => roll);
  expect(Math.max(...wild)).toBeLessThanOrEqual(0.21);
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

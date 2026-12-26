import { Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { PhysicsService, Vec3 } from '../contracts';
import { Feeler, type Toucher } from './feeler';

/** One long wall at their left, `gap` metres off, or before them. */
function beside(gap: number, ahead = false) {
  const eye = new Vector3(0, 1.6, 0);
  const course = new Vector3();
  const free: [boolean, boolean] = [true, false];
  const normal = ahead ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
  const physics = {
    raycast(from: Vec3, way: Vec3, most: number) {
      const towards = -normal.dot(new Vector3(...way));
      const far = (normal.dot(new Vector3(...from)) + gap) / towards;
      if (!(far > 0) || far > most) return null;
      const point = new Vector3(...from).addScaledVector(new Vector3(...way), far).toArray();
      return { point, normal: normal.toArray(), distance: far, group: 'terrain', entity: null };
    },
  } as Pick<PhysicsService, 'raycast'>;
  const feeler = new Feeler();
  const who: Toucher = {
    dt: 1 / 60,
    eye,
    turn: new Quaternion(),
    yaw: 0,
    course,
    free,
    stroke: 0,
    toView: (point, out) => out.copy(point).sub(eye),
  };
  return {
    feeler,
    course,
    free,
    eye,
    run: (seconds: number, each?: () => void) => {
      for (let t = 0; t < seconds; t += who.dt) {
        eye.addScaledVector(course, who.dt);
        feeler.update(who, physics);
        each?.();
      }
    },
  };
}

it('rests a hand on the rock beside somebody who stands there, and not for ever', () => {
  const { feeler, run } = beside(0.45);
  const [left, right] = feeler.palms;
  run(0.5);
  expect(left.amount).toBe(0);
  run(1.2);
  expect(left.amount).toBeGreaterThan(0.9);
  expect(left.at.x).toBeCloseTo(-0.45, 1);
  expect(feeler.touches).toBe(1);
  expect(right.amount).toBe(0);
  run(7);
  expect(left.amount).toBe(0);
});

it('leaves a hand down that has something to do, and one with nothing near', () => {
  const busy = beside(0.45);
  busy.free[0] = false;
  busy.run(3);
  expect(busy.feeler.palms[0].amount).toBe(0);
  const open = beside(1.2);
  open.run(3);
  expect(open.feeler.palms[0].amount).toBe(0);
});

it('draws a hand along the wall that they walk past, without a jump', () => {
  const { feeler, course, eye, run } = beside(0.4);
  course.set(0, 0, -2.5);
  const [left] = feeler.palms;
  const before = new Vector3();
  let most = 0;
  run(2.5, () => {
    if (left.amount > 0.2 && before.lengthSq()) most = Math.max(most, before.distanceTo(left.at));
    before.copy(left.at);
  });
  expect(left.held).toBe(true);
  expect(left.at.x).toBeCloseTo(-0.4, 1);
  // Still before them, where it can be seen.
  expect(left.at.z - eye.z).toBeLessThan(-0.2);
  expect(most).toBeLessThan(0.1);
});

it('puts a hand out before somebody runs into a wall, and not when they only walk up to it', () => {
  const quick = beside(1.6, true);
  quick.course.set(0, 0, -4);
  quick.run(0.3);
  expect(quick.feeler.palms[0].braced).toBe(true);
  const slow = beside(1.6, true);
  slow.course.set(0, 0, -0.5);
  slow.run(0.8);
  expect(slow.feeler.palms[0].held).toBe(false);
});

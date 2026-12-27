import { Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { PhysicsService, Vec3 } from '../contracts';
import { Feeler, type Toucher } from './feeler';

/** Where a hand hangs while it has nothing to do, beside the eyes. */
const idle = new Vector3(-0.28, -0.32, -0.45);

/**
 * Somebody beside one long wall at their left, `gap` metres off, or before it. `rough` is how far
 * its bulges stand out.
 */
function beside(gap: number, { ahead = false, rough = 0 } = {}) {
  const eye = new Vector3(0, 1.6, 0);
  const course = new Vector3();
  const free: [boolean, boolean] = [true, false];
  const normal = ahead ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
  const point = new Vector3();
  /** Metres from that wall, whose bulges are about as large as a head. */
  const off = (at: Vector3) => {
    const along = ahead ? at.x : at.z;
    return normal.dot(at) + gap - rough * Math.sin(along * 9) * Math.cos(at.y * 7 + along * 4);
  };
  const physics = {
    raycast(from: Vec3, way: Vec3, most: number) {
      const step = new Vector3(...way);
      let far = 0;
      for (let i = 0; i < 60 && far < most; i++) {
        point.set(...from).addScaledVector(step, far);
        const left = off(point);
        if (left < 0.001) {
          const near = off(point);
          const slope = (x: number, y: number, z: number) =>
            (off(new Vector3(point.x + x, point.y + y, point.z + z)) - near) / 0.01;
          const face = new Vector3(slope(0.01, 0, 0), slope(0, 0.01, 0), slope(0, 0, 0.01));
          return {
            point: point.toArray(),
            normal: face.normalize().toArray(),
            distance: far,
            group: 'terrain',
            entity: null,
          };
        }
        far += left * 0.6;
      }
      return null;
    },
  } as Pick<PhysicsService, 'raycast'>;
  const feeler = new Feeler();
  const turn = new Quaternion();
  const back = new Quaternion();
  const who = {
    dt: 1 / 60,
    eye,
    turn,
    yaw: 0,
    course,
    free,
    stroke: 0,
    toView: (at: Vector3, out: Vector3) =>
      out.copy(at).sub(eye).applyQuaternion(back.copy(turn).invert()),
  } satisfies Toucher;
  /** How often the left hand went out, and how fast it was seen to go, in metres a second. */
  const seen = { times: 0, fastest: 0, shortest: Infinity };
  const [hand, before] = [new Vector3(), new Vector3()];
  let [held, since] = [false, 0];
  return {
    feeler,
    course,
    free,
    eye,
    who,
    seen,
    run: (seconds: number, each?: (time: number) => void) => {
      for (let t = 0; t < seconds; t += who.dt) {
        each?.(t);
        turn.setFromAxisAngle(new Vector3(0, 1, 0), who.yaw);
        // Nobody gets into a wall.
        eye.addScaledVector(course, who.dt);
        const inside = 0.35 - (normal.dot(eye) + gap);
        if (inside > 0) eye.addScaledVector(normal, inside);
        feeler.update(who, physics);
        const [left] = feeler.palms;
        const [x = 0, y = 0, z = 0] = left.pose;
        hand.copy(idle);
        if (left.amount > 0) hand.lerp(new Vector3(x, y, z), left.amount);
        if (before.lengthSq())
          seen.fastest = Math.max(seen.fastest, hand.distanceTo(before) / who.dt);
        before.copy(hand);
        since += who.dt;
        if (left.held === held) continue;
        if (left.held) seen.times++;
        else seen.shortest = Math.min(seen.shortest, since);
        [held, since] = [left.held, 0];
      }
    },
  };
}

it('rests a hand on the rock beside somebody who stands there, and not for ever', () => {
  const { feeler, seen, run } = beside(0.45);
  const [left, right] = feeler.palms;
  run(0.8);
  expect(left.amount).toBe(0);
  run(3);
  expect(left.amount).toBe(1);
  expect(left.at.x).toBeCloseTo(-0.45, 1);
  expect(feeler.touches).toBe(1);
  expect(right.amount).toBe(0);
  run(20);
  expect(left.amount).toBe(0);
  expect(seen.times).toBe(1);
  expect(seen.shortest).toBeGreaterThan(7);
});

it('stays longer for somebody who has company, and knows whether it lies on a window', () => {
  const { feeler, run } = beside(0.45);
  const [left] = feeler.palms;
  run(3);
  expect(left.glass).toBe(false);
  // As long as there is company it is told again and again.
  run(22, () => {
    feeler.stay(left, 4);
  });
  expect(left.held).toBe(true);
  run(6);
  expect(left.held).toBe(false);
});

it('takes its time on the way there and back, as an arm does', () => {
  const { feeler, seen, run } = beside(0.45);
  const way: number[] = [];
  run(4, () => way.push(feeler.palms[0].amount));
  const going = way.filter((amount) => amount > 0.02 && amount < 0.98).length / 60;
  expect(going).toBeGreaterThan(0.45);
  expect(going).toBeLessThan(0.9);
  run(22);
  expect(seen.fastest).toBeLessThan(1.6);
});

it('leaves a hand down that has something to do, and one with nothing near', () => {
  const busy = beside(0.45);
  busy.free[0] = false;
  busy.run(5);
  expect(busy.feeler.palms[0].amount).toBe(0);
  const open = beside(1.2);
  open.run(5);
  expect(open.feeler.palms[0].amount).toBe(0);
});

it('leaves the hand where it lies while they look about', () => {
  const { feeler, seen, who, run } = beside(0.45);
  run(4);
  const at = feeler.palms[0].at.clone();
  run(3, (t) => (who.yaw = 0.4 * Math.sin(t * 2.5)));
  expect(feeler.palms[0].held).toBe(true);
  expect(feeler.palms[0].at.distanceTo(at)).toBe(0);
  expect(seen.times).toBe(1);
});

it('draws a hand along the wall that they stroll past, without a jump', () => {
  for (const rough of [0, 0.04]) {
    const { feeler, course, eye, seen, run } = beside(0.4, { rough });
    course.set(0, 0, -1.5);
    const [left] = feeler.palms;
    const before = new Vector3();
    let most = 0;
    run(2.6, () => {
      if (left.amount > 0.2 && before.lengthSq()) most = Math.max(most, before.distanceTo(left.at));
      before.copy(left.at);
    });
    expect(left.held).toBe(true);
    // Still before them, where it can be seen.
    expect(left.at.z - eye.z).toBeLessThan(-0.2);
    expect(most).toBeLessThan(0.06);
    run(8);
    // Once, and then that wall has been felt.
    expect(seen.times).toBe(1);
    expect(seen.fastest).toBeLessThan(2);
  }
});

it('puts a hand out before somebody runs into a wall, and not when they only walk up to it', () => {
  const quick = beside(1.6, { ahead: true });
  quick.course.set(0, 0, -4);
  quick.run(0.3);
  expect(quick.feeler.palms[0].kind).toBe('stops');
  expect(quick.feeler.palms[0].held).toBe(true);
  const slow = beside(1.6, { ahead: true });
  slow.course.set(0, 0, -0.5);
  slow.run(0.8);
  expect(slow.feeler.palms[0].held).toBe(false);
  // Swimmers come head first, and are never fast.
  const swims = beside(1.2, { ahead: true });
  swims.who.stroke = 1;
  swims.course.set(0, 0, -1.4);
  swims.run(0.9);
  expect(swims.feeler.palms[0].kind).toBe('stops');
  expect(swims.feeler.palms[0].held).toBe(true);
});

it('does not pump at a wall that they go on pushing at, on land or in water', () => {
  for (const stroke of [0, 1])
    for (const rough of [0, 0.07]) {
      const { course, who, seen, run } = beside(1.6, { ahead: true, rough });
      who.stroke = stroke;
      run(10, (t) => {
        // The rock holds them up, so that they go in fits and starts.
        const pushes = -2.5 + 1.8 * Math.sin(t * 5);
        course.set(0.3 * Math.sin(t * 2), 0, pushes);
        who.yaw = 0.25 * Math.sin(t * 1.3);
      });
      expect(seen.times).toBe(1);
      expect(seen.shortest).toBeGreaterThan(1);
      expect(seen.fastest).toBeLessThan(4);
    }
});

it('does not flicker where a rough wall is only just within reach', () => {
  for (const gap of [0.44, 0.5, 0.56, 0.62])
    for (const speed of [0, 0.4, 1, 2, 3.5]) {
      const { course, who, seen, run } = beside(gap, { rough: 0.08 });
      course.set(0, 0, -speed);
      run(12, (t) => (who.yaw = 0.2 * Math.sin(t * 0.9)));
      expect(seen.times).toBeLessThan(2);
      expect(seen.fastest).toBeLessThan(2.6);
      if (seen.shortest < Infinity) expect(seen.shortest).toBeGreaterThan(0.6);
    }
});

it('stays where it stopped them, if they stand there then', () => {
  const { feeler, course, seen, run } = beside(1.6, { ahead: true });
  course.set(0, 0, -4);
  run(0.6);
  course.set(0, 0, 0);
  run(5);
  expect(feeler.palms[0].kind).toBe('lies');
  expect(feeler.palms[0].held).toBe(true);
  run(20);
  // It was laid there long enough, and is not laid there again at once.
  expect(seen.times).toBe(1);
  expect(feeler.touches).toBe(1);
});

it('takes the hand along when they slide off along the wall that stopped them', () => {
  const { feeler, course, seen, who, run } = beside(1.3);
  // Slanting into the wall at their left, which then only lets them go along it.
  who.yaw = 0.9;
  course.set(-2.4, 0, -1.6);
  run(0.5);
  expect(feeler.palms[0].kind).toBe('stops');
  course.set(0, 0, -1.4);
  run(1.2, () => (who.yaw = Math.max(0, who.yaw - 0.014)));
  expect(feeler.palms[0].kind).toBe('trails');
  expect(feeler.palms[0].held).toBe(true);
  expect(seen.times).toBe(1);
});

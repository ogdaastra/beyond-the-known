import { Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Spring, SpringTurn } from './springs';

it.each([1, 0.6])('goes the same way at any frame rate (firm %s)', (firm) => {
  const [fast, slow] = [new Spring(0), new Spring(0)];
  fast.speed = slow.speed = 2;
  for (let i = 0; i < 120; i++) fast.step(1 / 120, 1, 14, firm);
  for (let i = 0; i < 10; i++) slow.step(1 / 10, 1, 14, firm);
  expect(slow.value).toBeCloseTo(fast.value, 8);
  expect(slow.speed).toBeCloseTo(fast.speed, 8);
  expect(fast.value).toBeCloseTo(1, 2);
});

it('turns the short way round and comes to rest', () => {
  const spring = new SpringTurn();
  const goal = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 3);
  // The same turn, written the other way.
  goal.set(-goal.x, -goal.y, -goal.z, -goal.w);
  let most = 0;
  for (let i = 0; i < 120; i++) {
    spring.step(1 / 60, goal, 12);
    most = Math.max(most, spring.value.angleTo(new Quaternion()));
  }
  expect(spring.value.angleTo(goal)).toBeLessThan(1e-3);
  expect(most).toBeLessThan(3.01);
});

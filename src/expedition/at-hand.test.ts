import { Group, Matrix4, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { HAND_COMES, type Vec3 } from '../contracts';
import { facing, riding, tipOf } from '../core/grasps';
import { AtHand, Tapped, thrown } from './at-hand';
import { doorHold, holdOf, placeOf } from './home-grasps';

it('does what somebody in a seat asked for once their hand is there', () => {
  const list = new AtHand();
  const act = vi.fn();
  list.send(act, false);
  list.step(HAND_COMES * 0.8);
  expect(act).not.toHaveBeenCalled();
  list.step(HAND_COMES * 0.3);
  list.step(1);
  expect(act).toHaveBeenCalledTimes(1);
  // Without hands that move there is nothing to wait for, and nobody is left to do it after a seat.
  list.send(act, true);
  expect(act).toHaveBeenCalledTimes(2);
  list.send(act, false);
  list.drop();
  list.step(1);
  expect(act).toHaveBeenCalledTimes(2);
});

it('lets a key come up again, and throws a switch from one side to the other', () => {
  const key = new Tapped();
  key.tap();
  expect(key.step(0.05)).toBe(1);
  expect(key.step(0.3)).toBe(0);
  expect(thrown(0, 1, 0.02, false)).toBeGreaterThan(0.1);
  expect(thrown(0, 1, 0.2, false)).toBe(1);
  expect(thrown(1, 0, 0.001, true)).toBe(0);
});

it('keeps a hold on a part wherever that goes, and on the end of what leans', () => {
  const arm = new Group();
  const parent = new Group().add(arm);
  const out = new Matrix4();
  const at = () => new Vector3().setFromMatrixPosition(out);
  const held = riding(arm, facing([0, 1, 0], [0, 0, 1]));
  arm.rotation.z = Math.PI / 2;
  expect(held(out)).toBe(true);
  expect(at().distanceTo(new Vector3(-1, 0, 0))).toBeLessThan(1e-6);
  const side = facing([0, 0, 0], [0, 0, 1]);
  tipOf(arm, new Vector3(0, 1, 0), side)(out);
  expect(at().distanceTo(new Vector3(-1, 0, 0))).toBeLessThan(1e-6);
  // Seen from the same side as before.
  const z = new Vector3().setFromMatrixColumn(out, 2);
  expect(z.distanceTo(new Vector3(0, 0, 1))).toBeLessThan(1e-6);
  parent.remove(arm);
  expect(held(out)).toBe(false);
});

it('knows where a hand goes on the things at home', () => {
  const eye: Vec3 = [1, 1.6, 0.2];
  for (const shape of 'locker lab galley holo chart lamp hearth tank pot nest planter garden bunk dock chime tape charger plug'.split(
    ' ',
  ))
    for (const fed of [true, false]) {
      const hold = holdOf(shape, [0.2, 1, 0.1], eye, fed);
      if (!hold) throw new Error(shape);
      expect(Math.abs(placeOf(hold).determinant() - 1), shape).toBeLessThan(1e-6);
      expect(Math.hypot(...hold.to), shape).toBeLessThan(2.2);
    }
  expect(holdOf('armchair', [0, 0, 0], eye, false)).toBeNull();
  // The bar goes along with the leaf, and is on the side that they stand on.
  const [shut, open] = [doorHold(1.4, 0, eye), doorHold(1.4, 1, eye)];
  expect(shut.to[0]).toBeLessThan(1.4);
  expect(open.to[2]).toBeGreaterThan(shut.to[2] + 0.4);
});

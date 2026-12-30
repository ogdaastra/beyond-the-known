import { Group, Object3D } from 'three';
import { expect, it } from 'vitest';
import { settle } from './settle';

it('agrees with three after moves, new parents and matrices made by hand', () => {
  const root = new Group(),
    arm = new Group(),
    hand = new Object3D(),
    other = new Group();
  root.add(arm, other);
  arm.add(hand);
  hand.position.set(1, 2, 3);
  other.position.set(0, 9, 0);
  const steps = [
    () => arm.position.set(4, 0, 0),
    () => arm.rotation.set(0.3, 1, 0),
    () => hand.scale.setScalar(2),
    () => other.add(hand),
    () => {
      hand.matrixAutoUpdate = false;
      hand.matrix.makeTranslation(7, 7, 7);
      hand.matrixWorldNeedsUpdate = true;
    },
    () => other.position.set(1, 1, 1),
  ];
  for (const step of [() => undefined, ...steps]) {
    step();
    settle(root);
    const mine = [arm, hand, other].map(({ matrixWorld }) => matrixWorld.toArray());
    root.updateMatrixWorld(true);
    expect(mine).toEqual([arm, hand, other].map(({ matrixWorld }) => matrixWorld.toArray()));
  }
});

it('lets what is hidden wait for a few frames, and not once it is shown', () => {
  const [root, arm, hand] = [new Group(), new Group(), new Object3D()];
  root.add(arm);
  arm.add(hand);
  settle(root);
  hand.visible = false;
  // Its turn comes round however long this goes on.
  for (let i = 1; i <= 8; i++) {
    arm.position.x = i;
    settle(root);
  }
  for (let i = 0; i < 4; i++) settle(root);
  expect(hand.matrixWorld.elements[12]).toBe(8);
  for (let i = 0; i < 4; i++) {
    hand.visible = false;
    arm.position.x = 20 + i;
    settle(root);
    hand.visible = true;
    settle(root);
    expect(hand.matrixWorld.elements[12]).toBe(20 + i);
  }
});

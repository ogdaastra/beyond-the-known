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

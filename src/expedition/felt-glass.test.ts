import { BoxGeometry, Object3D } from 'three';
import { expect, it } from 'vitest';
import { feltGlass } from './felt-glass';

/** A pane of two centimetres that faces along x, in a home that is turned and stands somewhere. */
function window() {
  const root = new Object3D();
  root.position.set(10, -20, 5);
  root.rotation.y = Math.PI / 2;
  root.updateMatrixWorld();
  const pane = new BoxGeometry(0.02, 1, 1).toNonIndexed().translate(3, 1.4, 0);
  return { root, pane };
}

it('finds the near face of the glass from either side, and which way that faces', () => {
  const { root, pane } = window();
  // Three metres along its own x is three metres back along z in the world.
  const inside = feltGlass(root, pane, [10, -18.6, 2.4], [0, 0, -1], 0.6);
  expect(inside?.distance).toBeCloseTo(0.39, 5);
  expect(inside?.point[2]).toBeCloseTo(2.01, 5);
  expect(inside?.normal[2]).toBeCloseTo(1, 5);
  const outside = feltGlass(root, pane, [10.2, -18.3, 1.6], [0, 0, 1], 0.6);
  expect(outside?.point[2]).toBeCloseTo(1.99, 5);
  expect(outside?.normal[2]).toBeCloseTo(-1, 5);
});

it('finds none beside the pane, or further off than a hand goes', () => {
  const { root, pane } = window();
  expect(feltGlass(root, pane, [10, -18.6, 2.4], [0, 0, -1], 0.3)).toBeNull();
  expect(feltGlass(root, pane, [10.6, -18.6, 2.4], [0, 0, -1], 1)).toBeNull();
  expect(feltGlass(root, pane, [10, -18.6, 2.4], [0, 0, 1], 5)).toBeNull();
});

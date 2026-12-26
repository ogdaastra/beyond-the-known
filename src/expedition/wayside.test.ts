import { InstancedMesh, Vector3, type Object3D } from 'three';
import { expect, it } from 'vitest';
import { entityId, type ColliderDesc, type GameServices } from '../contracts';
import { Waysides, type Lying } from './wayside';

const lying = (kind: string, x: number): Lying => ({
  ...{ kind, look: 0, heading: 0.6, size: 1 },
  at: [x, -20, 0],
});

function dive() {
  const solids = new Set<ColliderDesc>();
  const drawn = new Set<Object3D>();
  const watched = new Set<string>();
  const eye = new Vector3(0, -18, 0);
  const services = {
    render: {
      camera: { position: eye },
      add: (one: Object3D) => drawn.add(one),
      remove: (one: Object3D) => drawn.delete(one),
    },
    world: { heightAt: (x: number) => -20 + x * 0.1 },
    physics: {
      addCollider: (one: ColliderDesc) => (solids.add(one), one),
      removeCollider: (one: ColliderDesc) => solids.delete(one),
    },
    content: { discovery: () => ({}) },
  } as unknown as GameServices;
  const passed = new Waysides({
    places: [lying('slabs', 0), lying('eggs', 60), lying('slabs', 300)],
    stances: { slabs: [2, 1.5], eggs: [1, 0.6] },
    watch: (id) => (watched.add(id), () => watched.delete(id)),
  });
  passed.init(services);
  const swim = (x: number) => {
    eye.x = x;
    for (let i = 0; i < 4; i++) passed.update(1);
  };
  return { solids, drawn, watched, passed, swim };
}
const slabs = entityId('way_slabs');

it('draws and hardens only what one is near, and leaves nothing behind', () => {
  const { solids, drawn, watched, passed, swim } = dive();
  const shown = () =>
    [...drawn].flatMap((one) =>
      one instanceof InstancedMesh && one.visible ? [[one.name, one.count]] : [],
    );
  swim(0);
  expect(shown()).toEqual([['wayside-slabs-0', 1], ['wayside-eggs-0', 1]]); // prettier-ignore
  expect(solids.size).toBeGreaterThan(1);
  for (const { group, userData } of solids) expect([group, userData]).toEqual(['static', slabs]);

  swim(60);
  // Eggs are swum through, and only the scanner takes hold of them.
  expect([...solids].map(({ group }) => group)).toEqual(['trigger']);

  swim(700);
  expect(shown()).toEqual([]);
  expect(solids.size).toBe(0);

  swim(300);
  expect(solids.size).toBeGreaterThan(1);
  passed.dispose();
  expect([solids.size, drawn.size, watched.size]).toEqual([0, 0, 0]);
});

it('lays them on the slope and shows the scanner the one that is near', () => {
  const { passed, swim } = dive();
  swim(700);
  expect(passed.form(slabs)).toBeNull();
  swim(300);
  const matrix = passed.form(slabs)?.matrix;
  if (!matrix) throw new Error('nothing to light up');
  const at = new Vector3().setFromMatrixPosition(matrix);
  expect(at.x).toBe(300);
  expect(at.y).toBeCloseTo(10, 0);
  const up = new Vector3().setFromMatrixColumn(matrix, 1).normalize();
  expect(up.x).toBeCloseTo(-Math.sin(Math.atan(0.1)), 2);
  passed.dispose();
});

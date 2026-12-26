import { Box3, Group, Mesh, Triangle, Vector3, type Object3D } from 'three';
import { expect, it } from 'vitest';
import type { CityServices } from '../city/mason';
import { buildShelf } from './index';
import { shelfLight } from './light';
import { blades, gate, landing } from './plan';

it('leaves the opening, the valves and the way down through the hollow clear', () => {
  const scene = new Group();
  const none = () => () => undefined;
  const drop = buildShelf(
    {
      render: {
        add: (object: Object3D) => scene.add(object),
        remove: (object: Object3D) => scene.remove(object),
      },
      physics: { addCollider: () => ({ id: 1 }), removeCollider: none },
      bus: { on: none, emit: none },
      world: { heightAt: () => 0 },
    } as unknown as CityServices,
    shelfLight(),
  );
  const [x, y, z] = gate;
  const box = (low: readonly number[], high: readonly number[]) =>
    new Box3(new Vector3(...low), new Vector3(...high));
  const clear = [
    // Where the shutter stands, and where it goes down to.
    box([x - 0.12, y - 3.4, z - 1.165], [x + 0.12, y + 3.05, z + 1.165]),
    box([x - 3, y + 0.1, z - 1.15], [x + 3, y + 3, z + 1.15]),
    // In front of each valve.
    ...[-1.62, 1.62].map((on) =>
      box([x + 0.42, y + 1.1, z + on - 0.41], [x + 0.9, y + 2, z + on + 0.41]),
    ),
    // From the edge of the landing down between the blades.
    box([blades[4].x - 1, -51.5, z - 1.3], [x - landing.r - 0.6, -18, z + 1.3]),
  ];
  const face = new Triangle();
  let faces = 0;
  scene.traverse((each) => {
    if (!(each instanceof Mesh)) return;
    const at = (each as Mesh).geometry.getAttribute('position');
    const index = (each as Mesh).geometry.getIndex();
    if (!index) throw new Error('Missing faces');
    for (let i = 0; i < index.count; i += 3) {
      face.a.fromBufferAttribute(at, index.getX(i));
      face.b.fromBufferAttribute(at, index.getX(i + 1));
      face.c.fromBufferAttribute(at, index.getX(i + 2));
      faces++;
      const hit = clear.findIndex((space) => space.intersectsTriangle(face));
      if (hit >= 0) throw new Error(`Something stands in space ${String(hit)}`);
    }
  });
  expect(faces).toBeGreaterThan(10_000);
  expect(faces).toBeLessThan(80_000);
  drop();
  expect(scene.children).toHaveLength(0);
});

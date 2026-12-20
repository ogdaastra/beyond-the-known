import { expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { cutStone } from './stone';

it.each([true, false])('keeps the climb centre flush and the landing level at full=%s', (full) => {
  const geometry = cutStone(true, full);
  const material = new MeshBasicMaterial();
  const mesh = new Mesh(geometry, material);
  const distance = (x: number, y: number, z: number, dir: Vector3) =>
    new Raycaster(new Vector3(x, y, z), dir).intersectObject(mesh)[0]?.distance;
  for (const x of [-0.25, 0, 0.25]) {
    expect(distance(x, 2, 0, new Vector3(0, -1, 0))).toBeCloseTo(1, 5);
    for (const y of [-0.25, 0, 0.25, 0.5, 0.7])
      expect(distance(x, y, 2, new Vector3(0, 0, -1))).toBeCloseTo(1, 2);
  }
  const wall = [0.1, 0.32, 0.55, 0.78].map((y) => distance(0.65, y, 2, new Vector3(0, 0, -1)) ?? 0);
  expect(Math.max(...wall) - Math.min(...wall)).toBeGreaterThan(0.025);
  // No cracks between the six independently indexed sides.
  const edges = new Map<string, number>();
  const p = geometry.getAttribute('position');
  const index = geometry.index;
  if (!index) throw new Error('Missing rock indices');
  for (let k = 0; k < index.count; k += 3) {
    const a = new Vector3().fromBufferAttribute(p, index.getX(k));
    const b = new Vector3().fromBufferAttribute(p, index.getX(k + 1));
    const c = new Vector3().fromBufferAttribute(p, index.getX(k + 2));
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const key = [u.toArray().join(','), v.toArray().join(',')].sort().join('/');
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
    expect(b.sub(a).cross(c.sub(a)).length()).toBeGreaterThan(0.0001);
  }
  expect(new Set(edges.values())).toEqual(new Set([2]));
  geometry.dispose();
  material.dispose();
});

import { shelfPassages } from '../../../src/world/shelf-passages';
import { Ray, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { bake } from './basin';
import { survey } from '../survey';
import { bakeEntrance, basinPassage } from '../../../src/world/entrance';

const { vertices, indices } = bakeEntrance();
const points = Array.from(indices, (i) => new Vector3().fromArray(vertices, i * 3));
it('closes every edge with opposite winding and no collapsed faces', () => {
  const edges = new Set<string>();
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = points.slice(i, i + 3);
    if (!a || !b || !c) throw new Error('Incomplete triangle');
    expect(b.clone().sub(a).cross(c.clone().sub(a)).length()).toBeGreaterThan(0.01);
    for (let k = 0; k < 3; k++) {
      const u = indices[i + k],
        v = indices[i + ((k + 1) % 3)];
      const key = String(u) + '/' + String(v);
      expect(edges.has(key)).toBe(false);
      edges.add(key);
    }
  }
  for (const key of edges) expect(edges.has(key.split('/').reverse().join('/'))).toBe(true);
});

function hits(ray: Ray, pointsToCheck = points) {
  const distances: number[] = [];
  for (let i = 0; i < pointsToCheck.length; i += 3) {
    const a = pointsToCheck[i],
      b = pointsToCheck[i + 1],
      c = pointsToCheck[i + 2];
    if (!a || !b || !c) throw new Error('Incomplete triangle');
    const hit = ray.intersectTriangle(a, b, c, true, new Vector3());
    if (hit) distances.push(ray.origin.distanceTo(hit));
  }
  return Math.min(...distances);
}

it('admits a standing traversal in either direction under a continuous roof', () => {
  for (let x = -0.8; x <= 0.8; x += 0.2) {
    for (const z of [1, -11]) {
      const direction = new Vector3(0, 0, z === 1 ? -1 : 1);
      for (const y of [0, 0.9, 1.8])
        expect(hits(new Ray(new Vector3(x, y, z), direction))).toBe(Infinity);
    }
    for (let z = -0.1; z > -10; z -= 0.25) {
      const height = hits(new Ray(new Vector3(x, 0, z), new Vector3(0, 1, 0)));
      expect(height).toBeGreaterThan(2);
      expect(height).toBeLessThan(4);
    }
  }
});

it('buries both feet in the live terrace without a step under the crown', () => {
  const { sample } = survey([
    { x: 0, z: 0, file: 'basin-se.bin', heights: new Float32Array(bake(0, 0).buffer) },
  ]);
  const [x, y, z] = basinPassage;
  for (let i = -6; i <= 6; i += 2)
    for (let j = -12; j <= 2; j += 2) {
      const ground = sample(x + i, z + j);
      if (ground === null) throw new Error('Missing floor');
      expect(Math.abs(ground - y)).toBeLessThan(0.15);
    }
});

it('provides two submerged passages with rising ceilings and unobstructed exits', () => {
  const { sample } = survey(
    [-1, 0].map((x) => ({
      x,
      z: -2,
      file: 'shelf.bin',
      heights: new Float32Array(bake(x, -2).buffer),
    })),
  );
  for (const {
    position: [x, y, z],
    lift,
  } of shelfPassages) {
    for (let i = -6; i <= 6; i += 2)
      for (let j = -12; j <= 2; j += 2)
        if (Math.abs(i) <= 2) expect(sample(x + i, z + j)).toBe(y);
        else expect(sample(x + i, z + j)).toBeGreaterThanOrEqual(y);
    const shape = bakeEntrance(lift);
    const faces = Array.from(shape.indices, (i) => new Vector3().fromArray(shape.vertices, i * 3));
    for (const offset of [-0.5, 0, 0.5]) {
      let last = 2;
      for (let d = 0.1; d < 10; d += 0.2) {
        const ray = new Ray(new Vector3(offset, 0, -d), new Vector3(0, 1, 0));
        const ceiling = hits(ray, faces);
        expect(ceiling).toBeGreaterThan(last);
        expect(y + ceiling).toBeLessThan(-2);
        last = ceiling;
      }
      for (const start of [1, -11]) {
        for (const level of [0.3, 1.3, 2.2]) {
          const ray = new Ray(
            new Vector3(offset, level, start),
            new Vector3(0, 0, start === 1 ? -1 : 1),
          );
          expect(hits(ray, faces)).toBe(Infinity);
        }
      }
    }
  }
});

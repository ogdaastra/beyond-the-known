import { Color, MeshBasicMaterial, Vector3, type BufferGeometry } from 'three';
import { expect, it } from 'vitest';
import { suitLook } from '../contracts';
import { armModel, FINGERS } from './arm-model';

const { mesh, bones, palm } = armModel(-1, new MeshBasicMaterial());
const shape: BufferGeometry = mesh.geometry;
const at = shape.getAttribute('position');
const tints = shape.getAttribute('color');
const cord = new Color(suitLook(null).pipe);
const middle = palm.getWorldPosition(new Vector3()).z;

it('has no holes from the wrist to the fingertips', () => {
  // Where two colours meet there are two corners in the same place.
  const places = new Map<string, number>();
  const place = Array.from({ length: at.count }, (_, i) => {
    const key = [at.getX(i), at.getY(i), at.getZ(i)].map((n) => Math.round(n * 1e6)).join();
    const known = places.get(key) ?? places.size;
    places.set(key, known);
    return known;
  });
  const edges = new Map<string, number>();
  const { index } = shape;
  if (!index) throw new Error('No triangles');
  for (let i = 0; i < index.count; i += 3) {
    const corners = [0, 1, 2].map((j) => index.getX(i + j));
    // The sleeve and the strap go over the end of it, and the cord lies on top.
    if (corners.some((corner) => at.getZ(corner) > middle + 0.04)) continue;
    if (corners.every((corner) => Math.abs(tints.getX(corner) - cord.r) < 0.01)) continue;
    for (const j of [0, 1, 2]) {
      const [a = 0, b = 0] = [corners[j], corners[(j + 1) % 3]].map((n) => place[n ?? 0] ?? 0);
      if (a !== b) edges.set(`${a} ${b}`, (edges.get(`${a} ${b}`) ?? 0) + 1);
    }
  }
  const open = [...edges.keys()].filter((edge) => {
    const [a, b] = edge.split(' ');
    return !edges.has(`${b} ${a}`);
  });
  const rim = open.filter((edge) => {
    const [a] = edge.split(' ').map(Number);
    return at.getZ(place.indexOf(a ?? 0)) < middle + 0.03;
  });
  expect(edges.size).toBeGreaterThan(9000);
  expect(rim).toEqual([]);
});

it('has fingers as thick as those of a hand in a thin glove', () => {
  const [shares, joints] = [shape.getAttribute('skinWeight'), shape.getAttribute('skinIndex')];
  const point = new Vector3();
  for (const first of FINGERS) {
    const bone = bones[first + 1];
    if (!bone) throw new Error('No such joint');
    const back = bone.matrixWorld.clone().invert();
    let [wide, high] = [0, 0];
    for (let i = 0; i < at.count; i++) {
      if (joints.getX(i) !== first + 1 || shares.getX(i) < 0.98) continue;
      point.fromBufferAttribute(at, i).applyMatrix4(back);
      wide = Math.max(wide, Math.abs(point.y));
      high = Math.max(high, Math.abs(point.x));
    }
    for (const half of [wide, high]) {
      expect(half * 2000).toBeGreaterThan(12);
      expect(half * 2000).toBeLessThan(21);
    }
  }
});

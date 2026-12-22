import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from 'three';
import { expect, it, vi } from 'vitest';
import { carving } from './story-kit';
import { landmarkKeys } from './landmarks';
import { landmarkCuts } from './landmark-cuts';
import { scatterScree } from './scree';
import { fractureRock } from './stone';

function inspect(geometry: BufferGeometry) {
  const count = geometry.getAttribute('position').count;
  for (const key of ['position', 'normal', 'color', 'uv']) {
    const field = geometry.getAttribute(key);
    expect(field.count).toBe(count);
    expect(field.array.every(Number.isFinite)).toBe(true);
  }
  const normal = geometry.getAttribute('normal');
  const n = new Vector3();
  for (let i = 0; i < count; i++)
    if (n.fromBufferAttribute(normal, i).lengthSq() < 0.98)
      throw new Error('Collapsed face at ' + String(i));
  geometry.computeBoundingBox();
  geometry.dispose();
  return count;
}

it.each(['listen', 'read', 'witness'] as const)(
  'keeps both faces of the %s carving and its response in one aligned pair of batches',
  (form) => {
    const near = carving(form, false),
      far = carving(form, true);
    for (const key of ['stone', 'light'] as const) {
      const detail = inspect(near[key]);
      expect(detail).toBeGreaterThan(inspect(far[key]));
      const bounds = near[key].boundingBox;
      expect(bounds?.max.z).toBeCloseTo(-(bounds?.min.z ?? 0), 4);
      expect(bounds?.max.y).toBeLessThan(2.2);
    }
    expect(near.stone.getAttribute('position').count).toBeGreaterThan(20000);
  },
);

it('fits every occupied coastal anchor, leaving the retired placeholder and through-route clear', () => {
  expect(landmarkCuts('landing')).toBeUndefined();
  for (const key of landmarkKeys.slice(1, 13)) {
    const geometry = landmarkCuts(key);
    if (!geometry) throw new Error('Missing relief for ' + key);
    expect(inspect(geometry)).toBeGreaterThan(300);
    if (key === 'arc') {
      const pos = geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++)
        if (pos.getY(i) < 3 && Math.abs(pos.getX(i)) < 1.5) throw new Error('Blocked opening');
    }
  }
});

it('roots splinters on an inclined tile and repeats the distribution on reload without touching collision', () => {
  const xyz: number[] = [],
    index: number[] = [];
  for (let j = 0; j <= 64; j++)
    for (let i = 0; i <= 64; i++) {
      const id = xyz.length / 3;
      xyz.push(i * 2, i * 0.5 - j * 0.25, j * 2);
      if (i && j) index.push(id - 66, id - 1, id - 65, id - 65, id - 1, id);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  geometry.setIndex(index);
  const tile = new Mesh(geometry, new MeshBasicMaterial());
  tile.position.set(-128, 0, -128);
  const sample = () => {
    const release = scatterScree(tile);
    const batch = tile.getObjectByName('scree-flakes');
    if (!(batch instanceof InstancedMesh) || !release) throw new Error('Missing local deposit');
    tile.updateMatrixWorld();
    const matrix = new Matrix4(),
      point = new Vector3();
    for (let i = 0; i < batch.count; i++) {
      batch.getMatrixAt(i, matrix);
      const height = matrix.elements[5];
      point.setFromMatrixPosition(matrix).applyMatrix4(batch.matrixWorld);
      expect(point.y + 0.08 * height).toBeCloseTo((point.x + 128) / 4 - (point.z + 128) / 8, 4);
    }
    const disposed = vi.fn();
    (batch as InstancedMesh).geometry.addEventListener('dispose', disposed);
    batch.addEventListener('dispose', disposed);
    release();
    expect(disposed).toHaveBeenCalledTimes(2);
    expect(tile.children).toHaveLength(0);
    return batch.instanceMatrix.array;
  };
  expect(sample()).toEqual(sample());
  expect(Array.from(geometry.getAttribute('position').array)).toEqual(xyz);
  expect(Array.from(geometry.index?.array ?? [])).toEqual(index);
  geometry.dispose();
  tile.material.dispose();
});

it('keeps all subdivided outcrop edges closed across face projections', () => {
  const box = new BoxGeometry(2, 2, 2, 4, 4, 4);
  fractureRock(box);
  const points = box.getAttribute('position'),
    index = box.index;
  if (!index) throw new Error('Unindexed outcrop');
  const edges = new Map<string, number>();
  const vertex = (i: number) =>
    new Vector3().fromBufferAttribute(points, index.getX(i)).toArray().join(',');
  for (let i = 0; i < index.count; i += 3) {
    const a = vertex(i),
      b = vertex(i + 1),
      c = vertex(i + 2);
    for (const pair of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const key = pair.sort().join('/');
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  expect(new Set(edges.values())).toEqual(new Set([2]));
  box.dispose();
});

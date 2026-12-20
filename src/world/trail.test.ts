import { expect, it } from 'vitest';
import { groundHeight, meshTerrain } from './terrain/mesh';
import { makeApproach } from './trail';

it('keeps worn sand on the same ground triangles and fades to bare terrain', () => {
  const data = Float32Array.from({ length: 67 ** 2 }, (_, i) => Math.sin(i));
  const ground = meshTerrain(data, 'full');
  const tile = { x: 0, z: 0, key: '0,0', lod: 'full' } as const;
  expect(makeApproach({ ...tile, lod: 'low' }, ground)).toBeUndefined();
  expect(makeApproach({ ...tile, x: 1 }, ground)).toBeUndefined();
  const strip = makeApproach(tile, ground);
  if (!strip) throw new Error('No wear');
  const { geometry, material } = strip;
  const pos = geometry.getAttribute('position');
  const tint = geometry.getAttribute('color');
  const indices = geometry.getIndex();
  if (!indices) throw new Error('Missing approach');
  // Also compare inside each triangle. Different diagonals agree only at the corners.
  let gap = 0;
  for (let i = 0; i < indices.count; i += 3) {
    let x = 0,
      y = 0,
      z = 0;
    for (let k = 0; k < 3; k++) {
      const j = indices.getX(i + k);
      x += pos.getX(j);
      y += pos.getY(j);
      z += pos.getZ(j);
    }
    gap = Math.max(gap, Math.abs(groundHeight(ground, x / 3, z / 3) - y / 3));
  }
  expect(gap).toBeLessThan(1e-5);
  const rows = new Set<number>();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    if (x === 20 || z === 10 || z === 82) expect(tint.getW(i)).toBe(0);
    if (Math.abs(x - (z - 16) / 4) < 1 && tint.getW(i) > 0.25) rows.add(z);
  }
  for (let z = 50; z <= 78; z += 0.5) expect(rows.has(z), String(z)).toBe(true);
  geometry.dispose();
  material.dispose();
});

it('fits two scoured strips to the northern tiles without adding a collider', () => {
  const data = Float32Array.from({ length: 67 ** 2 }, (_, i) => Math.sin(i));
  const ground = meshTerrain(data, 'full');
  for (const x of [-1, 0]) {
    const tile = { x, z: -2, lod: 'full', key: [x, -2].join(',') } as const;
    expect(makeApproach({ ...tile, lod: 'low' }, ground)).toBeUndefined();
    const sand = makeApproach(tile, ground);
    if (!sand) throw new Error('Missing return strip');
    const pos = sand.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) - 128 * x,
        v = pos.getZ(i) + 256;
      expect(pos.getY(i)).toBeCloseTo(groundHeight(ground, u, v), 5);
    }
    sand.geometry.dispose();
    sand.material.dispose();
  }
});

it('carries the sand profile across the shared survey seam to the shore', () => {
  const ground = meshTerrain(new Float32Array(67 ** 2), 'full');
  const columns = [-1, 0].map((x) => {
    const mesh = makeApproach({ x, z: 0, key: [x, 0].join(','), lod: 'full' }, ground);
    if (!mesh) throw new Error('Missing shore');
    const pos = mesh.geometry.getAttribute('position');
    const tint = mesh.geometry.getAttribute('color');
    const seam: number[] = [];
    for (let i = 0; i < pos.count; i++) if (pos.getX(i) === 0) seam.push(tint.getW(i));
    mesh.geometry.dispose();
    mesh.material.dispose();
    return seam;
  });
  expect(columns[0]).toEqual(columns[1]);
  expect(Math.max(...(columns[0] ?? []))).toBeGreaterThan(0.3);
});

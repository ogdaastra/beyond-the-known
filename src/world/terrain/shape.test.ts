import { expect, it } from 'vitest';
import type { Part, TerrainTile } from '../../contracts';
import { shapeOf } from './shape';

const faces = (...list: number[]) => new Uint16Array(list);
const tile = {
  positions: new Float32Array([0, 1, 0, 0, -3, 0, 0, 0, 0, 0, 2, 0]),
  normals: new Int8Array(16),
  colours: new Uint16Array(16),
  floors: new Uint8Array(16),
  spheres: new Float32Array([1, 0, 0, 2, 0, 0, 0, 0, 9, 0, 0, 1]),
  levels: [
    { stray: 0, squares: [faces(0, 1, 2, 1, 2, 3), faces(), faces(1, 2, 3)] },
    { stray: 0.5, squares: [faces(0, 1, 3), faces(), faces()] },
  ],
} as unknown as TerrainTile;

it('makes one shape of a tile, and says where each square of it is at every level', () => {
  const shape = shapeOf(tile);
  const parts = shape.userData['parts'] as readonly Part[];
  expect([...(shape.index?.array ?? [])]).toEqual([0, 1, 2, 1, 2, 3, 1, 2, 3, 0, 1, 3]);
  // An empty square is no part of it, and one with nothing simpler always stays as it is.
  expect(parts).toEqual([
    {
      center: [1, 0, 0],
      radius: 2,
      tall: 3,
      finest: { start: 0, count: 6 },
      simpler: [{ start: 9, count: 3, error: 0.3 }],
    },
    { center: [9, 0, 0], radius: 1, tall: 3, finest: { start: 6, count: 3 }, simpler: [] },
  ]);
  // Whoever knows nothing of parts draws all of the finest, and nothing twice.
  expect(shape.drawRange).toEqual({ start: 0, count: 9 });
  expect(shape.boundingSphere?.center.x).toBeCloseTo(4.5);
  expect(shape.boundingSphere?.radius).toBeCloseTo(5.5);
});

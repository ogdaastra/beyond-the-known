import { describe, expect, it } from 'vitest';
import { meshTerrain, type TerrainMesh } from './mesh';

function tile(side: 'west' | 'east'): Float32Array<ArrayBuffer> {
  // Two overlapping windows on a ridge. Include fine variations between
  // coarse vertices to catch simplified edges and mismatched normal stencils.
  const profile = [8, 15, 5, -4, -6];
  return Float32Array.from({ length: 67 * 67 }, (_, i) => {
    const x = (i % 67) - 1 - (side === 'west' ? 64 : 0);
    const z = Math.floor(i / 67) - 1;
    const row = Math.max(0, Math.min(4, Math.floor(z / 16)));
    return (profile[row] ?? 0) + x / 4 + (z % 4) / 2;
  });
}

const levels = ['full', 'low'] as const;

function edge(mesh: TerrainMesh, axis: 0 | 2, boundary: number) {
  const points = [];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    if (mesh.positions[i + axis] === boundary) {
      points.push({
        along: mesh.positions[i + 2 - axis] ?? -1,
        height: mesh.positions[i + 1],
        normal: mesh.normals.slice(i, i + 3),
      });
    }
  }
  return points.sort((a, b) => a.along - b.along);
}

describe('worker terrain kernel', () => {
  for (const lod of levels) {
    it(`covers the tile once with upward ${lod} faces and no open internal edges`, () => {
      const { positions, indices, normals } = meshTerrain(tile('west'), lod);
      expect(positions.length).toBe((lod === 'full' ? 4225 : 541) * 3);
      expect(normals.length).toBe(positions.length);
      expect(indices.length).toBe((lod === 'full' ? 8192 : 824) * 3);
      const edges = new Map<string, number>();
      let area = 0;
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i],
          b = indices[i + 1],
          c = indices[i + 2];
        if (a === undefined || b === undefined || c === undefined)
          throw new Error('Missing triangle');
        const at = (id: number, axis: number) => {
          const value = positions[id * 3 + axis];
          if (value === undefined) throw new Error('Invalid vertex index');
          return value;
        };
        const cross =
          (at(b, 2) - at(a, 2)) * (at(c, 0) - at(a, 0)) -
          (at(b, 0) - at(a, 0)) * (at(c, 2) - at(a, 2));
        if (cross <= 0) throw new Error('Degenerate or inverted triangle');
        area += cross / 2;
        for (const [u, v] of [
          [a, b],
          [b, c],
          [c, a],
        ] as const) {
          const key = `${Math.min(u, v)},${Math.max(u, v)}`;
          edges.set(key, (edges.get(key) ?? 0) + 1);
        }
      }
      expect(area).toBe(128 * 128);
      const boundary = [...edges].filter(([, count]) => count === 1);
      expect(boundary).toHaveLength(4 * 64);
      expect(Math.max(...edges.values())).toBe(2);
      for (const [key] of boundary) {
        const [u = 0, v = 0] = key.split(',').map(Number);
        const length = Math.hypot(
          Number(positions[3 * u]) - Number(positions[3 * v]),
          Number(positions[3 * u + 2]) - Number(positions[3 * v + 2]),
        );
        expect(length).toBe(2);
        expect(
          [0, 2].some((axis) => {
            const x = positions[3 * u + axis];
            return (x === 0 || x === 128) && x === positions[3 * v + axis];
          }),
        ).toBe(true);
      }
    });

    for (const other of levels) {
      it(`matches all four edges at ${lod}/${other}, including heights and normals`, () => {
        const west = tile('west');
        const east = tile('east');
        const rotate = (h: Float32Array) =>
          Float32Array.from(h, (_, i) => Number(h[(i % 67) * 67 + Math.floor(i / 67)]));
        const a = meshTerrain(west, lod);
        const b = meshTerrain(east, other);
        const shared = edge(a, 0, 128);
        expect(shared).toHaveLength(65);
        expect(shared).toEqual(edge(b, 0, 0));
        expect(edge(meshTerrain(rotate(west), lod), 2, 128)).toEqual(
          edge(meshTerrain(rotate(east), other), 2, 0),
        );
      });
    }
  }

  it('reads source elevations without changing the input', () => {
    const heights = tile('west');
    const copy = heights.slice();
    const mesh = meshTerrain(heights, 'full');
    expect(
      edge(mesh, 0, 128)
        .filter((p) => p.along % 32 === 0)
        .map((p) => p.height),
    ).toEqual([8, 15, 5, -4, -6]);
    expect(heights).toEqual(copy);
  });

  it('rejects truncated data and invalid heights even in the halo', () => {
    expect(() => meshTerrain(new Float32Array(65 * 65), 'low')).toThrow('67');
    const data = tile('east');
    for (const bad of [NaN, Infinity, 513, -513]) {
      data[0] = bad;
      expect(() => meshTerrain(data, 'low')).toThrow('height');
    }
  });
});

import { z } from 'zod';
import { regionDefinitionSchema, type RegionDefinition } from '../../src/contracts';
import { CHUNK_SIZE, chunkIndex } from '../../src/world/chunk-grid';

const axis = z.int().min(-6).max(5);
export const sources = z
  .array(
    z.object({
      x: axis,
      z: axis,
      file: z.string().regex(/^[a-z0-9_-]+\.bin$/),
    }),
  )
  .min(1);
export type Source = z.infer<typeof sources>[number];
export interface Tile extends Source {
  heights: Float32Array;
}
export type Point = [number, number, number];

export function survey(tiles: Tile[]) {
  if (!tiles.length) throw new Error('No terrain');
  const grid = new Map<number, Float32Array>();
  const x = tiles.map((t) => t.x),
    z = tiles.map((t) => t.z);
  const west = Math.min(...x) * CHUNK_SIZE,
    north = Math.min(...z) * CHUNK_SIZE;
  const east = (1 + Math.max(...x)) * CHUNK_SIZE,
    south = (1 + Math.max(...z)) * CHUNK_SIZE;
  for (const t of tiles) {
    const key = t.z * 12 + t.x;
    if (grid.has(key)) throw new Error('Duplicate tile');
    if (
      t.heights.length !== 67 ** 2 ||
      t.heights.some((h) => !Number.isFinite(h) || Math.abs(h) > 512)
    )
      throw new Error('Invalid tile ' + t.file);
    grid.set(key, t.heights);
  }

  function sample(x: number, z: number): number | null {
    if (x < west || x >= east || z < north || z >= south || x % 2 || z % 2) return null;
    const cx = chunkIndex(x),
      cz = chunkIndex(z);
    return (
      grid.get(cz * 12 + cx)?.[
        ((z - cz * CHUNK_SIZE) / 2 + 1) * 67 + (x - cx * CHUNK_SIZE) / 2 + 1
      ] ?? null
    );
  }

  function region(id: string, name: string, biome: string, spawn: Point): RegionDefinition {
    if (sample(spawn[0], spawn[2]) !== spawn[1]) throw new Error('Choose a marker on terrain');
    return regionDefinitionSchema.parse({
      schemaVersion: 1,
      id: id.trim(),
      name: name.trim(),
      biome: biome.trim(),
      bounds: { min: [west, -512, north], max: [east, 513, south] },
      spawn,
      adjacent: [],
    });
  }
  return { west, north, east, south, sample, region };
}

import type { ChunkLod } from '../contracts';

export const CHUNK_SIZE = 128;
const HALF_GRID = 6;

export interface Chunk {
  readonly key: string;
  readonly x: number;
  readonly z: number;
  readonly lod: ChunkLod;
}

export function chunkIndex(metres: number): number {
  return Math.floor(metres / CHUNK_SIZE);
}

function inBounds(index: number): boolean {
  return index >= -HALF_GRID && index < HALF_GRID;
}

/** Signed tile indices in, nearest ring first out. Clip at the authored envelope. */
export function chunkPlan(cx: number, cz: number, viewDistance: number): Map<string, Chunk> {
  const plan = new Map<string, Chunk>();
  if (!inBounds(cx) || !inBounds(cz)) return plan;
  const radius = Math.min(2 * HALF_GRID - 1, Math.max(1, Math.ceil(viewDistance / CHUNK_SIZE)));
  for (let ring = 0; ring <= radius; ring++) {
    for (let z = cz - ring; z <= cz + ring; z++) {
      if (!inBounds(z)) continue;
      for (let x = cx - ring; x <= cx + ring; x++) {
        if (!inBounds(x) || Math.max(Math.abs(x - cx), Math.abs(z - cz)) !== ring) continue;
        const key = `${x},${z}`;
        plan.set(key, { key, x, z, lod: ring <= 1 ? 'full' : 'low' });
      }
    }
  }
  return plan;
}

import type { ChunkLod } from '../contracts';

export const CHUNK_SIZE = 128;
const HALF_GRID = 6;
/** Rings around the player with their whole surface, everything standing on it and collision. */
const FULL_RINGS = 3;

export interface Chunk {
  readonly key: string;
  readonly x: number;
  readonly z: number;
  readonly lod: ChunkLod;
}

/** How many tiles apart two places are, counting a diagonal as one. */
export function ringOf(chunk: Pick<Chunk, 'x' | 'z'>, cx: number, cz: number): number {
  return Math.max(Math.abs(chunk.x - cx), Math.abs(chunk.z - cz));
}

export function lodAt(ring: number): ChunkLod {
  return ring <= FULL_RINGS ? 'full' : 'low';
}

/** The furthest ring kept for this view distance. */
export function reach(viewDistance: number): number {
  return Math.min(2 * HALF_GRID - 1, Math.max(FULL_RINGS, Math.ceil(viewDistance / CHUNK_SIZE)));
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
  const radius = reach(viewDistance);
  for (let ring = 0; ring <= radius; ring++) {
    for (let z = cz - ring; z <= cz + ring; z++) {
      if (!inBounds(z)) continue;
      for (let x = cx - ring; x <= cx + ring; x++) {
        if (!inBounds(x) || ringOf({ x, z }, cx, cz) !== ring) continue;
        const key = `${x},${z}`;
        plan.set(key, { key, x, z, lod: lodAt(ring) });
      }
    }
  }
  return plan;
}

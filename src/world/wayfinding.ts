import type { DiscoveryDefinition } from '../contracts';
import { placeCourts } from './courts';
import { CHUNK_SIZE, chunkIndex, type Chunk } from './chunk-grid';
import { groundHeight, type TerrainMesh } from './terrain/mesh';
import { Stonework, type Course } from './stonework';

// Each fin curves towards the open side. Height is above local ground,
// including the submerged pedestal. Keep the lane and the ascent clear.
const bearings = [
  [10, 68, 4.6, 0.14],
  [18, 60, 2.6, 3.3],
  [4, 50, 5.4, 0.3],
  [4, 34, 3.8, 3.4],
  [-10, 32, 2.5, 0.25],
  [-4, 16, 4.2, 3.8],
  [-24, 14, 4.8, 0.1],
  [-12, 0, 3.1, 3.2],
  [-20, -10, 5.8, -0.5],
  [-12, -18, 4.3, -0.2],
  [-2, -30, 5.2, 3.6],
  [-18, -38, 3.4, 0.6],
  [-16, -52, 4.2, 3.5],
  [-32, -60, 5.8, 2.4],
  [-42, -62, 10, 0.6],
  [-48, -66, 16, 2.7],
  [-62, -70, 30, 0.25],
  [-68, -86, 23, 0.15],
  [-56, -96, 16, 3.3],
  [-66, -118, 19, 0.25],
  [-54, -120, 21, 3.4],
  [-50, -138, 21, -0.75],
  [-44, -154, 18, -1],
  [-30, -156, 19, -2],
  [-20, -166, 17, -1.2],
  [-8, -162, 10, 0.1],
  [6, -170, 8, 3.3],
  [6, -188, 10, 3.3],
  [-5, -196, 13, 0.2],
  [8, -210, 12, 3.3],
  [-10, -222, 9, 1.4],
] as const;

const slate = 0x254650,
  bronze = 0xcf7842,
  shell = 0xffdfa3,
  jade = 0x68fff2;
function fin(stone: Stonework, x: number, y: number, z: number, h: number, yaw: number) {
  // Keep the same recognisable fork at the waterline even in deep water.
  const scale = Math.min(1.7, h / 5);
  const base = h - 4.4 * scale;
  const courses: Course[] = [
    [-1.6, 0, 1.05, 0.72, slate],
    [base, 0, 0.72, 0.55, 0x446165],
    [base + 0.36 * scale, 0, 0.83, 0.61, bronze],
    [base + 0.48 * scale, 0, 0.82, 0.6, shell],
    [base + 0.55 * scale, 0, 0.68, 0.52, slate],
    [h - 2.46 * scale, -0.19, 0.51, 0.4, slate],
    [h - 1.55 * scale, -0.02, 0.42, 0.35, bronze],
    [h - 1.46 * scale, 0.01, 0.41, 0.34, jade],
    [h - 1.15 * scale, 0.17, 0.37, 0.29, jade],
    [h - 1.1 * scale, 0.21, 0.36, 0.28, bronze],
    [h - 0.48 * scale, 0.78, 0.25, 0.19, shell],
    [h, 1.68, 0.05, 0.05, shell],
  ];
  stone.add(
    [x, y, z],
    yaw,
    courses.map(([level, u, r, d, c]) => [level, u * scale, r * scale, d * scale, c]),
  );
  stone.add(
    [x, y + h - 4.4 * scale, z],
    yaw,
    [
      [0, 0, 0.68, 0.42, slate],
      [1.4, 0.52, 0.32, 0.27, bronze],
      [2.18, 0.85, 0.16, 0.2, jade],
      [3, 1.62, 0.03, 0.03, shell],
    ],
    8,
    scale,
  );
}

export function makeBearings(
  chunk: Chunk,
  ground: TerrainMesh,
  sites: readonly DiscoveryDefinition[],
) {
  if (chunk.lod !== 'full') return;
  const stone = new Stonework();
  for (const [x, z, height, yaw] of bearings) {
    if (chunkIndex(x) !== chunk.x || chunkIndex(z) !== chunk.z) continue;
    const y = groundHeight(ground, x - chunk.x * CHUNK_SIZE, z - chunk.z * CHUNK_SIZE);
    fin(stone, x, y, z, height, yaw);
  }
  placeCourts(stone, chunk, ground, sites);
  return stone.build('route-fins-' + chunk.key);
}

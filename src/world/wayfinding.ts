import type { DiscoveryDefinition, Vec3 } from '../contracts';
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
  [-32, -64, 5.8, 2.4],
  [-38, -68, 10, 0.6],
  [-50, -66, 16, 2.7],
  [-62, -70, 30, 0.25],
  [-68, -86, 23, 0.15],
  [-56, -96, 16, 3.3],
  [-66, -118, 19, 0.25],
  [-54, -120, 21, 3.4],
  [-50, -138, 21, -0.75],
  [-42, -154, 18, -1],
  [-30, -156, 19, -2],
  [-20, -162, 17, -1.2],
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
/** Every fin was cut by hand and has stood in its own weather. They share a fork and little else. */
const cuts = [
  { lean: 1, waist: 1, sides: 8, prong: 1, crown: 0, belt: bronze, rings: 0 },
  { lean: 0.72, waist: 1.2, sides: 6, prong: 0.78, crown: 0.62, belt: 0x8f7a58, rings: 2 },
  { lean: 1.22, waist: 0.84, sides: 7, prong: 1.16, crown: 0, belt: 0x5d8f86, rings: 1 },
  { lean: 0.9, waist: 1.08, sides: 5, prong: 0.55, crown: 0, belt: 0xb58a4a, rings: 3 },
  { lean: 1.1, waist: 0.94, sides: 9, prong: 0.92, crown: 0.45, belt: 0x9c5f49, rings: 0 },
] as const;

function fin(
  stone: Stonework,
  [x, y, z]: Vec3,
  h: number,
  yaw: number,
  { lean, waist, sides, prong, crown, belt, rings }: (typeof cuts)[number],
) {
  // Keep the same recognisable fork at the waterline even in deep water.
  const scale = Math.min(1.7, h / 5);
  const base = h - 4.4 * scale;
  const shaft: Course[] = [
    [-1.6, 0, 1.05, 0.72, slate],
    [base, 0, 0.72, 0.55, 0x446165],
    [base + 0.36 * scale, 0, 0.83, 0.61, bronze],
    [base + 0.48 * scale, 0, 0.82, 0.6, shell],
    [base + 0.55 * scale, 0, 0.68, 0.52, slate],
    [h - 2.46 * scale, -0.19, 0.51, 0.4, slate],
    [h - 1.55 * scale, -0.02, 0.42, 0.35, belt],
    [h - 1.46 * scale, 0.01, 0.41, 0.34, jade],
    [h - 1.15 * scale, 0.17, 0.37, 0.29, jade],
    [h - 1.1 * scale, 0.21, 0.36, 0.28, belt],
    [h - 0.48 * scale, 0.78, 0.25, 0.19, shell],
    [h, 1.68, 0.05, 0.05, shell],
  ];
  // Some crowns came down long ago and end in a blunt break.
  const courses = crown
    ? shaft.map((course, i): Course =>
        i < shaft.length - 1
          ? course
          : [h - 0.48 * scale * crown, 0.78 + 0.3 * (1 - crown), 0.2, 0.15, 0x446165],
      )
    : shaft;
  stone.add(
    [x, y, z],
    yaw,
    courses.map(([level, u, r, d, c]) => [
      level,
      u * scale * lean,
      r * scale * (level > base ? waist : 1),
      d * scale * waist,
      c,
    ]),
    sides,
  );
  // Tally bands let into the shaft, from one to three of them.
  for (let i = 0; i < rings; i++) {
    const level = base + (0.72 + 0.24 * i) * scale;
    const grip = (0.68 - 0.05 * i) * scale * waist;
    stone.add(
      [x, y + level, z],
      yaw,
      [
        [0, -0.04 * scale * lean * (i + 1), grip, grip * 0.78, slate],
        [0.03, -0.04 * scale * lean * (i + 1), grip * 1.07, grip * 0.84, belt],
        [0.085, -0.05 * scale * lean * (i + 1), grip * 1.07, grip * 0.84, shell],
        [0.115, -0.05 * scale * lean * (i + 1), grip * 0.98, grip * 0.76, slate],
      ],
      sides,
    );
  }
  stone.add(
    [x, y + h - 4.4 * scale, z],
    yaw,
    [
      [0, 0, 0.68, 0.42, slate],
      [1.4 * prong, 0.52 * lean, 0.32, 0.27, belt],
      [2.18 * prong, 0.85 * lean, 0.16, 0.2, jade],
      [3 * prong, 1.62 * lean, 0.03, 0.03, shell],
    ],
    sides,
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
  for (const [n, [x, z, height, yaw]] of bearings.entries()) {
    if (chunkIndex(x) !== chunk.x || chunkIndex(z) !== chunk.z) continue;
    const y = groundHeight(ground, x - chunk.x * CHUNK_SIZE, z - chunk.z * CHUNK_SIZE);
    fin(stone, [x, y, z], height, yaw, cuts[(n * 3 + (n >> 2)) % cuts.length] ?? cuts[0]);
  }
  placeCourts(stone, chunk, ground, sites);
  return stone.build('route-fins-' + chunk.key);
}

import type { DiscoveryDefinition } from '../contracts';
import { CHUNK_SIZE, chunkIndex, type Chunk } from './chunk-grid';
import { groundHeight, type TerrainMesh } from './terrain/mesh';
import type { Stonework } from './stonework';

// Bearings of the open side, measured from south. The centres are the
// live placements. Keep the first two metres on either approach free.
const courts: ReadonlyMap<string, number> = new Map([
  ['basin_compact_horizon', -1.5],
  ['basin_split_blade_arches', 0.24],
  ['basin_dry_channels', 0.54],
  ['basin_subterranean_hum', -0.42],
  ['basin_hollow_sounding', -0.55],
  ['basin_gravity_reading', 0.35],
  ['basin_sunken_rib_arch', 0.3],
  ['basin_seabed_resonator', 0.3],
  ['basin_radial_tide_pools', 0.65],
  ['basin_tide_glass_fronds', -0.18],
  ['basin_chime_shell_echo', -0.53],
  ['basin_uncorroded_alloy', 0.3],
  ['basin_coastal_glyphs', 0.55],
  ['basin_sealed_aperture', 0],
  ['ruins_submerged_ribs', 0],
  ['ruins_acoustic_flutes', -0.56],
  ['ruins_submerged_alloy_seam', 0.65],
  ['ruins_phase_drifters', 0],
  ['ruins_liquid_wave_glyphs', -0.42],
  ['ruins_east_passage_carving', 0],
  ['ruins_deep_signal_clarity', 0],
  ['ruins_flooded_sluice_gate', Math.PI / 2],
]);

// Approach and departure bearings differ at a turn. Reserve a clear
// corridor on both sides, including the step back from the controls.
const walk = [
  [16, 80],
  [8, 48],
  [-8, 28],
  [0, 12],
  [-20, 12],
  [-16, -8],
  [-4, -24],
  [-12, -40],
  [-22, -52],
  [-26, -54],
  [-31, -56],
  [-40, -64],
] as const;
// Allow the eastward turn and the offshore approach as well as the inland route.
const shelf = [
  [-8, 28],
  [0, 14],
  [20, 6],
  [-20, 12],
  [-46, -12],
  [-68, -42],
] as const;
const swim = [
  [0, -167],
  [0, -176],
  [0, -185],
  [18, -184],
  [3, -185],
  [0, -190],
  [-16, -192],
  [0, -206],
  [14, -218],
  [0, -218],
  [0, -224],
  [-21, -224],
] as const;
function inLane(x: number, z: number) {
  return z < -128 ? beside(swim, x, z) : beside(walk, x, z) || beside(shelf, x, z);
}
function beside(path: readonly (readonly [number, number])[], x: number, z: number) {
  return path.some(([u, v], i) => {
    const next = path[i + 1];
    if (!next) return false;
    const dx = next[0] - u,
      dz = next[1] - v;
    const t = Math.max(0, Math.min(1, ((x - u) * dx + (z - v) * dz) / (dx * dx + dz * dz)));
    return (x - u - t * dx) ** 2 + (z - v - t * dz) ** 2 < 1.25 ** 2;
  });
}

const order = [...courts.keys()];
const plain = { sides: 6, taper: 1, cap: 0.51, tilt: 0, metal: 0xcc7945 };
/** Each court was raised by different hands: how many faces, how it narrows, and how it is topped. */
const hands = [
  plain,
  { sides: 4, taper: 0.72, cap: 0.2, tilt: 0.06, metal: 0x9a7a4c },
  { sides: 8, taper: 1.14, cap: 0.86, tilt: 0, metal: 0x5f8c84 },
  { sides: 5, taper: 0.86, cap: 0.32, tilt: -0.1, metal: 0xb8653f },
  { sides: 7, taper: 1.02, cap: 0.08, tilt: 0.12, metal: 0xc79a55 },
];

// Two broken arcs rise behind each stop. Individual feet follow the
// slope, including across tile boundaries. No platform over a drop.
export function placeCourts(
  stone: Stonework,
  chunk: Chunk,
  ground: TerrainMesh,
  sites: readonly DiscoveryDefinition[],
) {
  for (const site of sites) {
    const yaw = courts.get(site.id);
    if (yaw === undefined || !site.location || site.deprecated) continue;
    const { sides, taper, cap, tilt, metal } =
      hands[order.indexOf(site.id) % hands.length] ?? plain;
    const [cx, cy, cz] = site.location.position;
    const deep = cy < -4;
    const scale = deep ? 1.35 : 1;
    const radius = site.trigger === 'interact' ? 3.3 : 2.8 * scale;
    for (const side of [-1, 1]) {
      for (const [angle, height] of [
        [1.25, 0.32],
        [1.57, 0.68],
        [1.89, 1.35],
        [2.21, 1.95],
        [2.53, 1.1],
        [2.85, 0.46],
      ] as const) {
        const a = yaw + side * angle;
        const x = cx + radius * Math.sin(a),
          z = cz + radius * Math.cos(a);
        // Leave a clear through-line for a swimmer or a player following the trail.
        if ((Math.abs(x - cx) < 1.05 && site.trigger !== 'interact') || inLane(x, z)) continue;
        if (chunkIndex(x) !== chunk.x || chunkIndex(z) !== chunk.z) continue;
        const y = groundHeight(ground, x - chunk.x * CHUNK_SIZE, z - chunk.z * CHUNK_SIZE);
        if (Math.abs(y - cy) > 2 * scale) continue;
        // Weather has taken a little off some of them, and never the same amount.
        const worn = 0.86 + 0.28 * Math.abs(Math.sin(x * 12.9 + z * 78.2));
        const h = height * scale * worn;
        const w = radius * 0.15;
        const rim = deep ? 0x8ffff1 : 0xffdc8e;
        stone.add(
          [x, y, z],
          a,
          [
            [-0.75, 0, w, 0.52, 0x233e46],
            [0.05, 0, w, 0.47, 0x41696c],
            [0.52 * h, tilt * 0.5 * h, w * 0.88 * taper, 0.36, 0x386068],
            [0.59 * h, tilt * 0.6 * h, w * 0.91 * taper, 0.38, metal],
            [0.72 * h, tilt * 0.75 * h, w * 0.81 * taper, 0.31, 0x193848],
            [0.82 * h, tilt * 0.85 * h, w * 0.8 * taper, 0.3, rim],
            [0.91 * h, tilt * 0.95 * h, w * 0.75 * taper, 0.28, rim],
            [h, tilt * 1.1 * h, w * cap * taper, 0.19 * Math.min(1, cap * 2), 0xc0865a],
          ],
          sides,
        );
      }
    }
  }
}

import type { Vec3 } from '../../contracts';
import { clefts, gap, inCleft, scars, type Cleft } from './plan';

/** What hangs in the trench, and what has been left on its walls. Read from the land as it was baked. */

/** One egg: its middle, half its width in metres, the rock over it, and how far along it is, 0 to 1. */
export interface Egg {
  readonly at: Vec3;
  readonly size: number;
  readonly roof: number;
  readonly ripe: number;
  readonly turn: number;
}

/** Hung from the roof of a cleft: how far in, how far aside, how far its roof is up, and the size. */
type Hung = readonly [into: number, aside: number, up: number, size: number];
const hang = (cleft: Cleft, ripe: number, all: readonly Hung[]): Egg[] =>
  all.map(([into, aside, up, size], i) => {
    const [x, y, z] = inCleft(cleft, into, 0, aside);
    return {
      at: [x, y + up - size * (3.1 + 0.9 * Math.sin(i * 2.4)), z],
      ...{ size, roof: y + up + 0.3, turn: i * 2.1 },
      ripe: ripe + 0.06 * Math.sin(i * 1.9),
    };
  });
const [first, lamps, ripe] = clefts as readonly [Cleft, Cleft, Cleft];

const early = hang(first, 0.12, [
  [2.2, -2.7, 6.2, 0.42],
  [2, -1.2, 6.3, 0.5],
  [2.4, 0.4, 6.4, 0.46],
  [2.8, 1.8, 6.1, 0.4],
  [3.8, -1.9, 6.2, 0.47],
  [4, -0.3, 6.1, 0.52],
  [4.1, 1.2, 5.7, 0.38],
  [5.3, -1, 5.7, 0.44],
]);
const late = hang(ripe, 0.86, [
  [1.7, -2.6, 7, 0.86],
  [2, 0.1, 7, 0.95],
  [2.1, 2.5, 6.9, 0.84],
  [4.1, -1.3, 5.8, 0.72],
  [4.2, 1.3, 5.8, 0.7],
]);
/** Where the limb over the last floor is, all along the row: x, its underside, and z. */
const under: readonly Vec3[] = [
  [-594.67, -948.17, 177.13],
  [-592.14, -948.35, 178.22],
  [-589.62, -948.49, 179.31],
  [-587.09, -948.35, 180.4],
  [-584.57, -947.96, 181.48],
  [-582.04, -947.31, 182.57],
  [-579.51, -947.63, 183.66],
  [-576.99, -947.89, 184.75],
  [-574.94, -947.27, 186.29],
  [-570.64, -947.44, 189.73],
  [-568.49, -947.64, 191.44],
  [-566.34, -948.34, 193.16],
  [-564.19, -948.96, 194.87],
  [-562.05, -949.05, 196.59],
  [-559.9, -949.31, 198.31],
  [-557.81, -950.23, 200.04],
  [-555.77, -951.22, 201.88],
  [-553.72, -951.42, 203.72],
];
/** The row that she looks after, and the gap in it. */
const row: readonly Egg[] = under.map(([x, roof, z], i) => ({
  at: [
    x + 0.16 * Math.sin(i * 2.7),
    gap[1] + 0.35 * Math.sin(i * 1.7),
    z + 0.16 * Math.cos(i * 3.1),
  ],
  ...{ size: 0.9 + 0.05 * Math.sin(i * 4.3), roof: roof + 0.4, turn: i * 1.3 },
  ripe: 0.93 + 0.06 * Math.sin(i * 2.2),
}));
export const eggs = { early, late, row } as const;

/** What she took for some of hers, each on a thread of its own: which it is, its middle, and the roof. */
export const taken = (
  [
    ['ball', 3, 1.4, 6.4, 2.2],
    ['float', 1.4, -1.7, 5.9, 1.9],
    ['lantern', 1.2, 0, 6.6, 2.2],
    ['torch', 1.5, 3.1, 6.4, 2.1],
    ['mirror', 3, -2.6, 5.4, 1.7],
    ['float', 4.4, -1, 5.4, 1.9],
  ] as const
).map(([kind, into, aside, up, long], i) => {
  const [x, y, z] = inCleft(lamps, into, up - long, aside);
  return { kind, at: [x, y, z] as Vec3, roof: lamps.y + up + 0.3, turn: i * 1.7 + 0.4 };
});

/** Rings in the rock, from the tip of whatever made them inwards: x, y, z, how wide, and the wall. */
export const rings: readonly (readonly [
  ...[x: number, y: number, z: number, r: number],
  ...[nx: number, ny: number, nz: number],
])[] = [
  [-585.41, -382.07, 196.48, 0.2, 0.72, 0.08, -0.69],
  [-585.33, -382.1, 196.56, 0.22, 0.72, 0.08, -0.69],
  [-585.53, -382.47, 196.32, 0.24, 0.72, 0.08, -0.69],
  [-585.4, -382.5, 196.44, 0.26, 0.72, 0.08, -0.69],
  [-585.61, -382.94, 196.18, 0.28, 0.72, 0.08, -0.69],
  [-585.46, -382.98, 196.33, 0.3, 0.72, 0.08, -0.69],
  [-585.7, -383.48, 196.02, 0.32, 0.72, 0.08, -0.69],
  [-585.53, -383.52, 196.19, 0.34, 0.72, 0.08, -0.69],
  [-585.81, -384.09, 195.84, 0.36, 0.71, -0.01, -0.71],
  [-585.63, -384.13, 196.02, 0.38, 0.69, -0.09, -0.72],
  [-586.01, -384.77, 195.65, 0.4, 0.7, -0.15, -0.7],
  [-585.84, -384.82, 195.82, 0.42, 0.67, -0.28, -0.69],
  [-586.47, -385.52, 195.56, 0.44, 0.66, -0.28, -0.69],
  [-586.34, -385.58, 195.74, 0.47, 0.68, -0.21, -0.7],
  [-587.01, -386.36, 195.33, 0.49, 0.69, -0.04, -0.73],
  [-586.88, -386.43, 195.44, 0.51, 0.63, 0.11, -0.77],
  [-587.34, -387.29, 194.64, 0.54, 0.65, 0.26, -0.72],
  [-587.22, -387.36, 194.67, 0.57, 0.65, 0.3, -0.7],
  [-587.83, -388.3, 193.76, 0.59, 0.75, 0.33, -0.57],
  [-587.8, -388.39, 193.77, 0.62, 0.88, 0.25, -0.4],
  [-587.96, -389.42, 192.22, 0.65, 0.91, 0.15, -0.4],
  [-587.95, -389.51, 192.18, 0.68, 0.89, 0.13, -0.44],
  [-588.65, -390.64, 190.92, 0.71, 0.89, 0.02, -0.46],
  [-588.66, -390.74, 190.9, 0.74, 0.79, -0.05, -0.62],
  [-589.86, -391.96, 189.98, 0.77, 0.67, 0.03, -0.74],
  [-589.83, -392.07, 190.04, 0.8, 0.66, 0.11, -0.74],
  [-591.05, -393.4, 189.17, 0.83, 0.55, 0.11, -0.83],
  [-590.81, -393.52, 189.3, 0.87, 0.51, 0.2, -0.84],
  [-591.95, -394.96, 188.5, 0.9, 0.44, 0.34, -0.83],
];

/** Where each of these is looked at, for the scanner. */
export const finds = {
  flue_first_eggs: inCleft(first, 3, 4.6, -0.4),
  flue_ring_scars: [-587.3, scars.y + 0.6, 194.3] as Vec3,
  flue_lost_lamps: inCleft(lamps, 2.4, 4, 0.3),
  flue_ripe_eggs: inCleft(ripe, 2, 4.4, 0),
  flue_row: gap,
} as const;

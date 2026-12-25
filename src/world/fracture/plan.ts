import type { Vec3 } from '../../contracts';

/**
 * Where things are in the red country. The tool that bakes the land cuts it from these numbers, and
 * the game builds on it by the same ones.
 */

/** A level place on the northern lip of the cleft. The broken rings stand here. */
export const lip = { at: [54, 46, 442] as Vec3, r: 17 } as const;
/** The low terrace inside the cleft, and the one across the water from it. */
export const terrace = { at: [-100, 4.4, 458] as Vec3, r: 11 } as const;
export const landing = { at: [-92, 11, 508] as Vec3, r: 8 } as const;
/** The room before the door, and the door itself. It is shut on the far side of a bend. */
export const antechamber = { at: [-164, 3.4, 426] as Vec3, r: 7, high: 5 } as const;
export const door = { at: [-172, 3.4, 414] as Vec3, half: 2, high: 4.4 } as const;
/** Where flat stones hang between the terrace and the landing once they are in line. */
export const crossing: readonly Vec3[] = [
  [-98, 4.6, 472],
  [-97, 5.9, 477.6],
  [-96, 7.2, 483.2],
  [-95, 8.5, 488.8],
  [-94, 9.8, 494.4],
];

/** The cleft, along the bed of the water in it. */
export type Bed = readonly (readonly [x: number, y: number, z: number, half: number])[];
export const clefts: readonly Bed[] = [
  // From the bay in the south-west, right through to the deep in the east.
  [
    [-262, -14, 584, 16],
    [-250, -17, 546, 12],
    [-244, -20, 512, 8],
    [-226, -22, 484, 10],
    [-176, -24, 474, 9],
    [-138, -26, 480, 13],
    [-98, -27, 484, 17],
    [-58, -26, 470, 9],
    [-12, -26, 486, 10],
    [40, -27, 478, 8],
    [84, -30, 500, 9],
    [128, -40, 516, 11],
    [176, -78, 512, 16],
  ],
  // West from there, to the open sea.
  [
    [-226, -22, 484, 9],
    [-282, -19, 460, 7],
    [-338, -18, 474, 9],
    [-398, -16, 462, 7],
    [-452, -15, 484, 9],
    [-512, -18, 500, 14],
  ],
  // And south, into the other bay.
  [
    [-12, -26, 486, 8],
    [2, -22, 520, 6],
    [18, -16, 552, 9],
    [26, -15, 590, 16],
  ],
];
/** Rock that came loose from everything and stayed where it was: middle, half sizes and turn. */
export const adrift: readonly (readonly [
  x: number,
  y: number,
  z: number,
  long: number,
  thick: number,
  wide: number,
  turn: number,
])[] = [
  [-250, 26, 530, 6, 1.8, 4, 0.4],
  [-232, 38, 492, 8, 2.4, 5, -0.5],
  [-196, 30, 478, 5, 1.6, 3.6, 0.2],
  [-158, 44, 480, 9, 2.6, 5.4, 0.3],
  [-122, 30, 486, 6, 1.8, 5, -0.2],
  [-74, 36, 480, 8, 2.4, 6, 0.7],
  [-40, 24, 478, 5, 1.6, 3.4, 0.2],
  [-22, 47, 490, 7, 2.2, 4.6, -0.6],
  [18, 33, 484, 5.4, 1.8, 3.6, 0.1],
  [46, 55, 482, 9, 2.8, 5, 0.5],
  [100, 30, 506, 6, 2, 4.4, 0.3],
  [128, 18, 516, 5, 1.6, 4, -0.3],
  [-304, 32, 464, 6, 2, 3.8, -0.2],
  [-372, 24, 470, 5, 1.7, 3.6, 0.5],
  [-420, 15, 474, 6, 2, 4, 0.1],
  // Over the drowned dome in the south-east, for everyone to see from the city.
  [488, 52, 512, 15, 4, 10, 0.4],
  [520, 66, 540, 9, 3, 7, -0.3],
  [464, 74, 542, 7, 2.4, 5, 0.9],
  // And over the bank in the north-east.
  [472, 58, -300, 13, 4, 8, 0.2],
  [500, 74, -280, 7, 2.6, 5, -0.7],
  // The same under water, at each end where somebody comes in from another sea: from the south-west,
  [-468, -13.5, 516, 11, 3, 7, 0.4],
  [-440, -12, 550, 10, 3, 6.5, 0.9],
  [-446, -1, 530, 8, 2.8, 5.5, -0.3],
  [-428, 13, 522, 6.4, 2.2, 4.6, 0.3],
  // off the deep between the city and here, on its two sides,
  [404, -21, 502, 12, 3.4, 8, 0.3],
  [406, -34, 532, 8, 2.8, 5.4, -0.5],
  [424, -7, 520, 9, 2.8, 6, -0.4],
  [440, 9, 506, 6.6, 2.2, 4.6, 0.7],
  [210, -20, 566, 11, 3.2, 7, 0.2],
  [218, -36, 590, 8, 2.8, 5, 0.8],
  [190, -1, 580, 8, 2.6, 5.4, -0.5],
  // and round the edge of the bank in the north-east.
  [394, -2, -268, 11, 3, 7, 0.3],
  [374, -13, -286, 9, 2.6, 6, -0.4],
  [354, -16, -268, 7, 2.2, 4.6, 0.9],
  [410, 15, -284, 6.4, 2.2, 4.4, -0.2],
  [392, -14, -350, 9, 2.8, 6, 0.5],
];
/** Water that stopped on its way down: middle, radius, and metres of it still hanging above. */
export const sheets: readonly (readonly [
  x: number,
  y: number,
  z: number,
  r: number,
  above: number,
])[] = [
  [-84, 8.6, 471, 4.6, 7],
  [-112, 12.4, 474, 3.8, 9],
  [-73, 14.2, 479, 3.4, 0],
  [-119, 7.4, 482, 3, 5],
  [-81, 18.6, 487, 4.4, 8],
  [-128, 17.2, 478, 3.6, 0],
  [-63, 10.6, 470, 2.6, 6],
  [-103, 22.4, 490, 3.2, 0],
  [-146, 11.5, 479, 3.2, 7],
  [24, 39, 474, 3.6, 0],
  [69, 41.5, 480, 3, 4],
  [-232, 18, 487, 4, 8],
  [-262, 11, 540, 4.4, 6],
];

/** The hoops on the lip: radii, the way the cut runs, and how far the two halves have parted. */
export const rings = {
  radii: [11.4, 8.4, 5.6],
  cut: 0.62,
  lean: 0.13,
  gap: 1.9,
  lift: 1.7,
} as const;
/** The niche beside them. Its front is towards +X before the turn. */
export const niche = { at: [44, 46, 431] as Vec3, turn: -0.75 } as const;

const [ax, ay, az] = antechamber.at;
/** Round the wall of the last room, looking in. `a` is from +X towards +Z. */
const inward = (a: number, r: number) => ({
  at: [ax + r * Math.cos(a), ay, az + r * Math.sin(a)] as Vec3,
  turn: Math.atan2(-Math.cos(a), -Math.sin(a)),
});
/** Slabs with pictures on them. The front of each is towards +Z before the turn. */
export const tablets = {
  runaway: { at: [63, 46, 430] as Vec3, turn: -0.35 },
  waves: { at: [-103, 4.4, 451.4] as Vec3, turn: 0.1 },
  limit: inward(2.75, 5),
  circle: inward(-1.62, 4.4),
  closing: { at: [door.at[0], 3.4 + 5.2, door.at[2] + 1.2] as Vec3, turn: 0 },
} as const;
export const staves = inward(-0.86, 4.7);
/** Four dampers in the same room. */
export const dampers = [0.42, 0.98, 1.54, 2.1].map((a) => inward(a, 4.3));
/** Two vanes at the edge of the terrace, and the stand in front of each. */
export const vanes = [
  { at: [-105.6, 4.4, 463.6] as Vec3, turn: Math.PI },
  { at: [-92.4, 4.4, 463.6] as Vec3, turn: Math.PI },
] as const;

import type { Vec2, Vec3 } from '../../contracts';

/**
 * The great hollow under the first region. The tool that bakes the land cuts it from these numbers,
 * and the game keeps its air, its own sea and everything built in it by the same ones.
 */

/** Level of the sea inside, a long way below the one outside. */
export const SEA = -236;
/** Nothing of the hollow is above this. */
export const TOP = -96;
/** The middle of it, under what hangs there. */
export const heart: Vec3 = [-130, SEA, 110];

/** The halls that it is made of, which run into each other: middle and how far the walls are. */
export const halls: readonly (readonly [x: number, z: number, r: number])[] = [
  [-130, 110, 112],
  [-158, -52, 62],
  [-122, 14, 58],
  [-236, 26, 56],
  [-318, 78, 58],
  [-160, 256, 62],
  [-8, 206, 70],
  [24, 92, 46],
  [-250, 176, 40],
];
/** The sea in the middle of it, with arms to the north and the west: middle and radius. */
export const lakes: readonly (readonly [x: number, z: number, r: number])[] = [
  [-130, 108, 78],
  [-140, 24, 26],
  [-160, -52, 30],
  [-216, 74, 34],
  [-276, 78, 24],
  [-330, 66, 26],
  [-52, 158, 28],
];
/** The round place in the middle of the water. */
export const ring = { at: [-130, SEA + 5, 110] as Vec3, r: 23, island: 34 } as const;
/** What hangs over it. */
export const anchor = { at: [-130, SEA + 66, 110] as Vec3, r: 25 } as const;

/** Where its long roots go into the rock, over it and all round. */
export const roots: readonly Vec3[] = [
  [-117, -114, 110],
  [-145, -119, 124],
  [-127, -116, 80],
  [-109, -120, 138],
  [-172, -118, 103],
  [-94, -125, 87],
  [-143, -124, 159],
  [-154, -129, 64],
  [-76, -130, 130],
  [-187, -133, 133],
  [-103, -137, 53],
  [-110, -140, 172],
  [-191, -142, 75],
  [-60, -146, 95],
  [-174, -149, 172],
  [-141, -150, 22],
  [-67, -156, 163],
  [-215, -160, 114],
  [-66, -164, 46],
  [-134, -169, 202],
  [-204, -174, 21],
  [-38, -178, 122],
  [-206, -183, 163],
];
const [rx, ry, rz] = ring.at;
/** A place on the ring, `a` round from +X towards +Z, that faces out from the middle or in. */
const onRing = (a: number, r: number, out: boolean) => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const at: Vec3 = [rx + r * c, ry, rz + r * s];
  return { at, turn: out ? Math.atan2(c, s) : Math.atan2(-c, -s) };
};
const arc = (middle: number) => ({
  /** Four stands in a row. Whoever turns them looks in at the middle. */
  stands: [-0.45, -0.15, 0.15, 0.45].map((d) => onRing(middle + d, 16.4, true)),
  latch: onRing(middle, 12.4, true),
});
/** Two instruments of the same size, one on each side of the mast. */
export const bridge = arc(-0.85);
export const release = arc(-Math.PI + 0.85);
/** Where blades of stone stand round the edge, as angles. Two places are left out for the ways in. */
export const piers = [1, 3, 4, 5, 6, 7].map((i) => (i * Math.PI) / 4 + 0.02);
export const mast = onRing(-Math.PI / 2, 19, false);
/** Slabs on the ring, and what stands on the shore in the east. The front is towards +Z, turned. */
export const choice = onRing(Math.PI / 2, 12.6, true);
export const outcomes = onRing(0.42, 19.2, false);
export const gallery = {
  meter: { at: [-26, -219.4, 104] as Vec3, turn: -1.4 },
  table: { at: [-22, -219.4, 113] as Vec3, turn: -1.6 },
  lens: { at: [-27, -220.6, 124] as Vec3, turn: -1.7 },
  vigil: { at: [-21, -220.6, 133] as Vec3, turn: -1.9 },
} as const;
/** Somewhere to stand and be taken home from, once there is nothing left to do here. */
export const cradle = onRing(Math.PI - 0.4, 18, false);

/** The dry way down from the red country: a leaning crack, with a path that turns back and forth. */
export const seam = {
  /** The middle of the crack at its top and its foot. */
  head: [-172, 3.4, 408] as Vec3,
  foot: [-160, -198, 322] as Vec3,
  /** Metres of it either side of that line, and how wide it stands open. */
  half: 44,
  open: 8,
} as const;
/** The place where the path comes out, high over the southern shore. */
export const balcony = { at: [-160, -198, 306] as Vec3, r: 13 } as const;
/** From there down to the shore. */
export const descent: readonly Vec3[] = [
  [-168, -198, 302],
  [-190, -204, 290],
  [-206, -211, 268],
  [-204, -218, 246],
  [-192, -225, 230],
  [-184, -230, 214],
];
/** The causeway over the water from the southern shore, and the one from the east. */
export const causeways: readonly (readonly Vec3[])[] = [
  [
    [-168, SEA + 3.6, 206],
    [-152, SEA + 4.4, 178],
    [-138, SEA + 5, 150],
    [-133, SEA + 5, 132],
  ],
  [
    [-40, SEA + 4.4, 98],
    [-72, SEA + 5, 104],
    [-107, SEA + 5, 109],
  ],
];

/** The two drowned ways in, floor by floor, from outside to the pools that they come up in. */
export const northGate: readonly (readonly [number, number, number, half: number, high: number])[] =
  [
    [-120, -312, -330, 6, 8],
    [-122, -306, -300, 5, 8],
    [-134, -296, -262, 6, 9],
    [-150, -290, -224, 3.8, 7],
    [-154, -282, -178, 6, 9],
    [-150, -274, -132, 7, 11],
    [-158, -262, -84, 10, 16],
    [-160, -256, -56, 12, 20],
  ];
export const westGate: readonly (readonly [number, number, number, half: number, high: number])[] =
  [
    [-566, -243, 24, 7, 11],
    [-536, -250, 34, 6, 9],
    [-498, -258, 48, 6, 9],
    [-452, -262, 44, 5, 8],
    [-404, -262, 58, 3.8, 7],
    [-362, -258, 66, 8, 13],
    [-334, -252, 66, 10, 18],
  ];

const { hypot, max, min, sqrt } = Math;
/** Metres to the nearest wall before it is broken up, below zero inside. */
export function walls(x: number, z: number): number {
  let least = Infinity;
  for (const [hx, hz, r] of halls) {
    const d = hypot(x - hx, z - hz) - r;
    const k = 40;
    const h = max(k - Math.abs(least - d), 0) / k;
    least = min(least, d) - (least === Infinity ? 0 : h * h * k * 0.25);
  }
  return least;
}
/** How far a point is from the sheet of air in the crack, across it and past its ends. */
export function crack(x: number, y: number, z: number): [across: number, past: number] {
  const { head, foot, half } = seam;
  const dy = foot[1] - head[1],
    dz = foot[2] - head[2];
  const long = sqrt(dy * dy + dz * dz);
  const t = ((y - head[1]) * dy + (z - head[2]) * dz) / (long * long);
  const off = ((z - head[2]) * dy - (y - head[1]) * dz) / long;
  const middle = head[0] + (foot[0] - head[0]) * t;
  return [off, max(Math.abs(x - middle) - half, (t < 0 ? -t : t > 1 ? t - 1 : 0) * long)];
}
/** Whether this is in the air of the hollow or in its sea, and not in the one outside. */
export function within([x, y, z]: Vec3): boolean {
  if (y > seam.head[1] + 7) return false;
  if (y < TOP + 6 && walls(x, z) < 14) return true;
  if (x < -250 || x > -90 || z < 300 || z > 416) return false;
  const [off, past] = crack(x, y, z);
  return Math.abs(off) < 14 && past < 14;
}
/** The square that holds all of it, for the sheet of water. */
export const water: { readonly min: Vec2; readonly max: Vec2 } = {
  min: [-400, -140],
  max: [100, 340],
};

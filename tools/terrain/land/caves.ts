import { halls, hallsAt, type HallsId } from '../../../src/world/deep/halls';
import { pockets } from '../../../src/world/deep/pockets';
import { westGate } from '../../../src/world/hollow/plan';
import { noise, roll } from '../noise';
import { boulder, type P2, type Piece } from '../shapes';
import { cavern, crevasse, dripstone, pillar, type Tear } from './rifts';
import { beds, bell, folds, hole, sandstone, tube, way, type Grain } from './sounding-rock';

/**
 * What lies under the slopes of the deep, one system for each part of the sea, each in its own rock
 * and with its own reason:
 *
 * - The north has torn. A long rift runs down the middle of the bed, and what it opened into were
 *   halls already. It is the way to everything that is deeper still.
 * - Under the west, water ran once, before the sea was here. It left galleries with round walls, one
 *   level under the other, and where their roofs fell in the bed has holes like wells.
 * - In the south-east the slope is sliding, and has cracked across like ice at the edge of a drop.
 * - Under the shelf there are small ones, for whoever has no suit for more.
 *
 * Every system can be left by another way than the one that somebody came in by.
 */

type Points = readonly (readonly number[])[];
const rooms = (id: HallsId) => hallsAt(id).rooms;

/** The slope in the south-east parts along two sets of joints, so its walls are flat, with corners. */
export const joints: Grain = (x, y, z) => {
  const [u, v] = [0.86 * x + 0.5 * z, 0.86 * z - 0.5 * x];
  const step = (at: number, size: number, seed: number) => {
    const i = at / size;
    const n = Math.floor(i);
    const t = i - n;
    const [a, b] = [roll(n, seed), roll(n + 1, seed)];
    return a + (b - a) * Math.min(1, Math.max(0, (t - 0.86) / 0.14));
  };
  return (
    2.1 * (step(u + 0.12 * y, 11, 41) - 0.5) +
    1.7 * (step(v - 0.1 * y, 15, 42) - 0.5) +
    1.2 * (step(y + 0.05 * x, 9, 43) - 0.5) +
    0.5 * noise(x / 23, y / 23, z / 23)
  );
};
/** Rock that water ran through: long flutes, and nothing with an edge. */
export const flutes: Grain = (x, y, z) => {
  // It stood at one level for a long time and at the next one for as long, and ate into the wall there.
  const line = (y + 2.5 * noise(x / 90, 17, z / 90)) / 13;
  const off = (line - Math.round(line)) * 13;
  return (
    1.7 * noise(x / 15, y / 34, z / 15) +
    0.45 * folds(x, y, z) -
    2.3 * Math.exp(-((off / 1.7) ** 2))
  );
};

/** Where the galleries come into the halls. The floor of a hall has no steps there. */
const thresholds: P2[] = westGate.slice(0, 2).map(([x, , z]): P2 => [x, z]);
/** Where a gallery comes into a hall it does so a step above the floor, on what has slid down there. */
const mouths = (points: Points): Points =>
  points.map(([x = 0, y = 0, z = 0, ...rest]) => {
    let least = y;
    for (const { rooms: all } of halls)
      for (const [hx, hz, r, floor] of all)
        if (Math.hypot(x - hx, z - hz) < r + 8 && Math.abs(y - floor) < 9) {
          thresholds.push([x, z]);
          least = Math.max(least, floor + 2.4);
        }
    return [x, least, z, ...rest];
  });

export function caves(height: (x: number, z: number) => number): Piece[] {
  const list: Piece[] = [];

  // ---- The north ------------------------------------------------------------------------------
  const north = { own: beds, much: 1.1 };
  const torn: readonly Tear[] = [
    [-330, -398, 6, 9, -150],
    [-300, -403, 15, 15, -300],
    [-262, -406, 15, 13, -300],
    [-216, -402, 8, 9, -210],
    [-168, -396, 13, 13, -290],
    [-124, -388, 21, 20, -300],
    [-64, -386, 23, 24, -300],
    [-20, -388, 18, 20, -300],
    [26, -394, 33, 30, -300],
    [62, -426, 28, 28, -300],
    [92, -462, 30, 32, -300],
    [112, -500, 17, 18, -300],
    [122, -552, 13, 14, -300],
    [118, -604, 18, 18, -300],
    [112, -648, 8, 8, -170],
  ];
  list.push(crevasse(torn, height, { ...north, much: 0.8, seed: 301, lip: 9 }));
  list.push(cavern(rooms('rift'), { ...north, seed: 311 }));
  // Between the two in the west and the rest it goes on under a low roof.
  const natural = (points: Points, much = 0.7) =>
    list.push(way(mouths(points), { grain: beds, much }));
  natural([
    [-262, -317, -404, 13, 22],
    [-216, -308, -396, 10, 15],
    [-164, -317, -390, 14, 24],
  ]);
  for (const [x, z, r] of [
    [-92, -418, 8],
    [-16, -404, 8],
    [44, -436, 7],
    [142, -520, 8],
    [94, -594, 7],
  ] as const)
    list.push(pillar([x, z], r, [-318, -215], north));
  // What used to be the roof lies under the rift, where it came down.
  for (const [x, z, r] of [
    [-286, -404, 13],
    [-152, -398, 14],
    [-34, -372, 12],
    [2, -380, 15],
    [122, -548, 13],
  ] as const)
    list.push(...heap([x, z], -319, r));

  // Along the top of the slope: a crevasse by itself, and the ways out of it.
  list.push(
    crevasse(
      [
        [-172, -298, 4, 5, -58],
        [-140, -296, 8, 9, -84],
        [-100, -299, 10, 12, -85],
        [-64, -302, 15, 15, -84],
        [-20, -297, 9, 11, -84],
        [24, -298, 8, 9, -82],
        [66, -292, 5, 5, -58],
      ],
      height,
      { ...north, much: 0.7, seed: 321, lip: 6 },
    ),
  );
  natural([
    [-122, -84, -300, 6, 10],
    [-132, -102, -318, 6, 9],
    [-116, -128, -336, 6, 10],
    [-98, -160, -340, 8, 13],
    [-98, -173, -352, 9, 15],
    [-94, -180, -376, 10, 16],
  ]);
  natural([
    [-98, -172, -330, 6, 11],
    [-98, -173, -352, 9, 15],
  ]);
  natural([
    [20, -83, -300, 6, 9],
    [36, -98, -318, 6, 9],
    [30, -110, -340, 7, 11],
    [26, -124, -360, 9, 15],
  ]);
  natural([
    [36, -98, -318, 5, 8],
    [70, -112, -330, 7, 11],
    [104, -140, -348, 8, 13],
    [110, -190, -372, 8, 13],
    [92, -240, -398, 9, 15],
    [80, -270, -416, 10, 16],
  ]);

  // And from under the shelf, further west, a chimney down to where the rift is lowest.
  list.push(
    tube(
      [
        [-200, -76, -302, 5],
        [-208, -104, -308, 4.4],
        [-204, -138, -318, 5.2],
        [-212, -176, -336, 4.6],
        [-222, -216, -356, 5.6],
        [-226, -262, -380, 5.2],
        [-220, -300, -396, 7],
      ],
      { grain: beds, much: 0.7, k: 3 },
    ),
  );

  // Out of the drowned mountain, down into the halls and out on to its slopes.
  natural([
    [-48, -140, -506, 7, 11],
    [-34, -160, -484, 7, 11],
    [-8, -200, -468, 7, 12],
    [16, -240, -462, 9, 14],
    [40, -262, -464, 11, 18],
  ]);
  natural([
    [-48, -140, -506, 6, 9],
    [-60, -126, -480, 6, 9],
    [-56, -122, -448, 8, 13],
  ]);
  natural([
    [-164, -104, -594, 6, 10],
    [-196, -98, -604, 6, 10],
    [-226, -88, -612, 9, 14],
  ]);

  // A hall by itself in the north-west, half way down.
  list.push(cavern(rooms('side'), { ...north, much: 0.8, seed: 331 }));
  natural([
    [-322, -245, -518, 7, 11],
    [-312, -266, -484, 6, 10],
    [-302, -296, -446, 7, 11],
    [-292, -315, -424, 10, 16],
  ]);
  list.push(
    tube(
      [
        [-334, -222, -544, 7],
        [-352, -186, -556, 5.5],
        [-346, -140, -574, 6],
        [-330, -96, -580, 9],
        [-326, -76, -582, 12],
      ],
      { grain: beds, much: 0.7, k: 3 },
    ),
  );

  // The long way round to the west.
  natural([
    [-318, -315, -400, 9, 15],
    [-376, -304, -404, 7, 11],
    [-436, -284, -422, 6, 10],
    [-496, -258, -418, 7, 11],
    [-540, -244, -406, 10, 15],
  ]);

  // ---- The west -------------------------------------------------------------------------------
  const west = { own: flutes, much: 1 };
  const gallery = (points: Points) => list.push(way(mouths(points), { grain: flutes, much: 0.9 }));
  /** Where a roof fell in: a well, with what fell in a heap under it. */
  const well = (x: number, z: number, r: number, floor: number, top = r * 1.7) => {
    const bed = height(x, z);
    list.push(
      hole([x, z], { from: floor + 14, to: bed + 5, low: r, high: top, k: 7, much: 0.4 }),
      ...heap([x, z], floor, r),
    );
  };
  const western = [
    'west_first',
    'west_wells',
    'west_high',
    'west_low',
    'west_south',
    'west_last',
  ] as const;
  for (const [i, id] of western.entries())
    list.push(cavern(rooms(id), { ...west, seed: 341 + 5 * i, wander: 1.5, bench: 6, thresholds }));
  gallery([
    [-560, -245, -386, 9, 14],
    [-592, -246, -352, 6, 10],
    [-606, -240, -324, 9, 14],
  ]);
  gallery([
    [-602, -236, -262, 8, 13],
    [-578, -222, -236, 6, 9],
    [-584, -200, -208, 6, 10],
    [-600, -180, -180, 8, 13],
  ]);
  gallery([
    [-600, -178, -134, 8, 13],
    [-576, -190, -104, 6, 10],
    [-566, -206, -72, 7, 11],
    [-556, -228, -36, 6, 10],
    [-568, -242, -8, 9, 14],
  ]);
  gallery([
    [-596, -243, 48, 9, 14],
    [-622, -238, 84, 6, 10],
    [-650, -220, 114, 7, 11],
    [-660, -216, 128, 9, 14],
  ]);
  gallery([
    [-650, -214, 184, 8, 13],
    [-650, -196, 214, 6, 10],
    [-624, -164, 240, 6, 9],
    [-612, -152, 252, 9, 14],
  ]);
  gallery([
    [-590, -151, 268, 8, 12],
    [-556, -128, 276, 5, 8],
    [-524, -98, 268, 5, 8],
    [-500, -72, 266, 6, 10],
    [-484, -56, 272, 8, 13],
  ]);
  // The upper level goes round the wells, and is found from any of them.
  gallery([
    [-628, -152, -148, 6, 10],
    [-664, -140, -120, 5, 8],
    [-676, -122, -70, 5, 9],
    [-660, -112, -24, 6, 10],
    [-634, -102, 6, 8, 12],
  ]);
  gallery([
    [-676, -122, -70, 5, 8],
    [-702, -104, -52, 5, 8],
    [-716, -80, -34, 7, 11],
  ]);
  well(-610, -150, 15, -178, 24);
  well(-634, -306, 9, -238);
  well(-594, 40, 9, -243);
  well(-678, 142, 12, -216);
  // One of the galleries has lost its roof all along.
  list.push(
    crevasse(
      [
        [-586, -118, 4, 5, -120],
        [-574, -98, 7, 7, -176],
        [-570, -66, 8, 7, -190],
        [-562, -34, 6, 6, -180],
        [-566, -12, 4, 5, -120],
      ],
      height,
      { ...west, much: 0.8, seed: 381, lip: 7 },
    ),
  );
  // From the stair of caves in the cliffs down to it.
  gallery([
    [-530, -81, -38, 8, 12],
    [-544, -112, -48, 5, 8],
    [-552, -160, -56, 6.5, 10],
    [-564, -200, -66, 6, 10],
  ]);

  // ---- The south-east -------------------------------------------------------------------------
  const east = { own: joints, much: 1.7 };
  const crack = (points: readonly Tear[], seed: number) =>
    list.push(crevasse(points, height, { ...east, seed, lip: 4 }));
  crack(
    [
      [226, 498, 4, 4, -106],
      [248, 512, 9, 9, -150],
      [268, 530, 14, 15, -215],
      [292, 556, 9, 9, -165],
      [310, 588, 8, 9, -165],
      [318, 622, 4, 4, -112],
    ],
    391,
  );
  crack(
    [
      [306, 514, 4, 4, -106],
      [326, 548, 6, 6, -140],
      [340, 590, 6, 6, -150],
      [340, 634, 4, 4, -110],
    ],
    396,
  );
  crack(
    [
      [254, 584, 4, 4, -108],
      [274, 622, 8, 8, -160],
      [292, 664, 9, 10, -220],
      [300, 706, 7, 9, -220],
      [300, 742, 4, 4, -112],
    ],
    401,
  );
  crack(
    [
      [292, 556, 4, 5, -150],
      [314, 554, 4, 4, -138],
      [330, 556, 4, 5, -140],
    ],
    406,
  );
  crack(
    [
      [312, 596, 4, 5, -160],
      [296, 614, 4, 5, -160],
      [276, 624, 4, 5, -156],
    ],
    411,
  );
  list.push(
    cavern(rooms('crack_foot'), { ...east, seed: 416, wander: 1.4, bench: 5, thresholds }),
    cavern(rooms('crack_hall'), { ...east, seed: 421, wander: 1.4, bench: 5, thresholds }),
    cavern(rooms('crack_low'), { ...east, seed: 426, wander: 1.4, bench: 6, thresholds }),
  );
  const split = (points: Points) => list.push(way(mouths(points), { grain: joints, much: 0.9 }));
  split([
    [276, -242, 536, 8, 13],
    [290, -224, 562, 6, 10],
    [302, -196, 584, 7, 11],
  ]);
  split([
    [282, -190, 636, 7, 11],
    [280, -214, 656, 6, 10],
    [288, -241, 674, 9, 14],
  ]);
  split([
    [340, -148, 592, 5, 8],
    [366, -120, 606, 5, 8],
    [382, -88, 620, 6, 9],
    [392, -62, 632, 8, 12],
  ]);

  // ---- Under the shelf ------------------------------------------------------------------------
  const soft = { own: sandstone, much: 1 };
  const burrow = (points: Points) =>
    list.push(way(mouths(points), { grain: sandstone, much: 0.8, k: 3 }));
  const gap = (points: readonly Tear[], seed: number) =>
    list.push(crevasse(points, height, { ...soft, seed, lip: 5 }));
  const eye = (x: number, z: number, r: number, floor: number) =>
    list.push(
      hole([x, z], {
        from: floor,
        to: height(x, z) + 4,
        low: r,
        high: r * 1.8,
        k: 5,
        much: 0.3,
      }),
    );
  // By the old works in the north-west, down to the crevasse along the slope.
  list.push(
    cavern(rooms('shelf_first'), { ...soft, seed: 431 }),
    cavern(rooms('shelf_near'), { ...soft, seed: 436 }),
  );
  eye(-332, -247, 5, -41);
  burrow([
    [-338, -44, -242, 7, 9.5],
    [-340, -51, -258, 5.5, 8.5],
    [-332, -62, -274, 5, 8],
    [-326, -67, -286, 6, 10],
  ]);
  burrow([
    [-322, -67, -302, 6, 10],
    [-318, -70, -318, 5, 8],
    [-314, -76, -334, 6, 10],
  ]);
  burrow([
    [-314, -67, -292, 5, 8],
    [-276, -74, -300, 4, 6.5],
    [-236, -80, -306, 4.5, 7],
    [-200, -80, -302, 4, 6.5],
    [-162, -78, -298, 5, 8],
  ]);
  // In the east.
  gap(
    [
      [448, -160, 3, 3, -24],
      [470, -146, 5, 5, -40],
      [496, -132, 5, 6, -44],
      [520, -126, 4, 5, -46],
    ],
    441,
  );
  list.push(
    cavern(rooms('shelf_mouth'), { ...soft, seed: 446 }),
    cavern(rooms('shelf_east'), { ...soft, seed: 451 }),
  );
  eye(592, -78, 5, -58);
  burrow([
    [512, -46, -128, 5, 8],
    [532, -49, -122, 6, 9],
  ]);
  burrow([
    [554, -51, -108, 6, 9],
    [570, -60, -96, 6, 9],
  ]);
  burrow([
    [598, -62, -76, 6, 9],
    [630, -66, -58, 4, 6.5],
    [660, -64, -66, 4, 6.5],
    [682, -56, -80, 5, 8],
  ]);
  eye(684, -82, 5, -57);
  burrow([
    [542, -50, -104, 5, 8],
    [530, -45, -76, 4, 6],
    [536, -38, -44, 4, 6],
    [522, -32, -14, 5, 7],
  ]);
  eye(520, -10, 4.5, -32);
  // In the north-east, on to the halls under the rift.
  gap(
    [
      [398, -646, 3, 3, -48],
      [380, -616, 6, 6, -66],
      [356, -590, 6, 7, -72],
      [334, -566, 5, 7, -72],
      [316, -540, 3, 3, -48],
    ],
    456,
  );
  list.push(cavern(rooms('shelf_north'), { ...soft, seed: 461 }));
  natural([
    [316, -73, -570, 6, 9],
    [286, -88, -584, 5, 8],
    [252, -112, -592, 5, 8],
    [222, -150, -588, 6, 10],
    [200, -200, -590, 6.5, 11],
    [180, -254, -584, 6.5, 11],
    [160, -298, -574, 7, 11],
    [142, -315, -568, 9, 14],
  ]);
  natural([
    [252, -112, -592, 5, 8],
    [238, -104, -616, 5, 8],
    [214, -106, -636, 8, 13],
  ]);
  // In the north-west, on to the first hall of the west.
  gap(
    [
      [-712, -648, 3, 3, -48],
      [-682, -628, 6, 6, -68],
      [-650, -604, 6, 7, -76],
      [-626, -578, 6, 7, -78],
      [-604, -552, 3, 4, -52],
    ],
    466,
  );
  list.push(cavern(rooms('shelf_west'), { ...soft, seed: 471 }));
  gallery([
    [-612, -78, -552, 6, 9],
    [-596, -96, -522, 5, 8],
    [-576, -128, -492, 5, 8],
    [-580, -172, -466, 5, 8],
    [-562, -214, -444, 5, 8],
    [-552, -243, -422, 8, 13],
  ]);
  gallery([
    [-596, -96, -522, 5, 8],
    [-572, -96, -506, 5, 8],
    [-548, -88, -484, 6, 10],
    [-540, -82, -462, 8, 13],
  ]);
  // In the south-west, a long way under the sand to the last hall of the west.
  gap(
    [
      [-668, 590, 3, 3, -50],
      [-646, 614, 5, 6, -72],
      [-622, 640, 6, 7, -76],
      [-604, 668, 5, 5, -70],
      [-598, 690, 3, 3, -48],
    ],
    476,
  );
  list.push(cavern(rooms('shelf_south'), { ...soft, seed: 481 }));
  burrow([
    [-598, -77, 606, 6, 9],
    [-584, -82, 574, 4.5, 7],
    [-598, -84, 536, 4.5, 7],
    [-580, -80, 496, 5, 8],
    [-560, -76, 456, 4.5, 7],
    [-574, -78, 420, 5, 8],
    [-590, -86, 388, 5, 8],
  ]);
  burrow([
    [-560, -76, 456, 4.5, 7],
    [-532, -64, 440, 4, 7],
    [-512, -50, 428, 5, 8],
  ]);
  eye(-508, 424, 5, -50);
  gallery([
    [-590, -86, 388, 5, 8],
    [-604, -106, 352, 5, 8],
    [-616, -132, 318, 5, 8],
    [-608, -150, 286, 7, 11],
  ]);

  // ---- Under the land -------------------------------------------------------------------------
  // A river that ran under the first hills when all of this stood higher. It went in where the bay is
  // now and came out in the wall of the cleft, and the sea still goes that way.
  list.push(cavern(rooms('river'), { ...west, much: 0.8, seed: 501, wander: 0.8, thresholds }));
  list.push(
    hole([-74, -116], {
      from: -44,
      to: height(-74, -116) + 4,
      low: 7,
      high: 12,
      k: 6,
      much: 0.3,
    }),
  );
  gallery([
    [-74, -46, -116, 9, 13],
    [-72, -46, -84, 6.5, 10],
    [-58, -46, -46, 6, 10],
    [-38, -46, -6, 6.5, 10],
    [-22, -46, 26, 8, 12],
  ]);
  gallery([
    [-18, -46, 62, 8, 12],
    [-4, -45, 96, 6, 10],
    [-16, -45, 132, 6, 10],
    [-14, -46, 176, 8, 12],
  ]);
  gallery([
    [-8, -46, 218, 8, 12],
    [10, -45, 254, 6, 10],
    [6, -45, 292, 6, 10],
    [0, -46, 326, 8, 12],
  ]);
  gallery([
    [2, -46, 364, 8, 12],
    [14, -43, 400, 6, 10],
    [20, -37, 432, 6.5, 10.5],
    [16, -31, 456, 7, 11],
    [14, -28, 482, 8, 13],
  ]);

  // Water came through the roofs of the west along cracks, so what it left stands in rows.
  for (const [id, turn] of rows) list.push(...drops(id, turn));

  // Gas has nowhere to go from these.
  for (const { at, r, top } of pockets) list.push(...bell(at, r, top, () => top + 2));
  return list;
}

/** What fell in under a hole: the largest pieces have rolled the furthest. */
function heap([x, z]: P2, floor: number, r: number): Piece[] {
  const count = Math.round(5 + r * 0.5);
  return Array.from({ length: count }, (_, i) => {
    const far = (i + 0.4) / count;
    const a = i * 2.39996 + x;
    const size = (0.9 + 0.2 * r * far) * (0.75 + 0.5 * roll(i, x, z));
    const off = 1.5 * r * Math.sqrt(far);
    return boulder(
      [x + off * Math.cos(a), floor + 1 + 0.15 * size, z + off * Math.sin(a)],
      size,
      Math.round(400 * Math.abs(x) + i),
    );
  });
}

/** Which way the crack runs that each of the western halls has in its roof. */
const rows: readonly (readonly [HallsId, number])[] = [
  ['west_first', 0.5],
  ['west_wells', 2.2],
  ['west_high', 1.1],
  ['west_low', 2.7],
  ['west_south', 0.2],
  ['west_last', 1.9],
];
/** A row of them through each room of these halls: columns, and pairs that never met. */
function drops(id: HallsId, turn: number): Piece[] {
  const out: Piece[] = [];
  for (const [x, z, r, floor, roof] of rooms(id)) {
    const many = Math.floor(r / 4.5);
    for (let i = 0; i < many; i++) {
      const luck = roll(i, x, z);
      // They keep to the two ends of the crack: the middle of the hall stays free to swim in.
      const along = ((i + 0.3 * luck) / (many - 1)) * 2 - 1;
      if (Math.abs(along) < 0.34) continue;
      const aside = 5 * (roll(i, z, x) - 0.5);
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const at: P2 = [x + 0.86 * r * along * c - aside * s, z + 0.86 * r * along * s + aside * c];
      const kept = [...pockets.map((p) => [p.at[0], p.at[2], p.r + 7] as const), ...standing];
      if (kept.some(([a, b, far]) => Math.hypot(at[0] - a, at[1] - b) < far)) continue;
      out.push(dripstone(at, 2 + 2.6 * luck, [floor, roof], roll(i, x, 7) > 0.55));
    }
  }
  return out;
}
/** What was there first: two pylons, the way down to the west gate, and what fell in under the wells. */
const standing: readonly (readonly [x: number, z: number, r: number])[] = [
  [-610, -150, 20],
  [-574, 20, 13],
  [-552, 29, 24],
  [-634, -306, 14],
  [-594, 40, 14],
  [-678, 142, 17],
];

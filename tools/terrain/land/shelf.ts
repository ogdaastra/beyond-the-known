import { noise, rough, smooth } from '../noise';
import type { Line } from '../ground';
import {
  blob,
  bore,
  causeway,
  cutting,
  mesa,
  passage,
  road,
  shaft,
  type P2,
  type Piece,
} from '../shapes';
import { fallen, finShape, stack } from './parts';

/**
 * The sea north of the first region. A wide quiet shelf, eighteen to thirty metres down, that ends
 * in a drop. The old works lie in a bowl near the edge of it, behind a broken ring of tall rocks.
 * Past the edge the sea floor goes down in four great steps.
 *
 * Reasons to go: a ring of rock with a still pool in it, far out in the west; a low bank of sand to
 * the east; and a round hole in the shelf that turns out to lead into the wall of the deep.
 */

/** Level of the floor round the old works. Everything that stands there was set by these. */
const works = {
  x: [-50, -40, -30, -18, -6, 6, 18, 30, 42, 52],
  rows: [
    [-148, -14, -13, -9, -6, -4.4, -4, -4, -4.4, -5, -6],
    [-160, -13.5, -12.5, -11.5, -9.5, -7.5, -6, -5.6, -5.4, -5.6, -7],
    [-172, -13, -12.3, -12.2, -11.6, -11, -10, -8.7, -8, -7.8, -8.4],
    [-184, -12.5, -12, -12, -12.2, -13.4, -13, -13, -13, -12, -10],
    [-196, -13, -13.4, -15, -15, -15.4, -16.6, -18.4, -17.6, -15, -12],
    [-206, -17, -18.5, -20.5, -19.8, -20.6, -20.6, -19.6, -19.2, -18.2, -15],
    [-216, -20.5, -23, -24, -24, -23.8, -23, -22.6, -22.3, -20.8, -17],
    [-226, -20.5, -24, -26, -26, -24.9, -24.6, -23.6, -22.9, -20.5, -17],
    [-235, -17, -22, -24, -21, -20, -20, -18.4, -17.6, -16, -14],
  ],
} as const;

export const lines: readonly Line[] = [
  ...works.rows.map(([z, ...levels]): Line => works.x.map((x, i) => [x, z, levels[i] ?? -20])),
  // The open floor to the west of them.
  [
    [-448, -140, -19],
    [-384, -140, -17],
    [-300, -146, -14.5],
    [-210, -140, -15.5],
    [-120, -146, -15],
    [-80, -150, -14.6],
  ],
  [
    [-448, -200, -27],
    [-384, -196, -24],
    [-310, -200, -20],
    [-190, -196, -18],
    [-120, -204, -19],
    [-78, -196, -16],
  ],
  [
    [-448, -262, -36],
    [-384, -258, -33],
    [-280, -262, -30],
    [-180, -262, -29],
    [-100, -258, -25],
    [-60, -258, -26],
    [10, -266, -24],
    [70, -262, -22],
    [128, -262, -27],
    [192, -262, -30],
  ],
  // East: a long bank of sand that the sea only just covers, and in one place does not.
  [
    [62, -146, -7],
    [80, -164, -3],
    [96, -176, 1.5],
    [108, -186, 1.3],
    [118, -200, -2.6],
    [122, -220, -10],
  ],
  [
    [74, -186, -6],
    [88, -204, -8],
    [92, -226, -15],
  ],
  [
    [128, -150, -11],
    [150, -176, -13],
    [160, -220, -20],
  ],
];

/** The old works stand on these, so the sand between them comes up exactly to their feet. */
const footings: readonly (readonly [x: number, z: number, level: number, r: number])[] = [
  [0, -176, -12, 5],
  [18, -184, -13, 4],
  [-16, -192, -15, 3],
  [0, -206, -20, 3],
  [0, -224, -26, 5],
  [14, -218, -24, 3],
  [-19, -224.5, -26, 5],
  [-32, -194, -13, 3],
  [24, -214, -20.64, 3],
  [0, -236, -18.5, 2.4],
];
export function settle(x: number, z: number, y: number): number {
  for (const [px, pz, level, r] of footings)
    y += (level - y) * (1 - smooth(Math.hypot(x - px, z - pz), r, 2.2 * r));
  return y;
}

/** How far the ground of the shelf reaches before it falls away. */
const brink = (x: number) => -257 - 5 * noise(x / 60, 21, 0);
/** Under everything out here, the floor of the deep. */
export function floor(x: number, z: number, y: number): number {
  const gone = smooth(brink(x) - z, 0, 9);
  if (gone <= 0) return y;
  const bottom = -318 + 4 * rough(x / 40, 22, z / 40);
  return y + (bottom - y) * gone;
}

/** The front of each great step, from west to east. */
const front = (points: readonly P2[]): P2[] => [[-560, -200], ...points, [160, -200]];
const steps: readonly (readonly [level: number, edge: P2[]])[] = [
  [
    -81,
    front([
      [-540, -300],
      [-350, -290],
      [-306, -304],
      [-262, -292],
      [-226, -302],
      [-176, -290],
      [-140, -303],
      [-104, -294],
      [-60, -302],
      [-20, -290],
      [24, -304],
      [66, -292],
      [112, -300],
      [160, -294],
    ]),
  ],
  [
    -160,
    front([
      [-540, -326],
      [-340, -318],
      [-290, -330],
      [-240, -316],
      [-190, -328],
      [-150, -318],
      [-100, -330],
      [-52, -320],
      [0, -331],
      [52, -318],
      [100, -328],
      [160, -320],
    ]),
  ],
  [
    -244,
    front([
      [-540, -352],
      [-330, -346],
      [-280, -356],
      [-220, -344],
      [-170, -355],
      [-112, -346],
      [-60, -356],
      [-6, -345],
      [44, -355],
      [96, -346],
      [160, -354],
    ]),
  ],
];

/** Tall rocks round the works: [x, z, half length, half width, level, turn]. */
const rocks: readonly (readonly [number, number, number, number, number, number])[] = [
  [-49, -174, 9, 3.4, 12, 0.35],
  [-74, -212, 12, 4.2, 17, 0.3],
  [-82, -166, 9, 3.6, 5, 0.42],
  [-64, -146, 8, 3, -6, 0.3],
  [49, -206, 12, 4.2, 20, 0.36],
  [64, -190, 9, 3.4, -2, 0.42],
  [74, -218, 11, 4, 8, 0.3],
  [40, -163, 6, 2.6, 1.5, 0.5],
  [-10, -184, 4, 1.8, -3, 0.2],
  [10.4, -173, 4.2, 1.9, 4, 0.1],
  [12, -207, 4, 2.2, -9, 0.7],
  [-42, -148, 6, 2.4, 3, 0.4],
];

export function pieces(open: (x: number, z: number) => number): Piece[] {
  const list: Piece[] = [];
  const deepest = (x: number, z: number) => floor(x, z, open(x, z));

  // ---- The steps down, each one undercut where the rock is soft. ----
  list.push(
    mesa(
      front([
        [-540, -266],
        [-340, -258],
        [-286, -272],
        [-226, -262],
        [-172, -274],
        [-124, -262],
        [-70, -270],
        [-20, -262],
        [40, -272],
        [92, -262],
        [160, -268],
      ]),
      {
        top: (x, z) => open(x, Math.max(z, -262)) - 0.8,
        foot: -100,
        soft: [
          [-44, 5, 5],
          [-66, 4, 6],
        ],
        wander: 1.1,
      },
    ),
    ...steps.map(([level, edge], i) =>
      mesa(edge, {
        top: (x, z) => level + 2.4 * noise(x / 31, 23 + i, z / 31),
        foot: level - 96,
        soft: [
          [level - 16, 4, 5],
          [level - 46, 7, 6],
        ],
        wander: 1.2,
        steep: 0.09,
        paint: 'rock',
      }),
    ),
  );
  // Mountains that stand in the deep. Some of them nearly reach the light.
  for (const [x, z, r, top] of [
    [-66, -318, 20, -9],
    [-10, -340, 19, 11],
    [-112, -342, 20, -26],
    [-250, -338, 21, -40],
    [66, -334, 18, -58],
    [-330, -340, 18, -96],
  ] as const)
    list.push(stack([x, z], r, { top, foot: -324, steep: 0.03, soft: [[top - 12, 3, 3]] }));

  // ---- Two islands with a deep gate between them: the way down from the works. ----
  list.push(
    mesa(
      [
        [-21, -240],
        [0, -243],
        [26, -241],
        [50, -237],
        [72, -246],
        [78, -260],
        [56, -274],
        [20, -270],
        [-14, -272],
        [-23, -256],
      ],
      {
        top: (x, z) => 13 + 3 * noise(x / 16, 24, z / 16),
        foot: -92,
        soft: [
          [0.8, 2.2, 2.6],
          [-34, 4, 4],
        ],
        wander: 0.5,
        steep: 0.05,
        paint: 'rock',
      },
    ),
    mesa(
      [
        [-42, -238],
        [-60, -233],
        [-84, -242],
        [-94, -258],
        [-72, -274],
        [-46, -272],
        [-41, -254],
      ],
      {
        top: (x, z) => 7 + 2.4 * noise(x / 13, 25, z / 13),
        foot: -92,
        soft: [[0.8, 2.2, 2.6]],
        wander: 0.6,
        steep: 0.05,
        paint: 'rock',
      },
    ),
    cutting(
      [
        [-30, -51.5, -214, 6.4],
        [-30, -52, -224, 8],
        [-31, -48, -237, 6.4],
        [-32, -52, -256, 6.6],
        [-34, -70, -276, 10],
      ],
      { lean: 0.1, wild: 0.5, top: 40 },
    ),
    // A cave through the smaller island, just wide enough to swim.
    passage(
      [
        [-88, -9, -240, 3, 5],
        [-70, -6, -250, 2.2, 4],
        [-58, -2.6, -256, 3.4, 5.4],
        [-42, -9, -262, 2.4, 4],
      ],
      { wild: 0.7 },
    ),
    blob([-62, 1.4, -252], [6, 3.4, 5], { floor: 0.7, wild: 0.6, paint: 'sand' }),
    passage(
      [
        [-60, 0.9, -248, 1.4, 2.5],
        [-53, 3.2, -243, 1.2, 2.4],
        [-49, 6, -250, 1.3, 2.6],
        [-54, 7.6, -257, 1.8, 3.4],
      ],
      { wild: 0.3 },
    ),
    // The larger one has a broken corner that climbs out of the water.
    ...road(
      [
        [56, -1.4, -233, 2.4],
        [46, 1.2, -240, 1.9],
        [32, 5.4, -244, 1.7],
        [18, 9.8, -246, 1.8],
        [8, 13, -253, 2.4],
      ],
      { lean: 0.08, fill: 0.2 },
    ),
    // And so does the last rock before the open sea.
    ...road(
      [
        [12, -1.4, -334, 2.4],
        [5, 1.8, -325, 1.8],
        [-8, 6, -321, 1.6],
        [-21, 10, -329, 1.8],
        [-16, 11.4, -337, 2.2],
      ],
      { lean: 0.06, fill: 0.16 },
    ),
    bore(
      [
        [-63, 2, -251, 1.4],
        [-66, 7, -250, 1.1],
        [-67, 16, -250, 1.6],
      ],
      { wild: 0.3 },
    ),
  );
  for (const [x, z, long, half, top, turn] of rocks)
    list.push(
      mesa(finShape([x, z, long, half, top, turn]), {
        top: (a, b) => top + 1.4 * noise(a / 8, x, b / 8),
        foot: -30,
        soft: [
          [-1, 2, 1],
          [-12, 3, 1.4],
        ],
        wander: 0.35,
        steep: 0.06,
        k: 1.4,
        paint: 'rock',
      }),
    );

  // ---- A ring of rock in the open sea, with still water inside it. ----
  list.push(
    mesa(
      [
        [-278, -196],
        [-272, -214],
        [-252, -220],
        [-232, -212],
        [-224, -192],
        [-232, -172],
        [-252, -164],
        [-270, -174],
      ],
      {
        top: (x, z) => 10 + 6 * smooth(z, -178, -208) + 1.6 * noise(x / 14, 26, z / 14),
        foot: -26,
        soft: [
          [1, 2.4, 3.2],
          [-10, 3, 2.4],
        ],
        wander: 0.8,
        paint: 'rock',
      },
    ),
    shaft([-250, -192], { floor: -5, top: 40, low: 12, high: 15, wild: 1.1 }),
    // The way in for a boat, and a beach on the far side of the pool.
    cutting(
      [
        [-250, -4.6, -184, 5],
        [-246, -5, -170, 3.6],
        [-244, -8, -154, 5],
      ],
      { lean: 0.06, belly: 1.4, wild: 0.8 },
    ),
    blob([-254, 0.2, -203], [10, 1.7, 5], { add: true, wild: 0.2, k: 2.4, paint: 'sand' }),
    blob([-262, 3, -209], [7, 3.6, 4.6], { floor: 1.5, wild: 0.5, paint: 'sand' }),
    // Up out of the cave to the top.
    passage(
      [
        [-266, 1.8, -207, 1.4, 2.6],
        [-271, 5, -201, 1.3, 2.6],
        [-268, 9.6, -193, 1.6, 3.4],
      ],
      { wild: 0.3 },
    ),
  );

  // ---- The round hole, and where it goes. ----
  list.push(
    shaft([-152, -208], { floor: -63, top: 0, low: 11, high: 15, wild: 1.6 }),
    blob([-166, -40, -206], [10, 5, 9], { floor: -43, wild: 1 }),
    bore(
      [
        [-150, -58, -210, 4.6],
        [-138, -64, -228, 3.8],
        [-122, -72, -246, 5],
      ],
      { wild: 1.2 },
    ),
    blob([-112, -72, -254], [17, 9, 13], { floor: -79, wild: 1.6 }),
    passage(
      [
        [-112, -79, -258, 7, 9],
        [-108, -80, -276, 8, 11],
        [-104, -81, -288, 9, 12],
      ],
      { wild: 1.4 },
    ),
    // A chimney from the first step to the second.
    bore(
      [
        [-206, -80, -284, 4.4],
        [-208, -104, -290, 3.6],
        [-204, -136, -294, 4.2],
        [-206, -156, -312, 5.6],
      ],
      { wild: 1.4 },
    ),
    passage(
      [
        [20, -160, -322, 9, 13],
        [16, -160, -306, 7, 9],
        [2, -158, -300, 9, 10],
      ],
      { wild: 1.6 },
    ),
  );

  // ---- Low reefs, to weave through. ----
  for (const [x, z, long, half, top, turn] of [
    [-112, -166, 10, 3.4, -8, 0.9],
    [-122, -180, 9, 3, -9.5, 0.7],
    [-134, -166, 8, 3.4, -8.6, 1.1],
    [-104, -186, 9, 3, -10, 0.6],
    [-186, -158, 12, 3.6, -8, 1.3],
    [-196, -172, 8, 3, -9, 1.1],
    [-318, -160, 13, 4, -6, 0.5],
    [-332, -176, 9, 3.4, -11, 0.4],
  ] as const)
    list.push(
      mesa(finShape([x, z, long, half, top, turn]), {
        top: (a, b) => top + 1.6 * noise(a / 7, z, b / 7),
        foot: -26,
        soft: [[-13.5, 2.4, 1.8]],
        wander: 0.7,
        steep: 0.1,
        paint: 'rock',
      }),
    );
  list.push(
    causeway(
      [
        [-114, -10, -170, 2.2],
        [-120, -9.4, -174, 1.6],
        [-124, -10.6, -178, 2.2],
      ],
      { lean: -0.2, foot: -13.4, wild: 0.6, k: 1.6 },
    ),
  );
  list.push(
    ...fallen(
      deepest,
      [
        [-90, -160],
        [-60, -200],
        [-80, -228],
      ],
      12,
      [0.9, 3],
      41,
      9,
    ),
    ...fallen(
      deepest,
      [
        [56, -170],
        [66, -204],
        [60, -232],
      ],
      12,
      [0.9, 3.2],
      42,
      7,
    ),
    ...fallen(
      deepest,
      [
        [-286, -200],
        [-258, -226],
        [-222, -204],
        [-226, -168],
      ],
      16,
      [1, 3.6],
      43,
      6,
    ),
    ...fallen(
      deepest,
      [
        [-170, -190],
        [-134, -200],
        [-140, -226],
      ],
      9,
      [0.8, 2.4],
      44,
      6,
    ),
  );
  return list;
}

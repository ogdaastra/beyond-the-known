import {
  adrift as hanging,
  antechamber,
  clefts,
  door,
  landing,
  lip,
  terrace,
} from '../../../src/world/fracture/plan';
import { mix, noise, roll, rough } from '../noise';
import {
  blob,
  bore,
  boulder,
  causeway,
  cutting,
  face,
  mesa,
  passage,
  road,
  shaft,
  type Box,
  type P2,
  type P3,
  type Piece,
  type Step,
} from '../shapes';
import { fallen, stack, tor } from './parts';
import { slopes, verges } from './slopes';

/**
 * The red country. Sheets of rust-coloured rock that slid past each other, all tipped the same way,
 * with a deep cleft through the middle of them that the sea runs into. Some of what broke off never
 * came down.
 *
 * Ways in: two gaps in the first region's southern hills, any of the beaches, or the water of the
 * cleft from either end. Ways across the cleft: a bridge of rock in the west, a block jammed in it
 * in the east, and one more that has to be put right first.
 */

const { cos, max, min, PI, sin } = Math;

const round = ([x, , z]: P3, r: number, n = 10): P2[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i * 2 * PI) / n,
      far = r * (0.86 + 0.28 * roll(i, Math.round(x)));
    return [x + far * cos(a), z + far * sin(a)];
  });
/** A level place: whatever stands over it goes, and it is filled up from below. */
const level = (at: P3, r: number, foot: number): Piece[] => [
  mesa(round(at, r + 1), {
    top: at[1],
    foot,
    soft: [[at[1] - 6, 2.6, 2.6]],
    wander: 0.35,
    steep: 0.06,
    paint: 'rock',
  }),
  cutting(
    [
      [at[0] - r * 0.4, at[1], at[2], r * 0.72],
      [at[0] + r * 0.4, at[1], at[2], r * 0.72],
    ],
    { lean: 0.12, wild: 0.5, top: 100 },
  ),
];

/** A slope of broken rock from one level to another. */
function crumbled([foot, head]: readonly [P3, P3], i: number): Piece[] {
  const [dx, dz] = [head[0] - foot[0], head[2] - foot[2]];
  const long = Math.hypot(dx, dz) || 1;
  // It runs on a step past both ends, and is as wide as it likes.
  const [ux, uz] = [(1.6 * dx) / long, (1.6 * dz) / long];
  const half = 1.7 + 1.5 * roll(i, 71);
  const line: readonly Step[] = [
    [foot[0] - ux, foot[1], foot[2] - uz, half + 0.5],
    [foot[0], foot[1], foot[2], half + 0.3],
    [head[0], head[1], head[2], half],
    [head[0] + ux, head[1], head[2] + uz, half],
  ];
  return [
    causeway(
      line.map(([x, y, z, wide]): Step => [x, y, z, wide + 0.4]),
      { lean: 0.22, wild: 0.9, foot: min(foot[1], head[1]) - 4.5 },
    ),
    cutting(line, { lean: 0.5, wild: 0.9, top: 90 }),
  ];
}

/** A flat piece of rock with nothing under it. */
function slab([x0, y0, z0, long, thick, wide, turn]: (typeof hanging)[number]): Piece {
  const c = cos(turn),
    s = sin(turn);
  const reach = max(long, wide) + 3;
  return {
    add: true,
    k: 0.4,
    paint: 'rock',
    box: [x0 - reach, y0 - thick - 5, z0 - reach, x0 + reach, y0 + thick + 3, z0 + reach],
    d(x, y, z) {
      const u = (x - x0) * c + (z - z0) * s,
        w = (z - z0) * c - (x - x0) * s,
        v = y - y0;
      // Level on top, and torn off below.
      const under = thick * (1.5 + 0.9 * noise(x / 4, 141, z / 4)) * (1 - 0.6 * (u / long) ** 2);
      const flat = max(Math.abs(u) - long, Math.abs(w) - wide);
      const edge = flat + 0.9 * rough(x / 5, y / 4, z / 5) + 0.5 * face(x, y, z);
      return max(edge * 0.8, v - thick + 0.2 * noise(x / 3, 142, z / 3), -v - under);
    },
  };
}
/** Where rock is allowed to hang. */
export const adrift: readonly Box[] = hanging.map(([x, y, z, long, thick, wide]) => {
  const reach = max(long, wide) + 3;
  return [x - reach, y - thick * 3.4 - 4, z - reach, x + reach, y + thick + 4, z + reach];
});

export function pieces(height: (x: number, z: number) => number): Piece[] {
  const list: Piece[] = [];

  // ---- Edges that have crumbled. Every road and bridge comes after them. ----
  list.push(...slopes.flatMap(crumbled));

  // ---- The gaps in the southern hills. ----
  const east: readonly Step[] = [
    [96, 25.2, 368, 3.2],
    [99, 27, 384, 3],
    [92, 31, 402, 3],
    [98, 37, 418, 2.8],
    [84, 43, 432, 3.2],
    [lip.at[0] + 14, lip.at[1], lip.at[2], 3],
  ];
  const west: readonly Step[] = [
    [-296, 15.6, 352, 4],
    [-306, 19, 372, 3],
    [-298, 25, 392, 2.6],
    [-306, 32, 408, 2.6],
    [-288, 39, 424, 3],
    [-246, 43, 432, 3],
  ];
  // Along the northern lip from one to the other, over the edges of the sheets.
  const along: readonly Step[] = [
    [lip.at[0] - 14, lip.at[1], lip.at[2], 3],
    [16, 48, 438, 2.6],
    [-20, 45, 446, 2.8],
    [-62, 47, 438, 2.6],
    [-112, 46, 434, 2.6],
    [-164, 45, 436, 2.8],
    [-206, 44, 430, 2.6],
    [-246, 43, 432, 3],
  ];
  for (const way of [east, west, along])
    list.push(...road(way, { lean: 0.42, fill: 0.6, wild: 0.9, top: 110 }));
  list.push(...level(lip.at, lip.r, -10));

  // ---- The cleft. ----
  for (const bed of clefts)
    list.push(cutting(bed, { lean: 0.1, wild: 1.5, k: 1.2, top: 110, belly: 1.8, paint: 'rock' }));
  // Pockets in its walls, at the level that the soft beds are.
  for (const [x, y, z, r] of [
    [-262, 6, 500, 6],
    [-196, 14, 488, 5],
    [-20, 9, 472, 6],
    [30, 21, 491, 5],
    [96, 7, 488, 6],
    [-318, 10, 484, 5],
    [-420, 7, 452, 6],
    [14, 6, 536, 5],
  ] as const)
    list.push(blob([x, y, z], [r * 1.3, r * 0.6, r], { floor: y - r * 0.35, wild: 0.9 }));

  // Down the northern wall to the low terrace.
  list.push(
    ...road(
      [
        [-246, 43, 432, 2.6],
        [-226, 35, 444, 2],
        [-204, 26, 454, 1.8],
        [-176, 17, 455, 1.8],
        [-148, 9.4, 459, 1.9],
        [-124, 5, 462, 2.2],
        [terrace.at[0] - 4, terrace.at[1], terrace.at[2] + 2, 3],
      ],
      { lean: 0.03, fill: 0.14, wild: 0.6, top: 100 },
    ),
    ...level(terrace.at, terrace.r, -30),
    // On the other side, and up from there to the southern sheets.
    ...level(landing.at, landing.r, -30),
    ...road(
      [
        [landing.at[0], landing.at[1], landing.at[2] + 4, 3],
        [-104, 14.6, 524, 2.2],
        [-124, 19, 534, 2.2],
        [-130, 24, 552, 2.6],
        [-112, 25, 574, 3],
      ],
      { lean: 0.2, fill: 0.4, wild: 0.8, top: 100 },
    ),
    // The water comes up to a step on each side.
    ...road(
      [
        [terrace.at[0] + 8, terrace.at[1], terrace.at[2] + 4, 2.2],
        [-84, 2.4, 464, 1.7],
        [-74, 0.4, 462, 1.6],
        [-64, -1.6, 464, 2],
      ],
      { lean: 0.05, fill: 0.2, wild: 0.4, top: 60 },
    ),
  );

  // ---- The room before the door, and the way to it. ----
  list.push(
    passage(
      [
        [-106, 4.4, 450, 2.4, 4],
        [-124, 4, 442, 1.9, 3.6],
        [-142, 3.6, 434, 1.8, 3.4],
        [-152, 3.4, 424, 2.2, 3.8],
        [antechamber.at[0], antechamber.at[1], antechamber.at[2], 3, 4.6],
      ],
      { wild: 0.4 },
    ),
    blob(
      [antechamber.at[0], antechamber.at[1] + 1.4, antechamber.at[2]],
      [antechamber.r, antechamber.high, antechamber.r - 1],
      { floor: antechamber.at[1], wild: 0.5, paint: 'rock' },
    ),
    passage(
      [
        [antechamber.at[0] - 4, 3.4, antechamber.at[2] - 3, 2.6, 4.6],
        [door.at[0], 3.4, door.at[2], door.half + 0.4, door.high + 0.4],
        [door.at[0], 3.4, 406, 2.4, 5],
      ],
      { wild: 0.15 },
    ),
  );

  // ---- Over it: a bridge of rock left standing, and a block that never reached the bottom. ----
  const arch: readonly Step[] = [
    [-318, 41, 446, 3.4],
    [-324, 41, 462, 2.6],
    [-331, 40, 478, 2.6],
    [-338, 39, 496, 3.4],
  ];
  list.push(
    ...road(
      [
        [-288, 39, 424, 2.6],
        [-306, 40.5, 434, 2.6],
        [-318, 41, 446, 2.8],
      ],
      { lean: 0.4, fill: 0.6, top: 100 },
    ),
    {
      ...causeway(arch, { lean: -0.22, wild: 1.4, k: 3, foot: 29 }),
      paint: 'rock',
    },
    cutting(
      arch.map(([x, y, z, half]): Step => [x, y, z, half - 0.3]),
      {
        lean: 0.2,
        wild: 0.5,
        top: 100,
      },
    ),
    ...road(
      [
        [-338, 39, 496, 2.8],
        [-368, 32, 512, 2.6],
        [-404, 25, 526, 2.6],
        [-432, 17, 556, 2.6],
        [-428, 8, 590, 2.8],
        [-412, 2, 612, 4],
      ],
      { lean: 0.5, fill: 0.7, wild: 0.8, top: 90 },
    ),
    boulder([44, 34, 479], 13, 77, 0.8),
    boulder([54, 27, 484], 8, 78, 0.8),
    ...road(
      [
        [lip.at[0] - 6, lip.at[1], lip.at[2] + 10, 2.6],
        [44, 44, 464, 2],
        [44, 42.6, 480, 2.4],
        [48, 42, 496, 2.2],
        [70, 38, 516, 2.6],
        [100, 31, 548, 2.6],
        [122, 21, 580, 2.6],
        [128, 10, 612, 2.8],
        [118, 2, 634, 4],
      ],
      { lean: 0.5, fill: 0.16, wild: 0.8, top: 90 },
    ),
  );

  // ---- The middle arm: a pit with the sea in the bottom of it, and a way through under it. ----
  list.push(
    ...road(
      [
        [-112, 25, 574, 2.8],
        [-126, 24, 600, 2.6],
        [-134, 20, 626, 2.4],
        [-122, 15, 656, 2.4],
        [-96, 9, 676, 2.6],
        [-74, 2, 690, 4],
      ],
      { lean: 0.5, fill: 0.7, wild: 0.8, top: 90 },
    ),
    shaft([-94, 632], { floor: -7, top: 60, low: 13, high: 17, wild: 1.6 }),
    passage(
      [
        [-88, -7, 630, 5, 8],
        [-66, -8, 624, 3.6, 7],
        [-46, -10, 618, 5, 10],
        [-24, -13, 612, 7, 12],
      ],
      { wild: 1.1 },
    ),
    blob([-102, 0.4, 640], [7, 1.8, 5], { add: true, wild: 0.2, k: 2, paint: 'sand' }),
    passage(
      [
        [-106, 0.9, 642, 1.7, 3],
        [-116, 4, 636, 1.5, 2.8],
        [-118, 8.6, 624, 1.5, 2.8],
        [-110, 13, 614, 1.6, 3],
        [-98, 16.4, 612, 2.2, 3.4],
      ],
      { wild: 0.4 },
    ),
  );

  // ---- Arms and islands: caves at the waterline, holes blown up through the roof. ----
  list.push(
    passage(
      [
        [166, -4, 604, 5, 9],
        [146, -2.4, 600, 3.6, 7],
        [128, -1, 594, 4, 7],
        [108, -2, 602, 3.4, 6],
        [84, -5, 610, 6, 10],
      ],
      { wild: 1 },
    ),
    passage(
      [
        [-514, -13, 562, 7, 12],
        [-498, -8, 558, 5, 9],
        [-484, -5, 555, 5, 9],
        [-470, -3, 552, 5, 9],
        [-450, -1.4, 544, 3.2, 6],
        [-434, 1, 536, 3.4, 5],
        [-420, 3.4, 542, 2.4, 4],
      ],
      { wild: 0.9 },
    ),
    bore(
      [
        [-434, 4, 536, 2],
        [-436, 14, 533, 1.4],
        [-434, 34, 532, 2],
      ],
      { wild: 0.5 },
    ),
    // South-east: water inside the largest island, and an arch into it.
    shaft([470, 470], { floor: -8, top: 60, low: 15, high: 19, wild: 1.6 }),
    passage(
      [
        [470, -8, 462, 6, 11],
        [464, -9, 440, 4.4, 10],
        [456, -12, 412, 6, 13],
        [452, -16, 392, 9, 14],
      ],
      { wild: 1.2 },
    ),
    blob([480, 0.4, 480], [9, 1.8, 6], { add: true, wild: 0.2, k: 2, paint: 'sand' }),
    ...road(
      [
        [482, 1, 482, 2.2],
        [494, 5, 476, 1.6],
        [496, 9, 462, 1.6],
        [486, 14, 450, 1.8],
        [470, 19, 446, 2.4],
      ],
      { lean: 0.1, fill: 0.25, wild: 0.6, top: 60 },
    ),
    passage(
      [
        [564, -13, 534, 7, 12],
        [565, -8, 550, 5, 9],
        [566, -4, 566, 5, 8],
        [568, -1, 584, 3.4, 6],
        [560, 1.4, 598, 5, 5],
        [574, 2.6, 610, 1.8, 3],
        [588, 7, 604, 1.8, 3],
      ],
      { wild: 0.8 },
    ),
    // North-east: a cave that goes through, and a chimney with light in it.
    passage(
      [
        [414, -13, -352, 7, 12],
        [420, -8, -338, 5, 9],
        [430, -5, -322, 5, 9],
        [440, -2, -300, 3.6, 7],
        [452, 0.8, -284, 6, 6],
        [470, -1, -266, 3.4, 6],
        [492, -5, -246, 5, 9],
        [502, -8, -234, 5, 9],
        [512, -12, -220, 7, 12],
      ],
      { wild: 1 },
    ),
    bore(
      [
        [453, 5, -285, 2.4],
        [456, 16, -288, 1.8],
        [454, 40, -290, 2.6],
      ],
      { wild: 0.5 },
    ),
    ...road(
      [
        [424, 1, -236, 4],
        [434, 5, -246, 2],
        [446, 10, -252, 1.8],
        [460, 15, -258, 2],
        [474, 18, -270, 2.6],
      ],
      { lean: 0.4, fill: 0.6, wild: 0.7, top: 60 },
    ),
    shaft([528, -322], { floor: -6, top: 60, low: 9, high: 12, wild: 1.3 }),
    passage(
      [
        [528, -6, -322, 4, 7],
        [540, -7, -340, 3.4, 7],
        [548, -10, -366, 6, 11],
      ],
      { wild: 0.9 },
    ),
  );

  // ---- Rocks too small to have a beach: one broken way up each, round the side. ----
  for (const [x, z, r, from, turn] of [
    [-486, 690, 20, 0.4, 2.2],
    [-440, 644, 32, -0.5, -1.9],
    [22, 698, 22, 2.6, 2.1],
    [106, 678, 23, 1.2, -2.1],
    [654, 518, 24, 2.9, 2.2],
    [650, 628, 21, -2.2, -2],
    [660, -336, 26, 2.4, 2],
    [520, -212, 20, 1.7, -2.2],
    [322, -262, 24, 0.2, 2.1],
    [296, -338, 14, 0.9, -2.6],
    [398, -200, 18, 2.2, 2.2],
  ] as const) {
    const top = height(x, z);
    list.push(
      ...road(
        Array.from({ length: 9 }, (_, i): Step => {
          const t = i / 8,
            a = from + turn * t,
            far = (r + 7) * (1 - t) + 0.22 * r * t;
          return [x + far * cos(a), mix(-1.6, top, t), z + far * sin(a), mix(2.8, 1.7, t)];
        }),
        { lean: 0.35, fill: 0.5, wild: 0.8, top: 70 },
      ),
    );
  }

  // More of them, that begin beside a road.
  list.push(...verges.flatMap(crumbled));

  // ---- What the sea has left standing. ----
  for (const [x, z, r, top] of [
    [-338, 640, 5, 19],
    [-232, 604, 6, 26],
    [-196, 640, 4, 14],
    [58, 640, 5, 22],
    [-10, 664, 4, 12],
    [168, 646, 5, 17],
    [404, 566, 5, 24],
    [540, 540, 6, 30],
    [612, 476, 4, 15],
    [414, -362, 5, 22],
    [560, -290, 6, 27],
    [506, -440, 4, 16],
    [350, -298, 4, 13],
    [-548, 640, 5, 18],
  ] as const)
    list.push(stack([x, z], r, { top, foot: -44, steep: 0.08 }));
  for (const [x, z, size, high] of [
    [-180, 510, 6, 6],
    [-56, 540, 5, 5],
    [6, 446, 5, 5],
    [-352, 540, 6, 6],
    [140, 556, 5, 5],
    [548, 470, 5, 5],
    [-150, 600, 5, 4],
  ] as const)
    list.push(...tor([x, z], { r: size, base: height(x, z), high }));

  const chips = (
    line: readonly P2[],
    count: number,
    size: readonly [number, number],
    seed: number,
  ) => list.push(...fallen(height, line, count, size, seed, 7));
  chips(
    [
      [-420, 440],
      [-330, 420],
      [-240, 446],
      [-150, 424],
      [-40, 456],
      [30, 424],
      [110, 460],
    ],
    34,
    [0.7, 3.4],
    61,
  );
  chips(
    [
      [-470, 600],
      [-400, 560],
      [-300, 560],
      [-180, 560],
      [-170, 660],
      [-60, 720],
      [-20, 600],
      [60, 570],
      [150, 660],
    ],
    44,
    [0.9, 4],
    62,
  );
  chips(
    [
      [420, 420],
      [470, 520],
      [560, 460],
      [600, 420],
      [580, 600],
      [450, 660],
      [510, 690],
    ],
    30,
    [0.9, 3.8],
    63,
  );
  chips(
    [
      [390, -310],
      [440, -230],
      [520, -290],
      [560, -400],
      [470, -400],
      [610, -260],
    ],
    26,
    [0.9, 3.6],
    64,
  );
  // Last of all, so that nothing cuts them.
  for (const piece of hanging) list.push(slab(piece));
  // The jammed blocks in the cleft shed smaller ones to its bed.
  for (let i = 0; i < 26; i++) {
    const bed = clefts[i % 3] ?? [];
    const n = Math.floor(roll(i, 65) * (bed.length - 1));
    const [a, b] = [bed[n], bed[n + 1]];
    if (!a || !b) continue;
    const t = roll(i, 66);
    const size = 1.2 + 2.8 * roll(i, 67) ** 2;
    list.push(
      boulder(
        [
          a[0] + (b[0] - a[0]) * t + (roll(i, 68) - 0.5) * min(a[3], b[3]),
          a[1] + (b[1] - a[1]) * t + size * 0.3,
          a[2] + (b[2] - a[2]) * t + (roll(i, 69) - 0.5) * min(a[3], b[3]),
        ],
        size,
        640 + i,
      ),
    );
  }
  return list;
}

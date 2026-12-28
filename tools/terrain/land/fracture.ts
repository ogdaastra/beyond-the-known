import {
  adrift as hanging,
  antechamber,
  clefts,
  door,
  landing,
  lip,
  terrace,
} from '../../../src/world/fracture/plan';
import { noise, roll, rough, smooth } from '../noise';
import {
  blob,
  bore,
  boulder,
  causeway,
  chamber,
  cutting,
  face,
  mesa,
  passage,
  shaft,
  type Box,
  type P2,
  type P3,
  type Piece,
  type Step,
} from '../shapes';
import { climber } from './climbs';
import { fallen, stack, tor } from './parts';
import { reopened, slopes, verges } from './slopes';
import { sandstone, way } from './sounding-rock';
import { hangs, parted } from './parted';
import { inYard } from './yard';

/**
 * The red country. Sheets of rust-coloured rock that slid past each other, all tipped the same way,
 * with a deep cleft through the middle of them that the sea runs into. Some of what broke off never
 * came down, and all that stood past the far wall of the cleft has sunk (`sunk.ts`).
 *
 * Ways in: two gaps in the first region's southern hills, or the water of the cleft from either end.
 * Ways across the cleft: a cut block in the east (`parted.ts`), and one more that has to be put right
 * first. A bridge of rock in the west leads only to what is left of the other side there.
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

/**
 * What lies on the bed of the cleft: rubble at the foot of its walls, more on one side than on the
 * other, banks of gravel, and pools where the water turns. Where it falls to the deep it goes down in
 * ledges, none as high as the last.
 */
function strewnBed(x: number, z: number, level: number, out: number): number {
  const heap = max(0, noise(x / 21, 151, z / 21) + 0.22) * 9;
  const rubble = heap * smooth(out, 0.25, 1.05) * (1 + 0.35 * rough(x / 5, 152, z / 5));
  const banks = 2.6 * noise(x / 26, 153, z / 26) + 0.9 * noise(x / 9, 154, z / 9);
  // Below this the bed drops, about 4 metres in every 5.
  const fall = smooth(-level, 40, 46) * (1 - smooth(-level, 71, 77));
  const ledge = (-level + 5 * noise(x / 17, 155, z / 17)) / 7.5;
  const step = ledge - Math.floor(ledge);
  return rubble + banks + fall * 7.5 * (step - smooth(step, 0.55, 0.9));
}

/** A slope of broken rock from one level to another. */
function crumbled([foot, head, i]: (typeof slopes)[number]): Piece[] {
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
export const adrift: readonly Box[] = [
  ...hanging.map(([x, y, z, long, thick, wide]): Box => {
    const reach = max(long, wide) + 3;
    return [x - reach, y - thick * 3.4 - 4, z - reach, x + reach, y + thick + 4, z + reach];
  }),
  ...hangs,
];

export function pieces(height: (x: number, z: number) => number): Piece[] {
  const list: Piece[] = [];
  const climb = climber(height, list);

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
    list.push(...climb(way, { lean: 0.6, wild: 0.9, top: 110, loose: 1.4 }));
  // The bowl beside the western gap has one side that slid down, and so has the edge of the sheet
  // over it.
  list.push(
    ...climb(
      [
        [-278, 41, 430, 1.8],
        [-271, 44.6, 437, 1.6],
        [-262, 50.4, 446, 2.2],
      ],
      { lean: 0.5, top: 70 },
    ),
    ...climb(
      [
        [-241, 28, 402, 1.8],
        [-245, 31.5, 409, 1.6],
        [-250, 36, 414, 1.6],
        [-256, 40, 419, 2],
      ],
      { lean: 0.6, top: 60 },
    ),
  );

  // The cliff behind the hoops, from the lip down to the trough in the north.
  list.push(
    mesa(
      [
        [45, 422],
        [58, 418.5],
        [72, 420],
        [84, 423],
        [85, 428],
        [76, 430.5],
        [60, 428.8],
        [47, 429],
      ],
      {
        top: (x, z) => 58.5 - 0.11 * (x - 58) + 0.2 * (z - 424),
        foot: 38,
        soft: [
          [47.6, 1.6, 1],
          [54, 1.4, 0.8],
        ],
        wander: 0.2,
        steep: 0.07,
        paint: 'rock',
      },
    ),
  );

  // ---- The cleft. ----
  for (const bed of clefts)
    list.push(
      cutting(bed, {
        lean: 0.1,
        wild: 1.5,
        k: 1.2,
        top: 110,
        belly: 1.8,
        bed: strewnBed,
        paint: 'rock',
      }),
    );
  // Pockets in its walls, at the level that the soft beds are.
  for (const [x, y, z, r] of [
    [-196, 14, 488, 5],
    [-20, 9, 472, 6],
    [30, 21, 491, 5],
    [96, 7, 488, 6],
    [-318, 10, 484, 5],
    [-420, 7, 452, 6],
  ] as const)
    list.push(blob([x, y, z], [r * 1.3, r * 0.6, r], { floor: y - r * 0.35, wild: 0.9 }));

  // Down the northern wall to the low terrace.
  list.push(
    ...climb(
      [
        [-246, 43, 432, 2.6],
        [-226, 35, 444, 2],
        [-204, 26, 454, 1.8],
        [-176, 17, 455, 1.8],
        [-148, 9.4, 459, 1.9],
        [-124, 5, 462, 2.2],
        [terrace.at[0] - 4, terrace.at[1], terrace.at[2] + 2, 3],
      ],
      { lean: 0.05, run: 0.14, wild: 0.7, top: 100, loose: 0.6 },
    ),
    ...level(terrace.at, terrace.r, -30),
    // On the other side, and up from there to the southern sheets.
    ...level(landing.at, landing.r, -30),
    ...climb(
      [
        [landing.at[0], landing.at[1], landing.at[2] + 4, 3],
        [-104, 14.6, 520, 2.2],
        [-122, 19, 526, 2.2],
        [-140, 23, 522, 2.6],
        // Along the top, and down where the end of the wall has crumbled into the sea.
        [-158, 16, 527, 2],
        [-174, 8, 527, 2],
        [-190, 1.4, 524, 2.2],
        [-198, -2.6, 532, 3],
      ],
      { lean: 0.3, wild: 0.8, top: 100 },
    ),
    // The water comes up to a step on each side.
    ...climb(
      [
        [terrace.at[0] + 8, terrace.at[1], terrace.at[2] + 4, 2.2],
        [-84, 2.4, 464, 1.7],
        [-74, 0.4, 462, 1.6],
        [-64, -1.6, 464, 2],
      ],
      { lean: 0.1, run: 0.2, wild: 0.5, top: 60, loose: 0.1 },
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
    // Its frame, and the picture over it, stand free in front of the rock.
    chamber(
      [door.at[0] - 3.7, door.at[1], door.at[2] - 0.5],
      [door.at[0] + 3.7, door.at[1] + 7, door.at[2] + 4],
      { spare: 0.2 },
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
    ...climb(
      [
        [-288, 39, 424, 2.6],
        [-306, 40.5, 434, 2.6],
        [-318, 41, 446, 2.8],
      ],
      { lean: 0.6, top: 100, loose: 1.3 },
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
    // The far end of it stands by itself now, with the sea all round.
    stack([-341, 501], 12, { top: 38.6, foot: -30, steep: 0.05, soft: [[1, 3, 3]] }),
  );

  // ---- What sank. One way in under the rock for each part of it, and light at the end of it. ----
  list.push(
    // Through the first of the four steps, from the sand behind it to the sand before it.
    passage(
      [
        [-150, -12, 560, 4.5, 6],
        [-146, -13.5, 574, 4, 5],
        [-150, -15, 588, 4, 5.5],
        [-148, -15.6, 602, 5.5, 7],
      ],
      { wild: 0.7 },
    ),
    // The middle of the dome has fallen in, and the hole goes through to the deep beside it.
    shaft([492, 518], { floor: -45, top: -6, low: 15, high: 17, wild: 0.9, k: 4 }),
    way(
      [
        [492, -45, 518, 8, 11],
        [466, -46.5, 520, 5, 8],
        [438, -51, 512, 4.6, 7.5],
        [410, -57, 508, 5, 8],
        [380, -62, 506, 8, 11],
        [356, -72, 506, 10, 14],
      ],
      { grain: sandstone, much: 0.8, k: 3 },
    ),
    // Under the bank from one valley to the next, with a hole in the roof half way.
    passage(
      [
        [482, -19, -314, 5, 6.5],
        [486, -18.6, -296, 4.4, 6],
        [474, -17.4, -278, 4.8, 6.5],
        [452, -14.4, -264, 5, 6],
      ],
      { wild: 0.6 },
    ),
    bore(
      [
        [485, -15, -292, 2.6],
        [487, -4, -293, 3],
      ],
      { wild: 0.4 },
    ),
  );

  // More of them, that begin beside a road.
  list.push(...verges.flatMap(crumbled), ...reopened.flatMap(crumbled));

  // ---- What the sea has left standing. ----
  for (const [x, z, r, top] of [
    [-318, 548, 6, 15],
    [-300, 560, 4, 7],
    [76, 574, 5, 18],
    [62, 588, 3.6, 8],
  ] as const)
    list.push(stack([x, z], r, { top, foot: -44, steep: 0.08 }));
  list.push(...tor([-180, 510], { r: 6, base: height(-180, 510), high: 6 }));

  const chips = (
    line: readonly P2[],
    count: number,
    size: readonly [number, number],
    seed: number,
  ) =>
    list.push(
      // None of them lies about on the open ground round the hoops.
      ...fallen(height, line, count, size, seed, 7).filter(
        ({ box: [x0, , z0, x1, , z1] }) => !inYard((x0 + x1) / 2, (z0 + z1) / 2),
      ),
    );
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
  // Under the steps they lie in heaps, below the bays that have broken back.
  for (const [line, count, seed] of [
    [
      [
        [-86, 660],
        [-48, 640],
        [-10, 652],
      ],
      11,
      62,
    ],
    [
      [
        [-350, 556],
        [-318, 548],
        [-290, 556],
      ],
      8,
      63,
    ],
    [
      [
        [-130, 586],
        [-104, 588],
      ],
      6,
      64,
    ],
    [
      [
        [108, 600],
        [136, 604],
      ],
      6,
      60,
    ],
  ] as const)
    chips(line, count, [0.8, 3.4], seed);
  // A pocket behind a ledge, that somebody could drop into and not climb out of.
  for (const at of [
    [51, 28.6, 514],
    [55.4, 28.6, 517],
  ] as const)
    list.push(blob(at, [3.2, 2.6, 2.6], { add: true, wild: 0.2, paint: 'rock' }));
  // Last of all, so that nothing cuts them.
  for (const piece of hanging) list.push(slab(piece));
  list.push(...parted());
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

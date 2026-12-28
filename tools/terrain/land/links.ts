import { links, type Link, type Stone } from '../../../src/world/ledges/plan';
import { mix, noise, roll } from '../noise';
import { boulder, type P2, type Piece } from '../shapes';
import { flutes, joints } from './caves';
import { rockAt } from './ledges';
import { fallen } from './parts';
import { cavern, remember } from './rifts';
import { beds, folds, hole, sandstone, way, type Grain } from './sounding-rock';

/** The caves in the slope to the deep, each in the rock of its place, and what has come off over them. */

const grains: Readonly<Record<Stone, readonly [grain: Grain, much: number]>> = {
  sand: [sandstone, 1.1],
  beds: [beds, 0.8],
  flutes: [flutes, 0.75],
  joints: [joints, 0.4],
};

/** Where pieces of a ledge or of a cliff lie under the place that they came from. */
const heaps: readonly (readonly [
  line: readonly P2[],
  count: number,
  sizes: readonly [number, number],
  spread: number,
])[] = [
  // Under the ledges in the north: at the noses of the spurs, and at the head of a valley.
  [
    [
      [-222, -281],
      [-210, -284],
      [-201, -279],
    ],
    9,
    [1, 3.4],
    3,
  ],
  [
    [
      [-255, -262],
      [-257, -276],
    ],
    6,
    [0.9, 2.6],
    3,
  ],
  [
    [
      [178, -264],
      [189, -266],
    ],
    7,
    [1, 3],
    3,
  ],
  [
    [
      [-346, -322],
      [-343, -332],
    ],
    6,
    [1, 2.8],
    3,
  ],
  // Along the old shore, wherever the cliff came down over the bench.
  [
    [
      [-486, -78],
      [-492, -70],
    ],
    11,
    [1.1, 3.8],
    4,
  ],
  [
    [
      [-498, -112],
      [-494, -104],
    ],
    6,
    [0.8, 2.2],
    2.5,
  ],
  [
    [
      [-497, -40],
      [-502, -31],
    ],
    6,
    [0.8, 2.4],
    2.5,
  ],
  [
    [
      [-526, 207],
      [-514, 211],
    ],
    7,
    [0.9, 2.8],
    3,
  ],
  // In the valleys there, below their heads.
  [
    [
      [-514, -184],
      [-524, -190],
    ],
    7,
    [1, 3],
    4,
  ],
  [
    [
      [-552, 129],
      [-562, 133],
    ],
    6,
    [1, 2.8],
    4,
  ],
  // At the outer feet of the blocks that slid.
  [
    [
      [366, 486],
      [374, 500],
    ],
    8,
    [1.2, 3.6],
    4,
  ],
  [
    [
      [398, 568],
      [397, 592],
    ],
    9,
    [1.2, 3.8],
    4,
  ],
  [
    [
      [236, 446],
      [256, 448],
    ],
    7,
    [1.2, 3.4],
    4,
  ],
  // And before the beds that stand out of the plains.
  [
    [
      [-680, 484],
      [-671, 476],
    ],
    8,
    [1, 3.2],
    3,
  ],
  [
    [
      [-558, 527],
      [-546, 525],
    ],
    6,
    [0.8, 2.4],
    3,
  ],
  [
    [
      [713, -82],
      [719, -87],
    ],
    8,
    [1, 3.2],
    3,
  ],
  [
    [
      [592, -588],
      [600, -600],
    ],
    6,
    [0.8, 2.4],
    3,
  ],
];

/** Pieces of the roof that lie to one side of each mouth. */
function rubble(points: Link['points'], seed: number): Piece[] {
  const list: Piece[] = [];
  for (const end of [0, 1] as const) {
    const [x = 0, floor = 0, z = 0, half = 0] = points.at(end ? -1 : 0) ?? [];
    const [bx, , bz] = points.at(end ? -2 : 1) ?? [x, floor, z];
    const long = Math.hypot(x - bx, z - bz) || 1;
    const [dx, dz] = [(x - bx) / long, (z - bz) / long];
    const side = roll(seed, end) > 0.5 ? 1 : -1;
    const count = Math.floor(5 * roll(seed, end, 1));
    for (let i = 0; i < count; i++) {
      const size = half * (0.14 + 0.24 * roll(seed + i, end, 2) ** 1.6);
      const off = side * half * (0.62 + 0.5 * roll(seed + i, end, 3)),
        out = 7 * roll(seed + i, end, 4) - 4;
      const at = [x + dx * out - dz * off, floor + 0.3 * size, z + dz * out + dx * off] as const;
      list.push(boulder(at, size, 10 * seed + 5 * end + i));
    }
  }
  return list;
}

/** Rock that water ran over, and not through: the same long flutes, without the lines in them. */
const washed: Grain = (x, y, z) => 1.3 * noise(x / 15, y / 34, z / 15) + 0.35 * folds(x, y, z);

/** Where an older cave came out from under a thin crust, all that crust has fallen in. */
const opened: Link['points'] = [
  [-499, -65, -42, 5, 12],
  [-512, -73.5, -40, 7.5, 15],
  [-526, -79.5, -38, 9.5, 17],
];

const rock = remember(rockAt);
/** The open ground beside them is of the same rock as they are. */
export function grained(x: number, y: number, z: number, usual: () => number): number {
  const [of, share] = rock(x, z);
  if (share <= 0) return usual();
  if (of === 'blocks') return mix(usual(), 0.6 * usual() + 0.6 * joints(x, y, z), share);
  return mix(usual(), of === 'sand' ? sandstone(x, y, z) : washed(x, y, z), share);
}

export function slopes(height: (x: number, z: number) => number): Piece[] {
  const list: Piece[] = [way(opened, { grain: washed, much: 0.4, k: 4 })];
  for (const [n, { rock, points, rooms, shafts }] of (Object.values(links) as Link[]).entries()) {
    const [grain, much] = grains[rock];
    list.push(way(points, { grain, much, k: 3 }));
    list.push(...rubble(points, 900 + 10 * n));
    if (rooms)
      list.push(cavern(rooms, { own: grain, much: 1.2 * much, seed: 701 + 5 * n, wander: 0.6 }));
    for (const [x, z, r, floor] of shafts ?? [])
      list.push(
        hole([x, z], {
          from: floor,
          to: height(x, z) + 4,
          low: r,
          high: r * 1.8,
          k: 4,
          much: 0.3,
        }),
      );
  }
  for (const [i, [line, count, sizes, spread]] of heaps.entries())
    list.push(...fallen(height, line, count, sizes, 731 + i, spread));
  return list;
}

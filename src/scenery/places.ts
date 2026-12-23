import { clamp, smooth } from './growth';

export type Point = readonly [x: number, z: number];
export interface Clear {
  readonly at: Point;
  readonly radius: number;
}

/**
 * The narrow ways up, down and through, where one large stone or trunk would leave nobody room to
 * pass. None of them is meant to be seen as a path: open ground needs no line here.
 */
interface Way {
  readonly half: number;
  readonly line: readonly Point[];
}
export const ways: readonly Way[] = [
  // From the landing down to the water.
  {
    half: 2.2,
    line: [
      [16, 80],
      [12, 66],
      [8, 50],
      [6, 40],
    ],
  },
  // Up on to the high ground: by the spring, and by the gully where a block has slipped.
  {
    half: 2.6,
    line: [
      [9, 153],
      [18, 160],
      [24, 170],
      [27, 178],
    ],
  },
  {
    half: 2.6,
    line: [
      [44, 100],
      [51, 110],
      [49, 122],
      [42, 134],
    ],
  },
  // East over the ridge, and the shelf above the road.
  {
    half: 4,
    line: [
      [58, 74],
      [76, 62],
      [90, 46],
      [104, 32],
      [116, 25],
      [129, 24],
      [135, 24],
    ],
  },
  {
    half: 2.6,
    line: [
      [80, 206],
      [87, 190],
      [86, 172],
      [84, 156],
    ],
  },
  {
    half: 3.2,
    line: [
      [86, 146],
      [90, 128],
      [98, 114],
      [108, 110],
    ],
  },
  // Into the tunnel through the ridge.
  {
    half: 3,
    line: [
      [68, 92],
      [76, 97],
      [90, 104],
    ],
  },
  // Round the outside of the hill, and out of the top of it.
  {
    half: 2.8,
    line: [
      [-62, 292],
      [-52, 306],
      [-46, 326],
      [-34, 344],
      [-14, 356],
      [10, 361],
      [34, 358],
      [48, 344],
    ],
  },
  {
    half: 2.8,
    line: [
      [18, 325],
      [26, 334],
      [32, 342],
    ],
  },
  // Down into the pits under the pavement.
  {
    half: 3.2,
    line: [
      [-150, 252],
      [-150, 238],
      [-148, 226],
      [-150, 214],
    ],
  },
  {
    half: 2.6,
    line: [
      [-174, 74],
      [-184, 86],
      [-196, 92],
      [-212, 88],
      [-219, 76],
    ],
  },
  {
    half: 2,
    line: [
      [-172, 162],
      [-162, 164],
      [-153, 158],
    ],
  },
  {
    half: 2.4,
    line: [
      [-98, 164],
      [-95, 174],
      [-100, 183],
      [-108, 190],
    ],
  },
  // On to the headland.
  {
    half: 2,
    line: [
      [-96, 62],
      [-104, 74],
      [-108, 87],
      [-106, 101],
    ],
  },
  {
    half: 2.8,
    line: [
      [-150, 18],
      [-153, 4],
      [-150, -12],
      [-156, -26],
    ],
  },
  {
    half: 2.4,
    line: [
      [-190, 14],
      [-200, 0],
      [-196, -16],
      [-184, -26],
    ],
  },
  {
    half: 2,
    line: [
      [-206, -50],
      [-200, -40],
      [-204, -26],
    ],
  },
  // The western cliffs.
  {
    half: 2.6,
    line: [
      [-326, 58],
      [-342, 52],
      [-357, 38],
      [-361, 14],
      [-356, -8],
      [-349, -22],
    ],
  },
  {
    half: 2.2,
    line: [
      [-292, -16],
      [-286, -24],
      [-287, -36],
      [-296, -45],
      [-306, -46],
    ],
  },
  {
    half: 2,
    line: [
      [-326, 116],
      [-318, 122],
      [-311, 128],
      [-306, 134],
    ],
  },
  // Round the inside of the old cone, and down its broken side.
  {
    half: 2.4,
    line: [
      [-300, 354],
      [-318, 357],
      [-331, 344],
      [-333, 326],
      [-322, 312],
      [-312, 300],
    ],
  },
  {
    half: 2.4,
    line: [
      [-312, 300],
      [-298, 290],
      [-282, 284],
      [-268, 280],
    ],
  },
  // Down the middle of running water.
  {
    half: 3,
    line: [
      [8, 252],
      [6, 246],
      [-14, 236],
      [-40, 222],
      [-56, 202],
      [-61, 180],
      [-58, 158],
      [-60, 138],
      [-55, 114],
      [-51, 90],
      [-46, 64],
      [-42, 46],
    ],
  },
  {
    half: 1.8,
    line: [
      [-158, 383],
      [-157, 374],
      [-157, 364],
      [-157, 354],
      [-160, 347],
      [-159, 338],
      [-156, 326],
    ],
  },
  {
    half: 1.9,
    line: [
      [-149, 278],
      [-150, 264],
      [-150, 250],
      [-150, 238],
      [-148, 226],
      [-150, 214],
      [-151, 210],
      [-160, 196],
      [-172, 182],
      [-176, 168],
      [-180, 154],
      [-186, 138],
      [-196, 120],
      [-202, 102],
      [-201, 88],
      [-201, 80],
    ],
  },
];

/** Metres from a point to the nearest part of a line. */
function away(line: readonly Point[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    if (!a || !b) continue;
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz));
    best = Math.min(best, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz));
  }
  return best;
}

/** What has to stay open near one square of ground, so that each spot there is cheap to check. */
export class Openings {
  private readonly near: readonly Clear[];
  private readonly paths: readonly Way[];

  constructor(all: readonly Clear[], [x, z]: Point, reach: number) {
    this.near = all.filter(
      ({ at, radius }) => Math.hypot(at[0] - x, at[1] - z) < radius + reach + 6,
    );
    this.paths = ways.filter(({ line, half }) => away(line, x, z) < half + reach + 6);
  }

  /** Metres of open ground between here and the nearest thing to keep clear of. Below 0 is on it. */
  room(x: number, z: number): number {
    let room = Infinity;
    for (const { at, radius } of this.near)
      room = Math.min(room, Math.hypot(at[0] - x, at[1] - z) - radius);
    for (const way of this.paths) room = Math.min(room, away(way.line, x, z) - way.half);
    return room;
  }
}

function lattice(x: number, z: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Slow, even variation over the ground, from 0 to 1. `metres` is the size of one patch. */
export function drift(x: number, z: number, metres: number, seed: number): number {
  let [total, weight] = [0, 0];
  for (const [scale, share] of [
    [1, 1],
    [0.43, 0.45],
  ] as const) {
    const [u, v] = [x / (metres * scale), z / (metres * scale)];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [smooth(u - i, 0, 1), smooth(v - j, 0, 1)];
    const low = lattice(i, j, seed) * (1 - s) + lattice(i + 1, j, seed) * s;
    const high = lattice(i, j + 1, seed) * (1 - s) + lattice(i + 1, j + 1, seed) * s;
    total += (low * (1 - t) + high * t) * share;
    weight += share;
  }
  return total / weight;
}

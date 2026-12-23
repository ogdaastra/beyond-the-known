import { clamp, smooth } from './growth';

export type Point = readonly [x: number, z: number];
export interface Clear {
  readonly at: Point;
  readonly radius: number;
}

/**
 * Lines that people walk, swim and look along. Growth keeps off the first two so that nobody has to
 * push through it. Tall growth also keeps out of the third.
 */
interface Way {
  readonly half: number;
  readonly line: readonly Point[];
  /** Only for what would stand in the view. */
  readonly tall?: true;
}
export const ways: readonly Way[] = [
  // Down from the landing to the water, then along the shore.
  {
    half: 1.9,
    line: [
      [16, 82],
      [15.8, 78],
      [14, 74],
      [14, 71],
      [12, 66],
      [11, 63],
      [11.3, 60],
      [10.6, 57],
      [8.3, 52],
      [8, 48],
      [5.4, 44],
      [1.35, 40],
      [-2.9, 34],
      [-8, 28],
      [-12.7, 23],
      [-16, 17],
      [-20, 12],
      [-16, -8],
      [-4, -24],
      [-12, -40],
      [-22, -52],
      [-26, -54],
      [-31, -56],
      [-40, -64],
    ],
  },
  {
    half: 1.6,
    line: [
      [-8, 28],
      [0, 14],
      [20, 6],
      [32, -24],
    ],
  },
  {
    half: 1.7,
    line: [
      [-20, 12],
      [-46, -12],
      [-68, -42],
    ],
  },
  // Round the outside.
  {
    half: 1.8,
    line: [
      [-58, 70],
      [-40, 76],
      [-26, 80],
      [16, 80],
      [54, 80],
      [64, 64],
      [62, 48],
      [55, 32],
      [58, 14],
      [58, 4],
      [60, -56],
      [62, -78],
      [16, -80],
      [16, 12],
    ],
  },
  // East over the high ground to the end of the bridge.
  {
    half: 1.9,
    line: [
      [62, 48],
      [74, 46],
      [96, 45],
      [106, 36],
      [120, 30],
      [128, 25],
    ],
  },
  // The swim through the deeper water, and out to the benches on either side of it.
  {
    half: 2.4,
    line: [
      [-46, -108],
      [-46, -140],
      [-20, -158],
      [0, -167],
      [0, -190],
      [0, -206],
      [0, -230],
    ],
  },
  {
    half: 1.8,
    line: [
      [18, -184],
      [0, -185],
      [-16, -192],
    ],
  },
  {
    half: 1.8,
    line: [
      [0, -206],
      [14, -218],
      [0, -218],
      [-21, -224],
    ],
  },
  // Views that the place was laid out around.
  {
    half: 9,
    tall: true,
    line: [
      [16, 80],
      [8, 48],
      [-8, 28],
      [-20, 12],
    ],
  },
  {
    half: 8,
    tall: true,
    line: [
      [32, -24],
      [-46, -14],
    ],
  },
  {
    half: 7,
    tall: true,
    line: [
      [64, 64],
      [30, 20],
      [-10, -20],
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
  room(x: number, z: number, tall: boolean): number {
    let room = Infinity;
    for (const { at, radius } of this.near)
      room = Math.min(room, Math.hypot(at[0] - x, at[1] - z) - radius);
    for (const way of this.paths)
      if (tall || !way.tall) room = Math.min(room, away(way.line, x, z) - way.half);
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

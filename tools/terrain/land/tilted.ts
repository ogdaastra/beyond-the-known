import { clamp, noise, roll, smooth } from '../noise';
import { boulder, type Piece } from '../shapes';
import { curve } from './sounding-rock';

/**
 * South of the city the bed of the sea was one bare plain. Its rock lies in beds that all lean the
 * same way, down to the south. The soft ones have been carried off, and the edge of each hard one
 * still stands: a long slope up its back, and a broken step down on the north side.
 */

const { abs, hypot, max, min } = Math;

interface Bed {
  /** Along the edge, from west to east. */
  readonly line: readonly (readonly [x: number, z: number])[];
  /** Metres that the edge stands over the sand at its best. */
  readonly high: number;
  /** Where water has cut through it: [share of the way along, half as wide, in shares]. */
  readonly gaps?: readonly (readonly [at: number, half: number])[];
}
const beds: readonly Bed[] = [
  {
    line: [
      [348, 285],
      [408, 291],
      [470, 304],
      [526, 322],
    ],
    high: 4.6,
    gaps: [[0.62, 0.05]],
  },
  {
    line: [
      [232, 308],
      [286, 309],
      [342, 319],
    ],
    high: 3.4,
  },
  {
    line: [
      [362, 326],
      [428, 335],
      [494, 353],
      [560, 381],
    ],
    high: 6.8,
    gaps: [
      [0.36, 0.04],
      [0.8, 0.05],
    ],
  },
  {
    line: [
      [208, 336],
      [262, 337],
      [320, 347],
      [374, 363],
    ],
    high: 5.6,
    gaps: [[0.55, 0.06]],
  },
  {
    line: [
      [404, 371],
      [452, 382],
      [500, 400],
    ],
    high: 4.2,
  },
  {
    line: [
      [286, 383],
      [334, 393],
      [378, 409],
    ],
    high: 4.4,
  },
  {
    line: [
      [544, 316],
      [588, 332],
      [626, 355],
    ],
    high: 5,
  },
];
const lines = beds.map(({ line }) => curve(line, 9));

/** What lies in the sand here keeps the ground that it has: [x, z]. */
const kept: readonly (readonly [number, number])[] = [
  [318.4, 277],
  [259, 370.9],
];
/** Metres past the ends of the beds where nothing is changed any more. */
const box = [196, 262, 640, 452] as const;
/** Metres back from an edge for each metre that it stands up. */
const LEAN = 6.4;

/** How far north of an edge a point is, and how far along it, from 0 to 1. */
function across(line: readonly number[][], x: number, z: number): [off: number, along: number] {
  let least = Infinity;
  let [off, along] = [Infinity, 0];
  for (let i = 1; i < line.length; i++) {
    const [ax = 0, az = 0] = line[i - 1] ?? [];
    const [bx = 0, bz = 0] = line[i] ?? [];
    const [dx, dz] = [bx - ax, bz - az];
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const far = hypot(x - ax - t * dx, z - az - t * dz);
    if (far >= least) continue;
    least = far;
    off = dz * (x - ax) - dx * (z - az) > 0 ? far : -far;
    along = (i - 1 + t) / (line.length - 1);
  }
  return [off, along];
}

/** How much of all this there is here, from 0 to 1. */
function room(x: number, z: number, floor: number): number {
  // Rock over the sea, and whatever stands close to it, is another kind.
  let free = 1 - smooth(floor, -11, -8);
  for (const [kx, kz] of kept) free = min(free, smooth(hypot(x - kx, z - kz), 9, 22));
  return free;
}

interface Edge {
  /** Metres that a point is past the edge, below zero on the back of the bed. */
  readonly past: number;
  readonly along: number;
  readonly tall: number;
}
function edgeOf(n: number, x: number, z: number): Edge | null {
  const { high, gaps = [] } = beds[n] ?? { high: 0 };
  const [off, along] = across(lines[n] ?? [], x, z);
  if (off > 24 || off < -LEAN * high - 8) return null;
  let tall = high * smooth(along, 0, 0.24) * (1 - smooth(along, 0.72, 1));
  tall *= 0.86 + 0.2 * noise(x / 41, 323 + n, z / 41);
  for (const [at, half] of gaps) tall *= smooth(abs(along - at), 0.3 * half, 1.5 * half);
  // It breaks away in bays, large and small.
  const past = off + 4.4 * noise(x / 26, 321, z / 26) + 1.7 * noise(x / 8, 322, z / 8);
  return tall < 0.05 ? null : { past, along, tall };
}
/** How high the back of a bed is, as a share: a long slope that is a little rounded at the lip. */
function backOf(past: number, high: number): number {
  const back = clamp(1 + past / (LEAN * high));
  return back * back * (1.35 - 0.35 * back);
}
const wideOf = (high: number) => 0.5 * high + 0.6;

/** The bed of the sea with the beds of rock that come up through it. */
export function tilted(x: number, z: number, floor: number): number {
  if (x < box[0] || z < box[1] || x > box[2] || z > box[3]) return floor;
  const free = room(x, z, floor);
  if (free <= 0) return floor;
  let up = 0;
  let scour = 0;
  beds.forEach(({ high }, n) => {
    const edge = edgeOf(n, x, z);
    if (!edge) return;
    const { past, tall } = edge;
    up = max(up, tall * backOf(past, high) * (1 - smooth(past, 0, wideOf(high))));
    // The water runs along the foot, and takes the sand from it.
    const foot = smooth(past, 0.4 * high, high) * (1 - smooth(past, high + 3, 20));
    scour = max(scour, 0.2 * tall * foot);
  });
  return floor + free * (up - scour * (1 - clamp(up / 0.4)));
}

/**
 * The hard rock itself, which stands out over the softer kind below it. It splits along joints, so
 * block after block of it has gone, some further back than others. The tallest have a second bed
 * halfway down.
 */
export function ledges(floorAt: (x: number, z: number) => number): Piece[] {
  return beds.flatMap(({ high }, n) => {
    const line = lines[n] ?? [];
    const each = (k: number) => line.map((p) => p[k] ?? 0);
    const [xs, zs] = [each(0), each(1)];
    const long = hypot((xs.at(-1) ?? 0) - (xs[0] ?? 0), (zs.at(-1) ?? 0) - (zs[0] ?? 0));
    return (high > 4.5 ? [1, 0.48] : [1]).map((level, row): Piece => {
      const thick = (1.1 + 0.12 * high) * (row ? 0.8 : 1);
      return {
        add: true,
        k: 0.3,
        box: [min(...xs) - 9, -24, min(...zs) - 13, max(...xs) + 9, -5, max(...zs) + 13],
        paint: 'rock',
        d(x, y, z) {
          const edge = edgeOf(n, x, z);
          if (!edge || edge.tall < 1.4 || edge.past < -9) return 9;
          const { past, along, tall } = edge;
          const floor = floorAt(x, z);
          const free = room(x, z, floor);
          if (free < 1) return 9;
          const joint = along * long * 0.29 + 0.5 * noise(x / 5, 331, z / 5);
          const stands = 0.1 + 1.5 * roll(Math.floor(joint), 40 + n, row);
          const reach = stands + (1 - level) * (wideOf(high) + 0.8);
          const top = floor + level * tall * (row ? 1 : backOf(min(past, 0), high)) + 0.12;
          const edgewise = past - reach;
          const fades = 1.4 - 0.5 * tall;
          return max(y - top, top - thick - y, edgewise, fades);
        },
      };
    });
  });
}

/** Blocks that have come off the edges, in heaps under the bays that they left: [bed, share, count]. */
const heaps: readonly (readonly [bed: number, at: number, count: number])[] = [
  [0, 0.34, 5],
  [2, 0.24, 4],
  [2, 0.55, 7],
  [3, 0.3, 6],
  [3, 0.76, 3],
  [4, 0.5, 4],
  [6, 0.45, 5],
];
export function blocks(height: (x: number, z: number) => number): Piece[] {
  return heaps.flatMap(([n, at, count], heap) => {
    const line = lines[n] ?? [];
    const i = Math.round(at * (line.length - 1));
    const [ax = 0, az = 0] = line[i] ?? [];
    const [bx = 0, bz = 0] = line[i + 1] ?? [];
    const long = hypot(bx - ax, bz - az) || 1;
    const [ux, uz] = [(bx - ax) / long, (bz - az) / long];
    const { high = 4 } = beds[n] ?? {};
    return Array.from({ length: count }, (_, k) => {
      const seed = 700 + heap * 20 + k;
      // The largest rolled least far from the wall it came from.
      const size = (0.34 - 0.04 * k) * high * (0.85 + 0.3 * noise(seed, 1, 0));
      const out = wideOf(high) + 2.4 + 1.25 * k + 2 * noise(seed, 2, 0);
      const side = 5.5 * noise(seed, 3, 0) + (k % 2 ? 1 : -1) * 1.1 * k;
      const [x, z] = [ax + uz * out + ux * side, az - ux * out + uz * side];
      return boulder([x, height(x, z) + 0.2 * size, z], max(0.8, size), seed);
    });
  });
}

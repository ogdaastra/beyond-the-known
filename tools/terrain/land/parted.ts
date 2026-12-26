import {
  along,
  beside,
  block,
  crack,
  cuttings,
  lip,
  rings,
} from '../../../src/world/fracture/plan';
import { clamp, noise, rough, smooth } from '../noise';
import { face, outline, smax, type Box, type P2, type Piece } from '../shapes';
import type { Cover } from '../world';

/**
 * Rock that is cut like the hoops. One upright plane goes through everything along the line that the
 * hoops are parted on, and flat cuts that all lean the same way go across it. On one side of the plane
 * the pieces have slid along it and up, and stay there.
 *
 * The cuts are the only flat faces in this country, and there is nothing uneven in them. All the
 * other sides are the same weathered rock as everywhere, and the beds in it go on from piece to piece.
 */

const { abs, max } = Math;
const [ux, uz] = along;

/** Metres along the cut from the hoops, and metres to the west of it. */
const from = (x: number, z: number) => {
  const [a, b] = [x - lip.at[0], z - lip.at[2]];
  return [a * ux + b * uz, -a * uz + b * ux] as const;
};
type Shape = (x: number, y: number, z: number) => number;

/** A shape where it is after it has slid `s` along the cut, `w` to the west and `up`. */
const slid =
  (shape: Shape, s: number, w: number, up: number): Shape =>
  (x, y, z) =>
    shape(x - s * ux + w * uz, y - up, z - s * uz - w * ux);

/** The uncut rock: an outline in metres along and beside the cut, round a middle. */
function whole(edge: readonly P2[], s0: number, foot: number, top: number, steep: number): Shape {
  return (x, y, z) => {
    const [s, w] = from(x, z);
    const flat = outline(edge, s - s0, w) + 1.5 * rough(x / 17, 181, z / 17);
    const over = y - top - 0.7 * noise(x / 9, 182, z / 9) - 0.3 * noise(x / 4, 183, z / 4);
    // One soft bed, worn back all the way round.
    const soft = 1 - smooth(abs(y - foot - 0.36 * (top - foot)), 0, 2);
    const side = flat + (y - foot) * steep + 0.9 * soft + 0.95 * face(x, y, z);
    return smax(side, over, 1.6);
  };
}
/** Metres over a cut that leans as the hoops do, and is at `level` at `x0`. */
const over = (x0: number, level: number): Shape => {
  const { lean } = rings;
  const steep = Math.sqrt(1 + lean * lean);
  return (x, y) => (y - level - lean * (x - x0)) / steep;
};

const boxOf = (s0: number, w0: number, reach: number, low: number, high: number): Box => {
  const [x, z] = beside(s0, w0);
  return [x - reach, low, z - reach, x + reach, high, z + reach];
};

// ---- The block in the cleft. ----
const { s: middle, gap, cuts, slip, lift } = block;
const [xm] = beside(middle, 0);
const [seat, , , head] = cuts;
const body = whole(
  [
    [-13, -4],
    [-11, -10.5],
    [-2, -12.5],
    [7, -11.5],
    [12.5, -5],
    [13, 4],
    [9, 10.5],
    [0, 13],
    [-9, 11],
    [-13.5, 5],
  ],
  middle,
  seat,
  head,
  0.1,
);

/** What it rests on, from one side of the cleft to the other, with the water going through below. */
const span: Shape = (x, y, z) => {
  const [s, w] = from(x, z);
  const t = (s - middle) / 16;
  const deep = max(0, seat - y);
  const under = seat - 11 - 15 * t * t + 1.4 * noise(x / 8, 184, z / 8);
  const side = abs(w + 1.5 * noise(s / 11, 185, 0)) - 14.5 + 0.3 * deep + 0.95 * face(x, y, z);
  return max(
    smax(side, under - y + 0.6 * rough(x / 6, y / 6, z / 6), 3),
    // Past the block it goes down to the ground on the other side at a walk.
    over(xm, seat)(x, y, z) + 0.36 * max(0, s - middle - 14.5),
    abs(s - middle) - 24,
  );
};

const slices = slip.map((far, k): Piece => {
  const [low = 0, high = 0, up = 0] = [cuts[k], cuts[k + 1], lift[k]];
  const [under, above] = [over(xm, low), over(xm, high)];
  const own: Shape = (x, y, z) => {
    const cut = max(-under(x, y, z), k === slip.length - 1 ? -9 : above(x, y, z), -from(x, z)[1]);
    // Far from it the planes are enough.
    return cut > 6 ? cut : max(cut, body(x, y, z));
  };
  return {
    add: true,
    k: 0,
    paint: 'rock',
    box: boxOf(middle + far, gap + 6, 20, low + up - 4, high + up + 4),
    d: slid(own, far, gap, up),
  };
});

/** The half that stands. */
const standing: Piece = {
  add: true,
  k: 0,
  paint: 'rock',
  box: boxOf(middle, -gap - 6, 20, seat - 6, head + 4),
  d: slid(
    (x, y, z) => {
      const cut = max(from(x, z)[1], seat - 5 - y);
      return cut > 6 ? cut : max(cut, body(x, y, z));
    },
    0,
    -gap,
    0,
  ),
};

/** The plane where it goes through the cliff, and what is left between its two sides. */
const cleft: Piece = {
  add: false,
  k: 0,
  paint: 'rock',
  box: [54, 34, 408, 66, 80, 436],
  d(x, y, z) {
    const [s, w] = from(x, z);
    const floor = lip.at[1] - 5.8 * clamp((-12 - s) / 16);
    return max(abs(w) - crack.half, floor - y, crack.from - s, s - crack.to);
  },
};

// ---- Smaller pieces over the water: two of each, and the upper one has slid. ----
const small = cuttings.flatMap(([x0, y0, z0, long, thick, wide], n) => {
  const [s0, w0] = from(x0, z0);
  const rock = whole(
    [
      [-long, -wide * 0.3],
      [-long * 0.7, -wide],
      [long * 0.3, -wide * 1.1],
      [long, -wide * 0.4],
      [long * 0.9, wide * 0.7],
      [long * 0.1, wide],
      [-long * 0.8, wide * 0.8],
    ].map(([s = 0, w = 0]): P2 => [s, w + w0]),
    s0,
    y0 - 2 * thick,
    y0 + thick,
    0.05,
  );
  // The plane runs along one side of them, a little off the middle.
  const side = n % 2 ? 1 : -1;
  return [0, 1].map((k): Piece => {
    const [low, high] = k ? [y0, y0 + 9] : [y0 - 1.1 * thick, y0];
    const [under, above] = [over(x0, low), over(x0, high)];
    const own: Shape = (x, y, z) =>
      max(
        -under(x, y, z),
        above(x, y, z),
        side * (from(x, z)[1] - w0) - 0.45 * wide,
        rock(x, y, z),
      );
    const reach = max(long, wide) + 5;
    return {
      add: true,
      k: 0,
      paint: 'rock',
      box: [x0 - reach, y0 - 1.1 * thick - 3, z0 - reach, x0 + reach, y0 + thick + 6, z0 + reach],
      d: slid(own, 2.4 * k, 0, 2.2 * k),
    };
  });
});

/** Where these may hang. */
export const hangs: readonly Box[] = [...slices, ...small].map(({ box }) => box);

export const parted = (): Piece[] => [
  {
    add: true,
    k: 2,
    paint: 'rock',
    box: boxOf(middle, 0, 27, seat - 34, seat + 4),
    d: span,
  },
  // Nothing uneven is left on the cut that it all rests on.
  {
    add: false,
    k: 0,
    paint: 'rock',
    box: boxOf(middle, 0, 20, seat - 3, head + 20),
    d(x, y, z) {
      const [s, w] = from(x, z);
      return max(abs(s - middle) - 13.5, abs(w) - 14, -over(xm, seat)(x, y, z));
    },
  },
  standing,
  ...slices,
  cleft,
  ...small,
];

/** Metres from a cut that the skin of the land may stray, and still be a part of it. */
const SKIN = 0.45;
const yes = (on: boolean) => (on ? 1 : 0);
/** The cuts themselves, wherever nothing can settle on them. */
export const faces: readonly Cover[] = [
  // The two sides of the block, and the undersides of the pieces that hang.
  {
    paint: 'cut',
    box: boxOf(middle, 0, 26, seat - 1, head + 20),
    at(x, y, z) {
      const [, w] = from(x, z);
      return yes(abs(abs(w) - gap) < SKIN && over(xm, seat)(x, y, z) > -0.4);
    },
  },
  ...slices.map(({ box }, k): Cover => ({
    paint: 'cut',
    box,
    at: slid(
      (x, y, z) => yes(abs(over(xm, cuts[k] ?? 0)(x, y, z)) < SKIN),
      slip[k] ?? 0,
      gap,
      lift[k] ?? 0,
    ),
  })),
  {
    paint: 'cut',
    box: cleft.box,
    at(x, y, z) {
      const [s, w] = from(x, z);
      const floor = lip.at[1] - 5.8 * clamp((-12 - s) / 16);
      return yes(abs(abs(w) - crack.half) < SKIN && y > floor - 0.4);
    },
  },
  ...small.map(({ box, d }): Cover => ({
    paint: 'cut',
    box,
    // Below the middle of a piece, whatever is flat is a cut.
    at: (x, y, z) => yes(abs(d(x, y, z)) < SKIN && d(x, y + 0.6, z) < d(x, y - 0.6, z) - 1),
  })),
];

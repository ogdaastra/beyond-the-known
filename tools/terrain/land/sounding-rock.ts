import { cracks, levels, well, type chimneys, type Level } from '../../../src/world/sounding/plan';
import { clamp, mix, noise, roll, rough, smooth } from '../noise';
import { outline, smax, smin, type P2, type P3, type Paint, type Piece } from '../shapes';

/**
 * What each of the four rooms under the trench is made of. Every level has one kind of rock with one
 * way of breaking, and its walls, its roof, its pillars and what has come down from them all keep to
 * it, so that a room can be read: great tilted beds that came down along their joints, stone that
 * water laid down in folds, columns that cooled out of something molten, and rock rubbed smooth.
 */

const { abs, cos, floor, hypot, max, min, sin } = Math;

/** How far the rock stands out at a point, in metres. Whatever is cut out is that much smaller. */
export type Grain = (x: number, y: number, z: number) => number;

/** The beds of the first room, from the thinnest to the thickest, over and over. Metres. */
const THICK = [7, 12, 5.5, 14, 9] as const;
const FIVE = THICK.reduce((sum, v) => sum + v, 0);
/** The beds all lean the same way, in every wall and in the roof. */
export const bedding = (x: number, y: number, z: number) =>
  y + 0.07 * x + 0.035 * z + 1.6 * noise(x / 70, 251, z / 70);
/** The bed at a level of the bedding: its number, where it begins, and how far up in it that is. */
export function bedAt(level: number) {
  const turn = floor(level / FIVE);
  let from = turn * FIVE;
  for (const [i, thick] of THICK.entries()) {
    if (level < from + thick || i === THICK.length - 1)
      return { n: turn * THICK.length + i, from, thick, part: level - from };
    from += thick;
  }
  return { n: 0, from, thick: 1, part: 0 };
}
/** The plate that a point is in: cracked like dry mud, with corners where three of them meet. */
export function plate(x: number, z: number) {
  const size = 27;
  const [a, b] = [x + 3 * noise(x / 23, 252, z / 23), z + 3 * noise(x / 23, 253, z / 23)];
  const [i0, k0] = [floor(a / size), floor(b / size)];
  let [least, second] = [Infinity, Infinity];
  let [found, next] = [
    { i: 0, k: 0, at: [x, z] as P2 },
    { i: 0, k: 0, at: [x, z] as P2 },
  ];
  for (let k = k0 - 1; k <= k0 + 1; k++)
    for (let i = i0 - 1; i <= i0 + 1; i++) {
      const [p, q] = [
        (i + 0.1 + 0.8 * roll(i, k, 31)) * size,
        (k + 0.1 + 0.8 * roll(i, k, 32)) * size,
      ];
      const d = hypot(a - p, b - q);
      if (d < least) {
        [second, next] = [least, found];
        [least, found] = [d, { i, k, at: [p, q] }];
      } else if (d < second) [second, next] = [d, { i, k, at: [p, q] }];
    }
  // With the one across the nearest crack, and the metres to it.
  return { own: found, next, edge: 0.5 * (second - least) };
}
/** Great beds, some standing out and some worn back, with a notch where two of them meet. */
export const beds: Grain = (x, y, z) => {
  const { n, thick, part } = bedAt(bedding(x, y, z));
  const own = (bed: number) => 2.6 * roll(bed, 17) - 1.3;
  const up = thick - part;
  // One bed gives way to the next within a metre, and is a little rounder at its lower edge.
  const out = mix(own(n + 1), own(n), smooth(up, 0, 0.9)) - 0.7 * (1 - smooth(part, 0, 2.2));
  const notch = smooth(up, 1.6, 0.9) * smooth(up, 0, 0.6);
  return (
    out - 0.7 * notch + 1.5 * noise(x / 31, y / 60, z / 31) + 0.4 * rough(x / 17, y / 13, z / 17)
  );
};

/** Stone that water has laid down over a very long time: round folds that hang, and creases. */
export const folds: Grain = (x, y, z) => {
  const [u, v] = [x + 5 * noise(x / 60, y / 50, z / 60), z + 5 * noise(z / 60, y / 50, x / 60)];
  const great = abs(noise(u / 13, y / 90, v / 13)),
    small = abs(noise(u / 5.2, y / 60 + 7, v / 5.2));
  return 3.6 * min(0.62, great) ** 0.8 + 1.1 * min(0.6, small) - 1.3;
};

/** Rubbed smooth by whatever goes past, in long lines. */
export const worn: Grain = (x, y, z) => 0.55 * noise(x / 38, y / 6.5, z / 38);
/** Something ran through here once, and stopped. */
const run: Grain = (x, y, z) =>
  0.8 * noise(x / 24, y / 4.5, z / 24) + 0.35 * noise(x / 9, y / 2.4, z / 9);

/** The rock at this height, for the ways from one room to the next. */
export const grain: Grain = (x, y, z) => {
  const [fall, wood, kilns] = levels;
  const [a, b, c] = [
    smooth(y, fall.foot - 16, fall.foot + 4),
    smooth(y, wood.foot - 12, wood.foot + 6),
    smooth(y, kilns.foot - 18, kilns.foot + 4),
  ];
  if (a === 1) return beds(x, y, z);
  if (b === 1) return mix(folds(x, y, z), a > 0 ? beds(x, y, z) : 0, a);
  if (c === 1) return mix(run(x, y, z), b > 0 ? folds(x, y, z) : 0, b);
  return mix(worn(x, y, z), c > 0 ? run(x, y, z) : 0, c);
};

/** Half the width of a column in the third room. */
const HALF = 2.3;
/** Metres to the side of a six-sided column. */
const sixSided = (x: number, z: number) => max(abs(x), 0.5 * abs(x) + 0.866 * abs(z)) - HALF - 0.15;
const bend = (x: number, z: number): P2 => [
  1.7 * noise(x / 31, 254, z / 31),
  1.7 * noise(x / 31, 255, z / 31),
];
/** One column: from where to where it is solid, in the middle of it. */
export interface Column {
  readonly at: P2;
  /** It stands up to here from below, or hangs down to here from above. */
  readonly top: number;
  readonly under: number;
}
/** Rock made of six-sided columns, each as high as `of` says for the middle of it. */
export function columns(of: (x: number, z: number, own: number) => Omit<Column, 'at'>): Grain {
  const made = new Map<number, Column>();
  const near = new Map<number, readonly (readonly [off: number, column: Column])[]>();
  const column = (i: number, k: number): Column => {
    const key = (k + 2048) * 4096 + i + 2048;
    let found = made.get(key);
    if (!found) {
      const x = (i + 0.5 * (k & 1)) * 2 * HALF,
        z = k * HALF * 1.732;
      const [bx, bz] = bend(x, z);
      made.set(key, (found = { at: [x, z], ...of(x - bx, z - bz, roll(i, k, 9)) }));
    }
    return found;
  };
  const round = (x: number, z: number) => {
    const key = (z + 2048) * 4096 + x + 2048;
    const known = Number.isInteger(key) ? near.get(key) : undefined;
    if (known) return known;
    const [bx, bz] = bend(x, z);
    const [px, pz] = [x + bx, z + bz];
    const list: (readonly [number, Column])[] = [];
    const k0 = Math.round(pz / (HALF * 1.732));
    for (let k = k0 - 2; k <= k0 + 2; k++) {
      const i0 = Math.round(px / (2 * HALF) - 0.5 * (k & 1));
      for (let i = i0 - 2; i <= i0 + 2; i++) {
        const one = column(i, k);
        const off = sixSided(px - one.at[0], pz - one.at[1]);
        if (off < 7) list.push([off, one]);
      }
    }
    if (Number.isInteger(key)) near.set(key, list);
    return list;
  };
  return (x, y, z) => {
    let least = 7;
    for (const [off, { top, under }] of round(x, z))
      least = min(least, max(off, min(y - top, under - y)));
    return least;
  };
}

/** Points along a bent line, close enough together to have no corners. */
export function curve(points: readonly (readonly number[])[], every = 6): number[][] {
  const at = (i: number) => points[clamp(i, 0, points.length - 1)] ?? [];
  const line: number[][] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const count = max(
      1,
      Math.ceil(hypot(...[0, 1, 2].map((k) => (c[k] ?? 0) - (b[k] ?? 0))) / every),
    );
    for (let n = 0; n < count; n++) {
      const t = n / count;
      line.push(
        b.map((v, k) => {
          const [p, q, r] = [a[k] ?? 0, c[k] ?? 0, d[k] ?? 0];
          return (
            v + 0.5 * t * (q - p + t * (2 * p - 5 * v + 4 * q - r + t * (3 * (v - q) + r - p)))
          );
        }),
      );
    }
  }
  line.push([...at(points.length - 1)]);
  return line;
}

interface Made {
  readonly k?: number;
  readonly grain?: Grain;
  /** How much of the grain shows. */
  readonly much?: number;
  readonly paint?: Paint;
}
const boxOf = (line: readonly number[][], reach: number): Piece['box'] => {
  const each = (k: number) => line.map((p) => p[k] ?? 0);
  return [0, 1, 2]
    .flatMap((k) => min(...each(k)) - reach)
    .concat([0, 1, 2].map((k) => max(...each(k)) + reach)) as unknown as Piece['box'];
};
/** The nearest point of a line, with what goes along with it. `flat` measures across the ground. */
function nearest(line: readonly number[][], at: P3, flat: boolean, out: Float64Array) {
  let least = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [a = [], b = []] = [line[i - 1], line[i]];
    const [ax = 0, ay = 0, az = 0, ar = 0, ah = 0] = a;
    const [bx = 0, by = 0, bz = 0, br = 0, bh = 0] = b;
    const [dx, dy, dz] = [bx - ax, flat ? 0 : by - ay, bz - az];
    const [px, py, pz] = [at[0] - ax, flat ? 0 : at[1] - ay, at[2] - az];
    const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz || 1));
    const off = hypot(px - t * dx, py - t * dy, pz - t * dz);
    const r = mix(ar, br, t);
    if (off - r >= least) continue;
    least = off - r;
    out[0] = off;
    out[1] = r;
    out[2] = mix(ay, by, t);
    out[3] = mix(ah, bh, t);
  }
}
const found = new Float64Array(4);

/** Under the shelf the rock is old sand, and soft. */
export const sandstone: Grain = (x, y, z) =>
  0.9 * noise(x / 16, y / 5.5, z / 16) + 0.4 * noise(x / 7, y / 6, z / 7);

/** A way with a floor and an arched roof: x, level of the floor, z, half its width, its height. */
export function way(points: readonly (readonly number[])[], made: Made = {}): Piece {
  const { k = 4, grain: own = grain, much = 0.7, paint } = made;
  const line = curve(points);
  return {
    add: false,
    k,
    box: boxOf(line, max(...points.map(([, , , half = 0, high = 0]) => max(half, high))) + 3),
    ...(paint && { paint }),
    d(x, y, z) {
      nearest(line, [x, y, z], true, found);
      const [off = 0, half = 1, bed = 0, high = 1] = found;
      const up = max(0, y - bed) / high;
      const wide = half * (1 + 0.3 * noise(x / 17, y / 23, z / 17));
      const ring = ((off / wide) ** 2.4 + up ** 2.4) ** (1 / 2.4) - 1;
      let wall = ring * min(half, high);
      if (abs(wall) < 5) wall += much * own(x, y, z);
      return smax(wall, bed + 0.5 * noise(x / 11, 256, z / 11) - y, 2.2);
    },
  };
}
/** A round one, or with `add` a limb of rock that goes across: x, y, z and how thick. */
export function tube(
  points: readonly (readonly number[])[],
  { add = false, k = 2, grain: own = grain, much = 0.6, paint }: Made & { add?: boolean } = {},
): Piece {
  const line = curve(points, 5);
  return {
    add,
    k,
    box: boxOf(line, max(...points.map(([, , , r = 0]) => r)) + 3),
    ...(paint && { paint }),
    d(x, y, z) {
      nearest(line, [x, y, z], false, found);
      const turn = noise(x / 15, y / 15, z / 15);
      const d = (found[0] ?? 0) - (found[1] ?? 0) * (add ? 1 : 1 + 0.2 * turn);
      return abs(d) < 5 ? d + (add ? -much : much) * own(x, y, z) : d;
    },
  };
}
/** A hole straight down. */
export function hole(
  [x0, z0]: P2,
  {
    from,
    to,
    low,
    high,
    k = 2.5,
    much = 0.8,
  }: {
    /** Where it ends, or the floor that it comes down to. */
    from: number | ((x: number, z: number) => number);
    to: number;
    low: number;
    high: number;
    k?: number;
    much?: number;
  },
): Piece {
  const wide = max(low, high) + 4;
  const bed = typeof from === 'number' ? () => from : from;
  const foot = bed(x0, z0);
  return {
    add: false,
    k,
    box: [x0 - wide, foot - 10, z0 - wide, x0 + wide, to + 2, z0 + wide],
    d(x, y, z) {
      const t = clamp((y - foot) / (to - foot));
      const turn = noise((x - x0) / 15 + x0, y / 40, (z - z0) / 15);
      let side = hypot(x - x0, z - z0) - mix(low, high, t) * (1 + 0.3 * turn);
      if (abs(side) < 6) side += much * grain(x, y, z);
      return max(side, bed(x, z) - y, y - to);
    },
  };
}

/** How much wider something is at its two ends than in the middle: 1 there, and more towards them. */
const flare = (y: number, level: Level, most: number, waist: number) => {
  const middle = (level.floor + level.roof) / 2 + waist;
  const t = min(1.25, abs(y - middle) / (0.5 * (level.roof - level.floor)));
  return 1 + most * t ** 3;
};
const pillarBox = ([x, z]: P2, wide: number, level: Level): Piece['box'] => [
  x - wide,
  level.floor - 12,
  z - wide,
  x + wide,
  level.roof + 6,
  z + wide,
];
/** What was left standing when the blocks round it came down. */
export function stack([x0, z0]: P2, r: number, level: Level, waist = 0): Piece {
  const box = pillarBox([x0, z0], 2.3 * r + 5, level);
  const turn = 0.46 + 0.5 * roll(x0, z0);
  const [c, s] = [cos(turn), sin(turn)];
  return {
    add: true,
    k: 2,
    paint: 'rock',
    box,
    d(x, y, z) {
      // Each bed is one block, and those at the top reach out to carry the roof.
      const { n, thick, part } = bedAt(bedding(x, y, z));
      const middle = y - part + 0.5 * thick;
      const wide = r * flare(middle, level, 0.8, waist) * (0.86 + 0.28 * roll(n, x0, 5));
      const [a, b] = [x - x0 - 1.5 * (roll(n, x0, 6) - 0.5), z - z0 - 1.5 * (roll(n, z0, 7) - 0.5)];
      const [p, q] = [abs(a * c + b * s) - wide, abs(b * c - a * s) - 0.82 * wide];
      let d = hypot(max(p + 1.5, 0), max(q + 1.5, 0)) - 1.5 + min(0, max(p, q) + 1.5);
      if (abs(d) < 5) d -= 0.45 * beds(x, y, z);
      return max(d, box[1] - y, y - box[4]);
    },
  };
}
/** Three that have grown round each other, and spread out where they meet the floor and the roof. */
export function trunk([x0, z0]: P2, r: number, level: Level, waist = 0): Piece {
  const box = pillarBox([x0, z0], 3.2 * r + 6, level);
  const way = roll(x0, z0) > 0.5 ? 1 : -1;
  return {
    add: true,
    k: 5,
    paint: 'rock',
    box,
    d(x, y, z) {
      const wide = flare(y, level, 1.35, waist);
      const lean = 3.5 * sin((y - level.floor) / 31 + x0);
      let d = Infinity;
      for (let i = 0; i < 3; i++) {
        const a = way * ((y - level.floor) / 34 + 0.4 * sin(y / 19 + i)) + i * 2.094 + x0;
        const off = r * 0.52 * wide ** 1.25;
        const thick = r * (0.46 + 0.2 * roll(i, x0)) * wide ** 0.75;
        d = smin(d, hypot(x - x0 - lean - off * cos(a), z - z0 - off * sin(a)) - thick, 1.6);
      }
      return max(d * 0.85, box[1] - y, y - box[4]);
    },
  };
}
/** As thick as a house, and worn in at the height that something goes past it. */
export function post([x0, z0]: P2, r: number, level: Level, waist = 0): Piece {
  const box = pillarBox([x0, z0], 2.6 * r + 6, level);
  return {
    add: true,
    k: 7,
    paint: 'rock',
    box,
    d(x, y, z) {
      const turn = noise((x - x0) / 15 + x0, y / 60, (z - z0) / 15);
      const wide = r * (0.86 * flare(y, level, 1.1, waist) + 0.22 * turn);
      const d = (hypot(x - x0, (z - z0) * 1.12) - wide) * 0.85;
      return max(d - 0.8 * worn(x, y, z), box[1] - y, y - box[4]);
    },
  };
}

/** A slab that came down from the roof. Its corners are the ones that it had up there. */
export function slab([x0, y0, z0]: P3, [long, high, thick]: P3, turn: number, tilt: number): Piece {
  const [c, s, u, v] = [cos(turn), sin(turn), cos(tilt), sin(tilt)];
  const far = hypot(long, high, thick) + 2;
  return {
    add: true,
    k: 0.7,
    paint: 'rock',
    box: [x0 - far, y0 - far, z0 - far, x0 + far, y0 + far, z0 + far],
    d(x, y, z) {
      const [a, b, e] = [(x - x0) * c + (z - z0) * s, y - y0, (z - z0) * c - (x - x0) * s];
      // Not quite square: one end is narrower, and one corner has gone.
      const [p, q, w] = [
        abs(a) - long * (1 - (0.09 * (b * u + e * v)) / high),
        max(abs(b * u + e * v) - high, 0.7 * (a + b) - 0.86 * (long + high) * 0.7 - 0.6),
        abs(e * u - b * v) - thick,
      ];
      const d = hypot(max(p, 0), max(q, 0), max(w, 0)) + min(0, max(p, q, w));
      return d - 0.45 + 0.25 * noise(x / 6, y / 6, z / 6);
    },
  };
}
/** A piece of a column, lying where it fell. */
export function drum([x0, y0, z0]: P3, long: number, turn: number, tilt = 0): Piece {
  const [c, s, u, v] = [cos(turn), sin(turn), cos(tilt), sin(tilt)];
  const far = long + HALF + 2;
  return {
    add: true,
    k: 0.6,
    paint: 'rock',
    box: [x0 - far, y0 - far, z0 - far, x0 + far, y0 + far, z0 + far],
    d(x, y, z) {
      const a = (x - x0) * c + (z - z0) * s,
        b = (z - z0) * c - (x - x0) * s,
        e = y - y0;
      return max(sixSided(b, e * u - a * v), abs(a * u + e * v) - long) - 0.15;
    },
  };
}

/**
 * A chimney: a few spires that have grown together on a heap of what has fallen off them, with the
 * tallest in the middle and open at the top.
 */
export function chimney(
  [x0, z0, r, high]: (typeof chimneys)[number],
  bed: (x: number, z: number) => number,
): Piece[] {
  const foot = bed(Math.round(x0), Math.round(z0));
  const seed = Math.round(x0 * 3 + z0);
  const spires = Array.from({ length: 3 + Math.round(high / 14) }, (_, i) => {
    const a = i * 2.4 + 6.28 * roll(seed, 1),
      off = i ? r * (0.75 + 0.5 * roll(seed, i, 2)) : 0;
    return {
      x: x0 + off * cos(a),
      z: z0 + off * sin(a),
      r: i ? r * (0.36 + 0.2 * roll(seed, i, 3)) : 0.8 * r,
      top: foot + (i ? high * (0.72 - 0.13 * i + 0.12 * roll(seed, i, 4)) : high),
      lean: i ? (0.06 * off) / r : 0,
      a,
    };
  });
  return [
    {
      add: true,
      k: 2.2,
      paint: 'ash',
      box: [
        x0 - 3 * r - 3,
        foot - 4,
        z0 - 3 * r - 3,
        x0 + 3 * r + 3,
        foot + high + 2,
        z0 + 3 * r + 3,
      ],
      d(x, y, z) {
        const off = hypot(x - x0, z - z0);
        // The heap, which lies at the angle that such a heap lies at.
        let d = (off - 2.7 * r + 1.35 * (y - foot)) * 0.6;
        for (const spire of spires) {
          const t = clamp((y - foot) / (spire.top - foot));
          const [px, pz] = [
            x - spire.x + spire.lean * (y - foot) * cos(spire.a),
            z - spire.z + spire.lean * (y - foot) * sin(spire.a),
          ];
          // Ribs run up it, and it is a little thicker wherever it stopped for a while.
          const rib = 0.16 * noise((px / spire.r) * 1.5 + spire.a, y / 26, (pz / spire.r) * 1.5);
          const ring = 0.05 * sin(y * 0.55 + spire.a) + 0.05 * sin(y * 0.23 + 2 * spire.a);
          const wide = spire.r * (1.25 - 0.62 * t ** 0.8 + rib + ring);
          d = smin(d, smax((hypot(px, pz) - wide) * 0.92, y - spire.top, 0.8), 1.5);
        }
        return max(d, foot - 4 - y);
      },
    },
    {
      add: false,
      k: 0.6,
      box: [x0 - r, foot + high - 7, z0 - r, x0 + r, foot + high + 3, z0 + r],
      d: (x, y, z) =>
        max(hypot(x - x0, z - z0) - r * (0.24 + 0.03 * (y - foot - high + 6)), foot + high - 6 - y),
    },
  ];
}

/** Rock that hangs round gas in the roof, down past its lowest level, so that none of it gets out. */
export function bell(
  [x0, y0, z0]: P3,
  r: number,
  top: number,
  roof: (x: number, z: number) => number,
): Piece[] {
  const wide = r + 10;
  return [
    {
      add: true,
      k: 5,
      paint: 'rock',
      box: [x0 - wide, y0 - 5, z0 - wide, x0 + wide, top + 24, z0 + wide],
      d(x, y, z) {
        // Round at the bottom, and wider the higher it goes.
        const up = max(0, y - y0);
        const turn = noise((x - x0) / 9 + x0, y / 30, (z - z0) / 9);
        const side = hypot(x - x0, z - z0) - (r + 4.4 + 2.4 * turn + 0.1 * up + 0.022 * up * up);
        const foot = y0 - 2.7 - 3.4 * max(0, noise((x - x0) / 12, y0, (z - z0) / 12));
        const d = smax(side * 0.95, foot - y, 3.5) - 0.3 * grain(x, y, z);
        return max(d, y - max(top + 6, roof(x, z) + 4));
      },
    },
    {
      add: false,
      k: 1.5,
      box: [x0 - r - 2, y0 - 7, z0 - r - 2, x0 + r + 2, top + 1, z0 + r + 2],
      d(x, y, z) {
        const off = hypot(x - x0, z - z0) + 1.1 * noise((x - x0) / 7, y0 + 9, (z - z0) / 7);
        const up = max(0, y - y0 + 1) / (top - y0 + 1);
        return max((hypot(off / r, up) - 1) * min(r, top - y0 + 1), y0 - 6 - y);
      },
    },
  ];
}

/**
 * A shelf that stands out of a wall, with round corners. Under its lip it goes back towards the wall,
 * quickly at first and then less, by `under` metres in all.
 */
export function shelf(
  edge: readonly P2[],
  {
    top,
    foot,
    under,
    own,
    much,
    round = 7,
  }: { top: number; foot: number; under: number; own: Grain; much: number; round?: number },
): Piece {
  const [xs, zs] = [edge.map(([x]) => x), edge.map(([, z]) => z)];
  const far = round + 4;
  return {
    add: true,
    k: 4,
    paint: 'rock',
    box: [min(...xs) - far, foot, min(...zs) - far, max(...xs) + far, top + 2, max(...zs) + far],
    d(x, y, z) {
      const down = max(0, top - 3 - y);
      const side = outline(edge, x, z) - round + under * (1 - Math.exp(-down / 9));
      const over = y - top - 0.3 * noise(x / 9, 242, z / 9);
      return max(smax(0.9 * side - much * own(x, y, z), over, 3), foot - y);
    },
  };
}

/** Metres to the nearest of the cracks in the floor of the third room. */
export function toCrack(x: number, z: number): number {
  let least = Infinity;
  for (const line of cracks)
    line.forEach(([bx, bz], i) => {
      const [ax, az] = line[i - 1] ?? [bx, bz];
      const [dx, dz] = [bx - ax, bz - az];
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
      least = min(least, hypot(x - ax - t * dx, z - az - t * dz));
    });
  return least;
}
/** Metres to the middle of the track that something has worn into the ooze of the last room. */
export function toTrack(ring: readonly P3[]): (x: number, z: number) => number {
  const line = curve(
    ring.map(([x, , z]) => [x, 0, z]),
    5,
  );
  const out = new Float64Array(4);
  return (x, z) => {
    nearest(line, [x, 0, z], true, out);
    return out[0] ?? 0;
  };
}
/** Metres from the middle of the straight hole. */
export const toWell = (x: number, z: number) => hypot(x - well.x, z - well.z);

import {
  BufferGeometry,
  Color,
  Euler,
  BufferAttribute,
  Matrix4,
  Quaternion,
  ShapeUtils,
  Vector2,
  Vector3,
} from 'three';
import type { Lamp } from './forge';

/**
 * How a home and what stands in it are drawn: rounded boxes, turned and bent parts, cushions and
 * cloth. Light runs smoothly over each of them, and every point knows what it is made of, for
 * `cabin-skin.ts` to draw the weave, the grain and the shine.
 */
type Triple = readonly [number, number, number];
export type Pair = readonly [number, number];

/** What a thing is made of. The numbers are those that the shader knows. */
export const made = {
  /** Nothing but its colour. */
  plain: 0,
  /** Painted and baked. */
  enamel: 1,
  metal: 2,
  wood: 3,
  cloth: 4,
  wool: 5,
  leather: 6,
  /** The planks of a floor. Their place is measured from the middle of the room. */
  deck: 7,
  /** A round rug in rings of colour, measured from its middle. */
  rug: 8,
} as const;

/** What that rug looks like on the whole. Its surface draws the rings in place of it. */
export const RUG = 0xb07048;

export interface Look {
  /** A colour, or one for each place in the frame of the part. */
  readonly tint: number | ((x: number, y: number, z: number, u: number, v: number) => number);
  readonly of?: number;
  /** 0 is dull and 1 is wet. */
  readonly gloss?: number;
  /** How much of the light gets there, for a gap or a seam. */
  readonly dim?: number | ((x: number, y: number, z: number, u: number, v: number) => number);
}

export interface Placing {
  readonly at?: Triple;
  readonly turn?: Triple;
  readonly scale?: number | Triple;
}

interface Point {
  readonly at: Triple;
  readonly out: Triple;
  /** Metres along it and across it. */
  readonly u: number;
  readonly v: number;
}

/** Light that falls in from nowhere: from above, and off the floor. */
export interface Air {
  readonly over: number;
  readonly under: number;
  /** Walls and a floor close to it, as planes. What is near them is darker. */
  readonly shut?: readonly { readonly n: Triple; readonly d: number }[];
  /** Metres within which something takes light away. */
  readonly near?: number;
}

const { abs, atan2, cos, hypot, max, min, PI, sign, sin, sqrt, tan } = Math;
export const TAU = PI * 2;

const unit = ([x, y, z]: Triple): Triple => {
  const far = hypot(x, y, z) || 1;
  return [x / far, y / far, z / far];
};
const cross = (a: Triple, b: Triple): Triple => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const minus = (a: Triple, b: Triple): Triple => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

const matrixOf = ({ at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }: Placing) =>
  new Matrix4().compose(
    new Vector3(...at),
    new Quaternion().setFromEuler(new Euler(...turn)),
    typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale),
  );

/** An outline whose corners are cut round. The third number of a corner is how far. */
export function rounded(
  corners: readonly (readonly [x: number, y: number, round?: number])[],
  steps = 3,
  closed = true,
): Pair[] {
  const count = corners.length;
  return corners.flatMap(([x, y, round = 0], i): Pair[] => {
    if (!round || (!closed && (i === 0 || i === count - 1))) return [[x, y]];
    const [px, py] = corners[(i + count - 1) % count] ?? [x, y];
    const [nx, ny] = corners[(i + 1) % count] ?? [x, y];
    const [a, b] = [hypot(px - x, py - y), hypot(nx - x, ny - y)];
    const cut = min(round, a / 2, b / 2);
    const [ax, ay] = [x + ((px - x) / a) * cut, y + ((py - y) / a) * cut];
    const [bx, by] = [x + ((nx - x) / b) * cut, y + ((ny - y) / b) * cut];
    return Array.from({ length: steps + 1 }, (_, n): Pair => {
      const t = n / steps;
      const s = 1 - t;
      return [s * s * ax + 2 * s * t * x + t * t * bx, s * s * ay + 2 * s * t * y + t * t * by];
    });
  });
}

/** A smooth line through these points. */
export function through(points: readonly Triple[], steps: number): Triple[] {
  const last = points.length - 1;
  const at = (i: number): Triple => points[max(0, min(last, i))] ?? [0, 0, 0];
  return Array.from({ length: steps + 1 }, (_, n): Triple => {
    const along = (n / steps) * last;
    const i = min(last - 1, Math.floor(along));
    const t = along - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const part = (k: 0 | 1 | 2) =>
      0.5 *
      (2 * b[k] +
        (c[k] - a[k]) * t +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
        (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
    return [part(0), part(1), part(2)];
  });
}

/** The same numbers every time for the same seed. */
export function dice(seed: number): (from?: number, to?: number) => number {
  let state = (seed * 7919 + 1) >>> 0;
  return (from = 0, to = 1) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return from + ((to - from) * ((t ^ (t >>> 14)) >>> 0)) / 4294967296;
  };
}

interface Box {
  readonly low: Triple;
  readonly high: Triple;
}

/** Cosine-weighted ways out of a surface that looks along +Z. */
const FEELS: readonly Triple[] = Array.from({ length: 18 }, (_, i) => {
  const r = sqrt((i + 0.5) / 18);
  const round = i * 2.39996;
  return [r * cos(round), r * sin(round), sqrt(1 - r * r)];
});

/** Metres along a line to the box, or Infinity. This runs millions of times. */
function meets({ low, high }: Box, from: Triple, way: Triple): number {
  let near = 0;
  let far = Infinity;
  for (let k: number = 0; k < 3; k++) {
    const axis = k as 0 | 1 | 2;
    const w = way[axis];
    const start = from[axis];
    if (w < 1e-6 && w > -1e-6) {
      if (start < low[axis] || start > high[axis]) return Infinity;
      continue;
    }
    const a = (low[axis] - start) / w;
    const b = (high[axis] - start) / w;
    if (a < b) {
      if (a > near) near = a;
      if (b < far) far = b;
    } else {
      if (b > near) near = b;
      if (a < far) far = a;
    }
    if (near >= far) return Infinity;
  }
  return far > 0 ? near : Infinity;
}

/** How many points are looked at together. */
const TOGETHER = 32;
/** The box round some of a list of points, and as far out of them as light is felt for. */
function around(places: readonly number[], from: number, to: number): Box {
  const low: [number, number, number] = [Infinity, Infinity, Infinity];
  const high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = from; i < to; i += 3)
    for (const k of [0, 1, 2] as const) {
      low[k] = min(low[k], (places[i + k] ?? 0) - 0.013);
      high[k] = max(high[k], (places[i + k] ?? 0) + 0.013);
    }
  return { low, high };
}
const touches = (one: Box, other: Box, by: number): boolean =>
  one.low[0] - by <= other.high[0] &&
  one.high[0] + by >= other.low[0] &&
  one.low[1] - by <= other.high[1] &&
  one.high[1] + by >= other.low[1] &&
  one.low[2] - by <= other.high[2] &&
  one.high[2] + by >= other.low[2];

export class Joiner {
  private readonly places: number[] = [];
  private readonly ways: number[] = [];
  private readonly tints: number[] = [];
  private readonly skins: number[] = [];
  private readonly faces: number[] = [];
  /** Whatever is large enough to keep light from the rest. */
  private readonly bulk: Box[] = [];
  private frame = new Matrix4();
  private readonly spot = new Vector3();
  private readonly paint = new Color();

  get triangles(): number {
    return this.faces.length / 3;
  }

  /** Everything that `make` adds is moved as one. */
  group(placing: Placing, make: () => void): this {
    const { frame } = this;
    this.frame = frame.clone().multiply(matrixOf(placing));
    make();
    this.frame = frame;
    return this;
  }

  /** Points of one part and the faces between them, painted and put in their place. */
  private put(
    points: readonly Point[],
    faces: readonly number[],
    look: Look,
    placing: Placing = {},
  ): this {
    const { spot, paint, places, ways, tints, skins } = this;
    const whole = this.frame.clone().multiply(matrixOf(placing));
    const turn = whole.clone().invert().transpose();
    const first = places.length / 3;
    const { tint, of = made.plain, gloss = 0, dim = 1 } = look;
    if (typeof tint === 'number') paint.set(tint);
    for (const { at, out, u, v } of points) {
      if (typeof tint !== 'number') paint.set(tint(...at, u, v));
      const lit = typeof dim === 'number' ? dim : dim(...at, u, v);
      tints.push(paint.r * lit, paint.g * lit, paint.b * lit);
      spot.set(...at).applyMatrix4(whole);
      places.push(spot.x, spot.y, spot.z);
      spot.set(...out).transformDirection(turn);
      ways.push(spot.x, spot.y, spot.z);
      skins.push(of, u, v, gloss);
    }
    const mirrored = whole.determinant() < 0;
    for (let i = 0; i < faces.length; i += 3) {
      const [a, b, c] = [faces[i] ?? 0, faces[i + 1] ?? 0, faces[i + 2] ?? 0];
      this.faces.push(first + a, first + (mirrored ? c : b), first + (mirrored ? b : c));
    }
    return this;
  }

  /** It keeps light from what is behind it. Only for what stands square, and is not hollow. */
  private stands(half: Triple, placing: Placing): void {
    if (min(...half) < 0.012 || max(...half) < 0.05) return;
    const whole = this.frame.clone().multiply(matrixOf(placing));
    const e = whole.elements;
    // Turned out of the square, a box would shade more than it is.
    const reach = [0, 1, 2].map((k) =>
      [0, 1, 2].reduce((sum, c) => sum + abs(e[c * 4 + k] ?? 0) * (half[c] ?? 0), 0),
    );
    const real = [0, 1, 2].map((c) => hypot(e[c * 4] ?? 0, e[c * 4 + 1] ?? 0, e[c * 4 + 2] ?? 0));
    const own = real.reduce((product, size, c) => product * size * (half[c] ?? 0), 1);
    if ((reach[0] ?? 0) * (reach[1] ?? 0) * (reach[2] ?? 0) > own * 1.5) return;
    const [x, y, z] = [e[12], e[13], e[14]];
    const [rx = 0, ry = 0, rz = 0] = reach.map((r) => r * 0.96);
    this.bulk.push({ low: [x - rx, y - ry, z - rz], high: [x + rx, y + ry, z + rz] });
  }

  /** Something that is drawn elsewhere, but keeps light from this all the same. */
  behind(low: Triple, high: Triple): this {
    this.bulk.push({ low, high });
    return this;
  }

  /**
   * A box whose edges are worn round by `edge`. `cells` cuts its sides up along X, Y and Z, so that
   * light can fade over them. `bare` names sides that nobody ever sees, such as `-y`.
   */
  block(
    look: Look,
    size: Triple,
    placing: Placing & { edge?: number; steps?: number; cells?: Triple; bare?: string } = {},
  ): this {
    const half: Triple = [size[0] / 2, size[1] / 2, size[2] / 2];
    const { edge = 0.006, steps = 1, cells = [1, 1, 1], bare = '' } = placing;
    const r = min(edge, min(...half) * 0.95);
    const points: Point[] = [];
    const faces: number[] = [];
    // With the grain along the longest side.
    const long = half.indexOf(max(...half));
    /** Places over one side, and how far round the edge each of them is. */
    const line = (k: 0 | 1 | 2): readonly (readonly [number, number])[] => {
      const core = half[k] - r;
      const flat = Array.from(
        { length: cells[k] + 1 },
        (_, i) => -core + (2 * core * i) / cells[k],
      );
      if (!r) return flat.map((at) => [at, 0] as const);
      const bend = Array.from({ length: steps }, (_, i) => tan(((i + 1) / steps) * (PI / 4)));
      return [
        ...[...bend].reverse().map((over) => [-core, -over] as const),
        ...flat.map((at) => [at, 0] as const),
        ...bend.map((over) => [core, over] as const),
      ];
    };
    for (const n of [0, 1, 2] as const)
      for (const side of [-1, 1]) {
        if (bare.includes(`${side < 0 ? '-' : '+'}${'xyz'[n] ?? ''}`)) continue;
        const [a, b] = [((n + 1) % 3) as 0 | 1 | 2, ((n + 2) % 3) as 0 | 1 | 2];
        const [across, up] = [line(a), line(b)];
        const first = points.length;
        for (const [q, over] of up)
          for (const [p, beside] of across) {
            const out = [0, 0, 0];
            [out[n], out[a], out[b]] = [side, beside, over];
            const way = unit([out[0] ?? 0, out[1] ?? 0, out[2] ?? 0]);
            const at = [0, 0, 0];
            [at[n], at[a], at[b]] = [side * (half[n] - r), p, q];
            const place: Triple = [
              (at[0] ?? 0) + way[0] * r,
              (at[1] ?? 0) + way[1] * r,
              (at[2] ?? 0) + way[2] * r,
            ];
            const other = a === long ? b : a;
            const [u, v] = n === long ? [place[a] * 0.2, place[b]] : [place[long], place[other]];
            points.push({ at: place, out: way, u: u ?? 0, v: v + n * 0.37 });
          }
        const wide = across.length;
        for (let j = 0; j + 1 < up.length; j++)
          for (let i = 0; i + 1 < wide; i++) {
            const at = first + j * wide + i;
            if (side > 0) faces.push(at, at + 1, at + wide, at + 1, at + wide + 1, at + wide);
            else faces.push(at, at + wide, at + 1, at + 1, at + wide, at + wide + 1);
          }
      }
    this.stands(half, placing);
    return this.put(points, faces, look, placing);
  }

  /**
   * Turned about the upright. The outline runs up the outside, from the foot to the top, as
   * [out, up], and may come back down on the inside. Corners sharper than about 40 degrees stay.
   */
  turned(
    look: Look,
    outline: readonly Pair[],
    placing: Placing & {
      sides?: number;
      from?: number;
      to?: number;
      solid?: boolean;
      uv?: (at: Triple) => Pair;
    } = {},
  ): this {
    const { sides = 24, from = 0, to = TAU, solid = false, uv } = placing;
    const points: Point[] = [];
    const faces: number[] = [];
    const { rings, gone } = ringsOf(outline);
    const wide = sides + 1;
    for (const { at, out, along } of rings)
      for (let i = 0; i <= sides; i++) {
        const round = from + ((to - from) * i) / sides;
        const [c, s] = [cos(round), sin(round)];
        const place: Triple = [at[0] * c, at[1], at[0] * s];
        const [u, v] = uv?.(place) ?? [round * max(0.02, at[0]), along];
        points.push({ at: place, out: [out[0] * c, out[1], out[0] * s], u, v });
      }
    for (let row = 0; row + 1 < rings.length; row++) {
      if (gone.has(row)) continue;
      const [low, high] = [rings[row]?.at[0] ?? 0, rings[row + 1]?.at[0] ?? 0];
      for (let i = 0; i < sides; i++) {
        const a = row * wide + i;
        if (high > 1e-6) faces.push(a, a + wide, a + wide + 1);
        if (low > 1e-6) faces.push(a, a + wide + 1, a + 1);
      }
    }
    if (solid) {
      const reach = max(...outline.map(([r]) => r)) * 0.68;
      const ys = outline.map(([, y]) => y);
      const [foot, top] = [min(...ys), max(...ys)];
      const { at = [0, 0, 0], ...rest } = placing;
      this.stands([reach, (top - foot) / 2, reach], {
        ...rest,
        at: [at[0], at[1] + (foot + top) / 2, at[2]],
      });
    }
    return this.put(points, faces, look, placing);
  }

  /** Round and along a line, as thick as `half` says. Its ends are closed. */
  tube(
    look: Look,
    line: readonly Triple[],
    half: number | ((along: number) => number),
    placing: Placing & { sides?: number; open?: boolean; ring?: boolean } = {},
  ): this {
    const { sides = 10, open = false, ring = false } = placing;
    const last = line.length - 1;
    const points: Point[] = [];
    const faces: number[] = [];
    let beside: Triple = [1, 0, 0];
    let along = 0;
    const thick = (t: number) => (typeof half === 'number' ? half : half(t));
    line.forEach((at, n) => {
      const before = ring && n === 0 ? line[last - 1] : line[max(0, n - 1)];
      const after = ring && n === last ? line[1] : line[min(last, n + 1)];
      const way = unit(minus(after ?? at, before ?? at));
      if (n === 0) beside = abs(way[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0];
      else along += hypot(...minus(at, line[n - 1] ?? at));
      const off = beside[0] * way[0] + beside[1] * way[1] + beside[2] * way[2];
      beside = unit([beside[0] - way[0] * off, beside[1] - way[1] * off, beside[2] - way[2] * off]);
      const over = cross(way, beside);
      const r = thick(n / last);
      for (let i = 0; i <= sides; i++) {
        const round = (i / sides) * TAU;
        const [c, s] = [cos(round), sin(round)];
        const out: Triple = [
          beside[0] * c + over[0] * s,
          beside[1] * c + over[1] * s,
          beside[2] * c + over[2] * s,
        ];
        points.push({
          at: [at[0] + out[0] * r, at[1] + out[1] * r, at[2] + out[2] * r],
          out,
          u: along,
          v: round * r,
        });
      }
      if (n === last) return;
      const first = n * (sides + 1);
      for (let i = 0; i < sides; i++) {
        const [a, b] = [first + i, first + i + sides + 1];
        faces.push(a, a + 1, b, a + 1, b + 1, b);
      }
    });
    if (!open && !ring)
      for (const end of [0, last]) {
        const at = line[end];
        const next = line[end ? last - 1 : 1];
        if (!at || !next || thick(end / last) < 1e-4) continue;
        const out = unit(minus(at, next));
        const tip = points.length;
        points.push({ at, out, u: 0, v: 0 });
        for (let i = 0; i <= sides; i++) {
          const rim = points[end * (sides + 1) + i];
          if (rim) points.push({ ...rim, out });
        }
        for (let i = 0; i < sides; i++)
          if (end) faces.push(tip, tip + 1 + i, tip + 2 + i);
          else faces.push(tip, tip + 2 + i, tip + 1 + i);
      }
    return this.put(points, faces, look, placing);
  }

  /**
   * A board cut to an outline, drawn from the side as [x, y] against the clock, and `deep` along Z
   * about its middle. Its rims are broken by `edge`.
   */
  board(
    look: Look,
    outline: readonly Pair[],
    deep: number,
    placing: Placing & { edge?: number } = {},
  ): this {
    const { edge = 0.004 } = placing;
    const points: Point[] = [];
    const faces: number[] = [];
    const count = outline.length;
    const wayOf = (i: number): Pair => {
      const [a, b] = [outline[(i + count) % count], outline[(i + 1 + count) % count]];
      const [dx, dy] = [(b?.[0] ?? 0) - (a?.[0] ?? 0), (b?.[1] ?? 0) - (a?.[1] ?? 0)];
      const far = hypot(dx, dy) || 1;
      return [dy / far, -dx / far];
    };
    const inner = outline.map(([x, y], i): Pair => {
      const [p, q] = [wayOf(i - 1), wayOf(i)];
      const both = 1 + p[0] * q[0] + p[1] * q[1];
      const by = min(3, 1 / max(0.2, both));
      return [x - (p[0] + q[0]) * edge * by, y - (p[1] + q[1]) * edge * by];
    });
    const h = deep / 2;
    let along = 0;
    outline.forEach((at, i) => {
      const next = outline[(i + 1) % count] ?? at;
      const n = wayOf(i);
      // Gentle bends are smooth.
      const meet = (m: Pair): Pair => {
        if (m[0] * n[0] + m[1] * n[1] < 0.77) return n;
        const far = hypot(m[0] + n[0], m[1] + n[1]);
        return [(m[0] + n[0]) / far, (m[1] + n[1]) / far];
      };
      const [start, end] = [meet(wayOf(i - 1)), meet(wayOf(i + 1))];
      const [ia, ib] = [inner[i] ?? at, inner[(i + 1) % count] ?? next];
      const long = hypot(next[0] - at[0], next[1] - at[1]);
      const first = points.length;
      for (const [z, lean] of [
        [-h, -1],
        [-h + edge, 0],
        [h - edge, 0],
        [h, 1],
      ] as const)
        for (const [p, inside, m, far] of [
          [at, ia, start, 0],
          [next, ib, end, long],
        ] as const) {
          const [x, y] = lean ? inside : p;
          const out = lean
            ? unit([m[0] * 0.7, m[1] * 0.7, lean * 0.7])
            : ([m[0], m[1], 0] as const);
          points.push({ at: [x, y, z], out, u: along + far, v: z });
        }
      along += long;
      for (let row = 0; row < 3; row++) {
        const a = first + row * 2;
        faces.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    });
    const cap = ShapeUtils.triangulateShape(
      inner.map(([x, y]) => new Vector2(x, y)),
      [],
    );
    const tall = max(...outline.map(([, y]) => y)) - min(...outline.map(([, y]) => y));
    const wide = max(...outline.map(([x]) => x)) - min(...outline.map(([x]) => x));
    for (const side of [-1, 1]) {
      const first = points.length;
      for (const [x, y] of inner)
        points.push({
          at: [x, y, side * h],
          out: [0, 0, side],
          ...(tall > wide ? { u: y, v: x } : { u: x, v: y }),
        });
      for (const [a = 0, b = 0, c = 0] of cap)
        if (side > 0) faces.push(first + a, first + b, first + c);
        else faces.push(first + a, first + c, first + b);
    }
    return this.put(points, faces, look, placing);
  }

  /**
   * Something stuffed. `full` is 2 for a ball and 8 for nearly a box, and `shape` may push any point
   * of it somewhere else, as a head or an elbow has done.
   */
  cushion(
    look: Look,
    size: Triple,
    placing: Placing & {
      full?: number;
      steps?: number;
      shape?: (at: Triple) => Triple;
      bare?: string;
    } = {},
  ): this {
    const { full = 5, steps = 6, shape = (at: Triple) => at, bare = '' } = placing;
    const half: Triple = [size[0] / 2, size[1] / 2, size[2] / 2];
    const at = (x: number, y: number, z: number): Triple => {
      const far = (abs(x) ** full + abs(y) ** full + abs(z) ** full) ** (-1 / full);
      return shape([x * far * half[0], y * far * half[1], z * far * half[2]]);
    };
    const points: Point[] = [];
    const faces: number[] = [];
    for (const n of [0, 1, 2] as const)
      for (const side of [-1, 1]) {
        if (bare.includes(`${side < 0 ? '-' : '+'}${'xyz'[n] ?? ''}`)) continue;
        const [a, b] = [(n + 1) % 3, (n + 2) % 3];
        const spot = (p: number, q: number): Triple => {
          const d = [0, 0, 0];
          [d[n], d[a], d[b]] = [side, p, q];
          return at(d[0] ?? 0, d[1] ?? 0, d[2] ?? 0);
        };
        const first = points.length;
        for (let j = 0; j <= steps; j++)
          for (let i = 0; i <= steps; i++) {
            // Closer together near the rim, where it bends.
            const [p, q] = [i, j].map((k) => sin(((k / steps) * 2 - 1) * (PI / 2)) * 0.999) as [
              number,
              number,
            ];
            const e = 0.02;
            const out = unit(
              cross(minus(spot(p + e, q), spot(p - e, q)), minus(spot(p, q + e), spot(p, q - e))),
            );
            const place = spot(p, q);
            const [u, v] = [p * half[a as 0 | 1 | 2], q * half[b as 0 | 1 | 2]];
            const s = side > 0 ? 1 : -1;
            points.push({ at: place, out: [out[0] * s, out[1] * s, out[2] * s], u, v });
          }
        const wide = steps + 1;
        for (let j = 0; j < steps; j++)
          for (let i = 0; i < steps; i++) {
            const k = first + j * wide + i;
            if (side > 0) faces.push(k, k + 1, k + wide, k + 1, k + wide + 1, k + wide);
            else faces.push(k, k + wide, k + 1, k + 1, k + wide, k + wide + 1);
          }
      }
    this.stands([half[0] * 0.9, half[1] * 0.9, half[2] * 0.9], placing);
    return this.put(points, faces, look, placing);
  }

  /**
   * A surface with a line of points at each of `us` and `vs`. It is seen from where u runs to the
   * right and v runs up, and from behind as well if it is `both`. `size` is how many metres a step of
   * one is each way, unless `uv` says for each point where it is.
   */
  sheet(
    look: Look,
    at: (u: number, v: number) => Triple,
    us: number | readonly number[],
    vs: number | readonly number[],
    placing: Placing & {
      size?: Pair;
      both?: boolean;
      uv?: (at: Triple, u: number, v: number) => Pair;
    } = {},
  ): this {
    const { size = [1, 1], both = false, uv } = placing;
    const [across, up] = [us, vs].map((lines) =>
      typeof lines === 'number' ? Array.from({ length: lines + 1 }, (_, i) => i / lines) : lines,
    ) as [readonly number[], readonly number[]];
    const points: Point[] = [];
    const faces: number[] = [];
    const wide = across.length;
    /** Half a step to each side, and none past the rim. */
    const beside = (lines: readonly number[], i: number): Pair => {
      const here = lines[i] ?? 0;
      const [a, b] = [here - (lines[i - 1] ?? here), (lines[i + 1] ?? here) - here];
      return [here - a * 0.02, here + b * 0.02];
    };
    for (const face of both ? [1, -1] : [1]) {
      const first = points.length;
      for (const [j, v] of up.entries())
        for (const [i, u] of across.entries()) {
          const [u0, u1] = beside(across, i);
          const [v0, v1] = beside(up, j);
          const place = at(u, v);
          // Each side by itself, because one may be far shorter than the other.
          const way = (a: Triple, b: Triple): Triple => {
            const [before, after] = [unit(minus(place, a)), unit(minus(b, place))];
            return [before[0] + after[0], before[1] + after[1], before[2] + after[2]];
          };
          const [x, y, z] = unit(cross(way(at(u0, v), at(u1, v)), way(at(u, v0), at(u, v1))));
          const [p, q] = uv?.(place, u, v) ?? [u * size[0], v * size[1]];
          points.push({ at: place, out: [x * face, y * face, z * face], u: p, v: q });
        }
      for (let j = 0; j + 1 < up.length; j++)
        for (let i = 0; i + 1 < wide; i++) {
          const k = first + j * wide + i;
          if (face > 0) faces.push(k, k + 1, k + wide, k + 1, k + wide + 1, k + wide);
          else faces.push(k, k + wide, k + 1, k + 1, k + wide, k + wide + 1);
        }
    }
    return this.put(points, faces, look, placing);
  }

  /** Flat sides with hard edges between them, each drawn against the clock. */
  facets(look: Look, sides: readonly (readonly Triple[])[], placing: Placing = {}): this {
    const points: Point[] = [];
    const faces: number[] = [];
    for (const side of sides) {
      const [a, b, c] = side;
      if (!a || !b || !c) continue;
      const out = unit(cross(minus(b, a), minus(c, a)));
      const first = points.length;
      for (const at of side) points.push({ at, out, u: at[1], v: at[0] + at[2] });
      for (let i = 2; i < side.length; i++) faces.push(first, first + i - 1, first + i);
    }
    return this.put(points, faces, look, placing);
  }

  /** A screw with a slot, whose head looks along +Y of its placing. */
  screw(look: Look, size: number, placing: Placing = {}): this {
    const slot = { ...look, tint: 0x1c2024, gloss: 0 };
    return this.group(placing, () => {
      this.turned(
        look,
        [
          [size, 0],
          [size * 0.76, size * 0.46],
          [0, size * 0.5],
        ],
        { sides: 6 },
      );
      this.sheet(
        slot,
        (u, v) => [(u - 0.5) * size * 1.4, size * 0.52, (0.5 - v) * size * 0.26],
        1,
        1,
      );
    });
  }

  /**
   * Bakes it: `lamps` and the `air` go into the colours, less what the parts keep from each other.
   * So a warm room costs one draw and no live lights.
   */
  bake(lamps: readonly Lamp[], air: Air): BufferGeometry {
    const { places, ways, tints, skins, faces, bulk } = this;
    const near = air.near ?? 0.45;
    const [over, under] = [new Color(air.over), new Color(air.under)];
    const lights = lamps.map((lamp) => ({ ...lamp, tint: new Color(lamp.colour) }));
    const lit = new Float32Array(places.length);
    const walls = air.shut ?? [];
    // Points that follow on each other lie close together, so what can matter to them is found once.
    let beside: readonly Box[] = [];
    let between: readonly (readonly Box[])[] = [];
    for (let i = 0; i < places.length; i += 3) {
      if (i % (TOGETHER * 3) === 0) {
        const all = around(places, i, min(places.length, i + TOGETHER * 3));
        beside = bulk.filter((box) => touches(box, all, near));
        between = lamps.map(({ at: [x, y, z] }) => {
          const { low, high } = all;
          const way: Box = {
            low: [min(low[0], x), min(low[1], y), min(low[2], z)],
            high: [max(high[0], x), max(high[1], y), max(high[2], z)],
          };
          return bulk.filter((box) => touches(box, way, 0));
        });
      }
      const n: Triple = [ways[i] ?? 0, ways[i + 1] ?? 0, ways[i + 2] ?? 0];
      const at: Triple = [
        (places[i] ?? 0) + n[0] * 0.012,
        (places[i + 1] ?? 0) + n[1] * 0.012,
        (places[i + 2] ?? 0) + n[2] * 0.012,
      ];
      const close = beside.filter(
        ({ low, high }) =>
          low[0] - near < at[0] &&
          high[0] + near > at[0] &&
          low[1] - near < at[1] &&
          high[1] + near > at[1] &&
          low[2] - near < at[2] &&
          high[2] + near > at[2],
      );
      const shut = walls.filter(({ n: w, d }) => {
        const gap = w[0] * at[0] + w[1] * at[1] + w[2] * at[2] - d;
        return gap > 0 && gap < near;
      });
      let open = 1;
      if (close.length || shut.length) {
        const side = unit(abs(n[1]) < 0.9 ? cross([0, 1, 0], n) : cross([1, 0, 0], n));
        const up = cross(n, side);
        for (const feel of FEELS) {
          const x = feel[0];
          const y = feel[1];
          const z = feel[2];
          const way: Triple = [
            side[0] * x + up[0] * y + n[0] * z,
            side[1] * x + up[1] * y + n[1] * z,
            side[2] * x + up[2] * y + n[2] * z,
          ];
          let far = near;
          for (const box of close) far = min(far, meets(box, at, way));
          for (const { n: w, d } of shut) {
            const toward = w[0] * way[0] + w[1] * way[1] + w[2] * way[2];
            // Whatever stands against a wall is no darker for the wall itself.
            if (toward < -1e-3)
              far = min(far, max(0.06, (w[0] * at[0] + w[1] * at[1] + w[2] * at[2] - d) / -toward));
          }
          if (far < near) open -= (0.92 * (1 - far / near) ** 1.2) / FEELS.length;
        }
      }
      const sky = 0.5 + 0.5 * n[1];
      let r = (over.r * sky + under.r * (1 - sky)) * open;
      let g = (over.g * sky + under.g * (1 - sky)) * open;
      let b = (over.b * sky + under.b * (1 - sky)) * open;
      for (let which = 0; which < lights.length; which++) {
        const lamp = lights[which];
        if (!lamp) continue;
        const { at: from, tint, power, reach } = lamp;
        const x = from[0] - at[0];
        const y = from[1] - at[1];
        const z = from[2] - at[2];
        const far = sqrt(x * x + y * y + z * z) || 1e-4;
        // Small rooms are full of light that has been round a corner.
        const facing = 0.5 + (0.5 * (x * n[0] + y * n[1] + z * n[2])) / far;
        let amount = (power * facing * facing) / (1 + (far / reach) ** 2);
        if (amount < 0.004) continue;
        const way: Triple = [x / far, y / far, z / far];
        if (between[which]?.some((box) => meets(box, at, way) < far - 0.05)) amount *= 0.3;
        amount *= 0.35 + 0.65 * open;
        r += tint.r * amount;
        g += tint.g * amount;
        b += tint.b * amount;
      }
      lit[i] = (tints[i] ?? 0) * r;
      lit[i + 1] = (tints[i + 1] ?? 0) * g;
      lit[i + 2] = (tints[i + 2] ?? 0) * b;
    }
    const geometry = new BufferGeometry();
    for (const [name, from, each] of [
      ['position', places, 3],
      ['normal', ways, 3],
      ['color', lit, 3],
      ['skin', skins, 4],
    ] as const) {
      const all = new Float32Array(faces.length * each);
      let to = 0;
      for (const corner of faces)
        for (let k = corner * each; k < (corner + 1) * each; k++) all[to++] = from[k] ?? 0;
      geometry.setAttribute(name, new BufferAttribute(all, each));
    }
    geometry.computeBoundingSphere();
    return geometry;
  }
}

interface Ring {
  readonly at: Pair;
  readonly out: Pair;
  readonly along: number;
}
/** Where an outline has a real corner, its point is there twice. The step between the two is `gone`. */
function ringsOf(outline: readonly Pair[]): { rings: Ring[]; gone: Set<number> } {
  const ways = outline.slice(1).map((to, i): Pair => {
    const from = outline[i] ?? to;
    const [dr, dy] = [to[0] - from[0], to[1] - from[1]];
    const far = hypot(dr, dy) || 1;
    return [dy / far, -dr / far];
  });
  const rings: Ring[] = [];
  const gone = new Set<number>();
  let along = 0;
  outline.forEach((at, i) => {
    const [before, after] = [ways[i - 1], ways[i]];
    if (i) along += hypot(at[0] - (outline[i - 1]?.[0] ?? 0), at[1] - (outline[i - 1]?.[1] ?? 0));
    const put = (out: Pair) => rings.push({ at, out, along });
    if (!before || !after) put(before ?? after ?? [1, 0]);
    else if (before[0] * after[0] + before[1] * after[1] > 0.76) {
      const both: Pair = [before[0] + after[0], before[1] + after[1]];
      const far = hypot(...both);
      put([both[0] / far, both[1] / far]);
    } else {
      put(before);
      gone.add(rings.length - 1);
      put(after);
    }
  });
  return { rings, gone };
}

/** How far round and how high a place is, for a colour that goes by it. */
export const round = (x: number, z: number) => atan2(z, x);
/** Pulls a number towards nothing or towards one, smoothly. */
export const ease = (x: number) => {
  const t = max(0, min(1, x));
  return t * t * (3 - 2 * t);
};
export const swell = (x: number, power: number) => sign(x) * abs(x) ** power;

import {
  BufferGeometry,
  Euler,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  Uint32BufferAttribute,
  Vector3,
} from 'three';

/**
 * How everything that is gathered gets its shape. Stone is a lump cut down by planes and worn at
 * the edges, a crystal has true flat faces with a fine bevel, and what grew is drawn along curves.
 * Neighbouring faces share their points, so light runs over a shape without steps, and a bevel is
 * all that a hard edge needs.
 */
export type Triple = readonly [number, number, number];
/** Linear red, green and blue, and how much it is like glass: 0 is stone, 0.4 a leaf, 1 a crystal. */
export type Shade = readonly [number, number, number, number];

const { abs, cos, hypot, max, min, PI, pow, sin, sqrt } = Math;
export const TAU = PI * 2;
/** Turns by this much, one after another, never line up. */
export const TURN = 2.39996;

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (n: number, low = 0, high = 1) => min(high, max(low, n));
export function smooth(n: number, from: number, to: number): number {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
}

const linear = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
export const shade = (tint: number, gloss = 0): Shade => [
  linear[(tint >> 16) & 255] ?? 0,
  linear[(tint >> 8) & 255] ?? 0,
  linear[tint & 255] ?? 0,
  gloss,
];
export function blend(a: Shade, b: Shade, t: number): Shade {
  const k = clamp(t);
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)];
}
export const dim = ([r, g, b, gloss]: Shade, by: number): Shade => [r * by, g * by, b * by, gloss];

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

function lot(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) & 0xffff) / 0xffff;
}
/** Soft lumps, one to a unit, from -0.5 to 0.5. */
export function lumps(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [x - i, y - j, z - k];
  const [a, b, c] = [u * u * (3 - 2 * u), v * v * (3 - 2 * v), w * w * (3 - 2 * w)];
  const row = (dj: number, dk: number) =>
    lerp(lot(i, j + dj, k + dk), lot(i + 1, j + dj, k + dk), a);
  return lerp(lerp(row(0, 0), row(1, 0), b), lerp(row(0, 1), row(1, 1), b), c) - 0.5;
}

/** Evenly spread points on a ball and the triangles between them, made once for each fineness. */
interface Ball {
  readonly points: Float32Array;
  readonly faces: readonly number[];
}
const balls = new Map<number, Ball>();
function ball(detail: number): Ball {
  const known = balls.get(detail);
  if (known) return known;
  const g = (1 + sqrt(5)) / 2;
  const points: number[] = [];
  const put = (x: number, y: number, z: number) => {
    const far = hypot(x, y, z);
    points.push(x / far, y / far, z / far);
    return points.length / 3 - 1;
  };
  for (const [x, y, z] of [
    ...([[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0]] as const), // prettier-ignore
    ...([[0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g]] as const), // prettier-ignore
    ...([[g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]] as const), // prettier-ignore
  ] as const)
    put(x, y, z);
  // prettier-ignore
  let faces = [
    0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
    3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
  ];
  for (let n = 0; n < detail; n++) {
    const middles = new Map<number, number>();
    const between = (a: number, b: number) => {
      const key = min(a, b) * 65536 + max(a, b);
      let at = middles.get(key);
      if (at === undefined) {
        const part = (axis: number) => (points[a * 3 + axis] ?? 0) + (points[b * 3 + axis] ?? 0);
        middles.set(key, (at = put(part(0), part(1), part(2))));
      }
      return at;
    };
    const next: number[] = [];
    for (let i = 0; i < faces.length; i += 3) {
      const [a = 0, b = 0, c = 0] = faces.slice(i, i + 3);
      const [ab, bc, ca] = [between(a, b), between(b, c), between(c, a)];
      next.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
    }
    faces = next;
  }
  const made = { points: Float32Array.from(points), faces };
  balls.set(detail, made);
  return made;
}

/** Where a part goes. It is turned about its own origin first. */
export interface Placing {
  readonly at?: Triple;
  readonly turn?: Triple;
  readonly scale?: number | Triple;
}
/** What is known of a point when it is painted. */
export interface Spot {
  /** In the frame of the part, before it is placed. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** How far along the part, and across it or round it, from 0 to 1. */
  readonly u: number;
  readonly v: number;
  /** 1 faces the sky once it is placed, and -1 the ground. */
  readonly up: number;
  /** Below nothing where the surface dips, and above it where it stands out. About -1 to 1. */
  readonly rise: number;
}
export type Paint = Shade | ((spot: Spot) => Shade);

/** Everything behind it is there and everything before it is cut away. */
interface Plane {
  readonly n: Triple;
  readonly d: number;
}
const dot = (a: Triple, b: Triple) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Triple, b: Triple): Triple => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Triple): Triple => {
  const far = hypot(...a) || 1;
  return [a[0] / far, a[1] / far, a[2] / far];
};
/** A plane that faces `round` radians about the upright and `rise` radians up from level. */
export const facing = (round: number, rise: number, d: number): Plane => ({
  n: [cos(round) * cos(rise), sin(rise), sin(round) * cos(rise)],
  d,
});

/** Turned by `spin` about the upright, and then tipped over by `lean` towards `round`. */
export function tipped(round: number, lean: number, spin = 0): Triple {
  const over = new Quaternion().setFromAxisAngle(new Vector3(sin(round), 0, -cos(round)), lean);
  over.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), spin));
  const { x, y, z } = new Euler().setFromQuaternion(over);
  return [x, y, z];
}

interface Corner {
  readonly at: Triple;
  /** The plane that made the side that starts here. */
  side: number;
}
/** What the other planes leave of one of them. `drawn` is how far each of them is moved inwards. */
function faceOf(planes: readonly Plane[], i: number, drawn: (j: number) => number): Corner[] {
  const own = planes[i];
  if (!own) return [];
  const { n, d } = own;
  const u = unit(abs(n[1]) < 0.9 ? cross([0, 1, 0], n) : cross([1, 0, 0], n));
  const v = cross(n, u);
  const far = 50;
  let loop: Corner[] = [
    [-far, -far],
    [far, -far],
    [far, far],
    [-far, far],
  ].map(([a = 0, b = 0]) => ({
    at: [
      n[0] * d + u[0] * a + v[0] * b,
      n[1] * d + u[1] * a + v[1] * b,
      n[2] * d + u[2] * a + v[2] * b,
    ],
    side: -1,
  }));
  for (const [j, plane] of planes.entries()) {
    if (j === i || !loop.length) continue;
    const edge = plane.d - drawn(j);
    const next: Corner[] = [];
    loop.forEach((here, k) => {
      const there = loop[(k + 1) % loop.length] ?? here;
      const [a, b] = [dot(plane.n, here.at) - edge, dot(plane.n, there.at) - edge];
      if (a <= 0) next.push(here);
      if (a <= 0 === b <= 0) return;
      const t = a / (a - b);
      const at: Triple = [
        lerp(here.at[0], there.at[0], t),
        lerp(here.at[1], there.at[1], t),
        lerp(here.at[2], there.at[2], t),
      ];
      // Going out, the new side starts here. Coming back in, the old one goes on.
      next.push({ at, side: a <= 0 ? j : here.side });
    });
    loop = next;
  }
  return loop;
}

export interface RockLook extends Placing {
  /** Half of it to each side, or all of them the same. */
  readonly size: number | Triple;
  readonly seed: number;
  /** How many flat breaks it has. None is a cushion or a drop. */
  readonly cuts?: number;
  /** How sharp the edges between them are. 6 is a pebble and 30 a fresh break. */
  readonly edge?: number;
  /** How deep the broad lumps and the small ones are, as a share of its size. */
  readonly lump?: number;
  readonly rough?: number;
  /** 2 is enough for a pebble, and 4 for something to stand in front of. */
  readonly detail?: number;
  /** Pressed flat below this height, in its own frame, because nobody sees that side. */
  readonly foot?: number;
}

export interface CrystalLook extends Placing {
  readonly half: number;
  readonly tall: number;
  readonly seed: number;
  readonly sides?: number;
  /** How steep the faces of its point are, in radians. */
  readonly point?: number;
  /** Broken straight across instead of coming to a point. */
  readonly snapped?: boolean;
  /** Pressed flat from front to back. */
  readonly flat?: number;
  readonly bevel?: number;
}

export interface LeafLook {
  /** The way across it where it starts. It is kept as square to its run as can be. */
  readonly side: Triple;
  readonly width: (along: number) => number;
  /** How far its edges come up, as a share of half its width. Below nothing they hang. */
  readonly cup?: number | ((along: number) => number);
  /** Waves along its edge: how many, and how high as a share of half its width. */
  readonly ripple?: readonly [count: number, high: number];
  readonly across?: number;
  readonly phase?: number;
}

/** A smooth line through these points, in this many steps. */
export function curve(points: readonly Triple[], steps: number): Triple[] {
  const last = points.length - 1;
  const at = (i: number): Triple => points[clamp(i, 0, last)] ?? [0, 0, 0];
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

export class Carver {
  private readonly points: number[] = [];
  private readonly tints: number[] = [];
  private readonly faces: number[] = [];
  /** For the part being made: how far along and across each point is, and how it stands out. */
  private marks: number[] = [];
  private from = 0;
  private fromFace = 0;
  private frame = new Matrix4();
  private readonly spot = new Vector3();

  /** Everything that `make` adds is moved as one. */
  group(placing: Placing, make: () => void): this {
    const { frame } = this;
    this.frame = frame.clone().multiply(matrixOf(placing));
    make();
    this.frame = frame;
    return this;
  }

  /** One point of the part being made. */
  point(x: number, y: number, z: number, u = 0, v = 0, rise = 0): number {
    this.points.push(x, y, z);
    this.marks.push(u, v, rise);
    return this.points.length / 3 - 1;
  }
  face(a: number, b: number, c: number): void {
    this.faces.push(a, b, c);
  }
  /** Rows of points, each `wide` long, one after another from `first`. */
  weave(first: number, rows: number, wide: number): void {
    for (let row = 0; row + 1 < rows; row++)
      for (let i = 0; i + 1 < wide; i++) {
        const a = first + row * wide + i;
        this.faces.push(a, a + wide, a + 1, a + 1, a + wide, a + wide + 1);
      }
  }
  /** The same with rings, one below or beyond the other. */
  private round(first: number, rings: number, sides: number): void {
    for (let row = 0; row + 1 < rings; row++)
      for (let i = 0; i < sides; i++) {
        const [a, b] = [first + row * sides + i, first + row * sides + ((i + 1) % sides)];
        this.faces.push(a, b, a + sides, b, b + sides, a + sides);
      }
  }

  /** Put the part that has just been drawn in its place, and paint it by how it stands there. */
  finish(paint: Paint, placing: Placing = {}): this {
    const { points, faces, marks, from, fromFace } = this;
    const whole = this.frame.clone().multiply(matrixOf(placing));
    const mirrored = whole.determinant() < 0;
    const count = points.length / 3 - from;
    const own = points.slice(from * 3);
    for (let i = from * 3; i < points.length; i += 3) {
      const at = this.spot.set(points[i] ?? 0, points[i + 1] ?? 0, points[i + 2] ?? 0);
      at.applyMatrix4(whole);
      points[i] = at.x;
      points[i + 1] = at.y;
      points[i + 2] = at.z;
    }
    if (mirrored)
      for (let i = fromFace; i < faces.length; i += 3)
        [faces[i + 1], faces[i + 2]] = [faces[i + 2] ?? 0, faces[i + 1] ?? 0];
    if (typeof paint === 'function') {
      const ways = waysOf(points, faces, from, fromFace);
      for (let i = 0; i < count; i++) {
        const [nx = 0, ny = 0, nz = 0] = [ways[i * 3], ways[i * 3 + 1], ways[i * 3 + 2]];
        this.tints.push(
          ...paint({
            x: own[i * 3] ?? 0,
            y: own[i * 3 + 1] ?? 0,
            z: own[i * 3 + 2] ?? 0,
            u: marks[i * 3] ?? 0,
            v: marks[i * 3 + 1] ?? 0,
            rise: marks[i * 3 + 2] ?? 0,
            up: ny / (hypot(nx, ny, nz) || 1),
          }),
        );
      }
    } else for (let i = 0; i < count; i++) this.tints.push(...paint);
    this.marks = [];
    this.from = points.length / 3;
    this.fromFace = faces.length;
    return this;
  }

  /** A lump, cut down by planes and worn. With no cuts it is a drop, a cushion or a berry. */
  rock(paint: Paint, look: RockLook): this {
    const { size, seed, cuts = 12, edge = 20, lump = 0.07, rough = 0.035, detail = 3, foot } = look;
    const [sx, sy, sz] = typeof size === 'number' ? [size, size, size] : size;
    const roll = dice(seed);
    const planes = Array.from({ length: cuts }, () => {
      const y = roll(-0.8, 1);
      const [level, round] = [sqrt(max(0, 1 - y * y)), roll(0, TAU)];
      return [cos(round) * level, y, sin(round) * level, 1 / roll(0.56, 0.94)] as const;
    });
    const off = seed * 13.7;
    const { points, faces } = ball(detail);
    const first = this.points.length / 3;
    for (let i = 0; i < points.length; i += 3) {
      const [x = 0, y = 0, z = 0] = [points[i], points[i + 1], points[i + 2]];
      let r = 1;
      if (cuts) {
        let sum = 1;
        for (const [nx, ny, nz, near] of planes) {
          const toward = (x * nx + y * ny + z * nz) * near;
          if (toward > 0.3) sum += pow(toward, edge);
        }
        r = pow(sum, -1 / edge);
      }
      const broad = lumps(x * 1.7 + off, y * 1.7, z * 1.7 - off);
      const fine = rough ? lumps(x * 5.1 - off, y * 5.1 + off, z * 5.1) : 0;
      const finer = rough ? lumps(x * 11.3, y * 11.3 + off, z * 11.3 - off) : 0;
      r *= 1 + 2 * lump * broad + 2 * rough * (fine + 0.5 * finer);
      const high = y * r * sy;
      this.point(
        x * r * sx,
        foot === undefined ? high : max(high, foot),
        z * r * sz,
        0.5 + 0.5 * y,
        0,
        (cuts ? r - 0.8 : 0) * 1.5 + 1.6 * fine,
      );
    }
    for (const at of faces) this.faces.push(first + at);
    return this.finish(paint, look);
  }

  /** What planes leave of a block. Every edge is broken by `bevel`, so that it catches the light. */
  hewn(planes: readonly Plane[], bevel: number, paint: Paint, placing: Placing = {}): this {
    const whole = planes.map((_, i) => faceOf(planes, i, () => 0));
    const sides = whole.map((loop) => loop.map(({ side }) => side).join());
    let [loops, wide] = [whole, bevel];
    for (let tries = 0; tries < 6; tries++, wide *= 0.55) {
      const inner = planes.map((plane, i) =>
        whole[i]?.length
          ? faceOf(planes, i, (j) => {
              const turn = dot(plane.n, planes[j]?.n ?? plane.n);
              return wide * sqrt(max(0, 1 - turn * turn));
            })
          : [],
      );
      // A bevel may not eat up a face, nor give it other neighbours.
      if (!inner.every((loop, i) => sameSides(loop.map(({ side }) => side).join(), sides[i] ?? '')))
        continue;
      loops = inner;
      break;
    }
    const [low, high] = heights(whole);
    const ids = loops.map((loop) =>
      loop.map(({ at: [x, y, z] }) => this.point(x, y, z, (y - low) / (high - low || 1), 0, 0)),
    );
    const corners = new Map<string, number[]>();
    loops.forEach((loop, i) => {
      const own = ids[i] ?? [];
      const count = loop.length;
      for (let k = 1; k + 1 < count; k++)
        this.faces.push(own[0] ?? 0, own[k] ?? 0, own[k + 1] ?? 0);
      loop.forEach(({ side }, k) => {
        const before = loop[(k + count - 1) % count]?.side ?? -1;
        const key = [i, side, before].sort((a, b) => a - b).join();
        const met = corners.get(key);
        if (met) met.push(own[k] ?? 0);
        else corners.set(key, [own[k] ?? 0]);
        if (side <= i) return;
        const other = loops[side] ?? [];
        const m = other.findIndex((corner) => corner.side === i);
        if (m < 0) return;
        const [a = 0, b = 0] = [own[k], own[(k + 1) % count]];
        const [c = 0, d = 0] = [ids[side]?.[m], ids[side]?.[(m + 1) % other.length]];
        this.faces.push(b, a, d, b, d, c);
      });
    });
    for (const met of corners.values()) {
      if (met.length !== 3) continue;
      const [a = 0, b = 0, c = 0] = met;
      const at = (i: number): Triple => [
        this.points[i * 3] ?? 0,
        this.points[i * 3 + 1] ?? 0,
        this.points[i * 3 + 2] ?? 0,
      ];
      const [p, q, r] = [at(a), at(b), at(c)];
      const way = cross(
        [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
        [r[0] - p[0], r[1] - p[1], r[2] - p[2]],
      );
      // The middle of the block is always behind it.
      const middle = (low + high) / 2;
      if (dot(way, [p[0], p[1] - middle, p[2]]) > 0) this.faces.push(a, b, c);
      else this.faces.push(a, c, b);
    }
    return this.finish(paint, placing);
  }

  /** A crystal that stands on its origin. No two sides are as wide, and its point is off centre. */
  crystal(paint: Paint, look: CrystalLook): this {
    const { half, tall, seed, sides = 6, point = 1, snapped, flat = 1, bevel } = look;
    const roll = dice(seed);
    const start = roll(0, TAU);
    const planes: Plane[] = [{ n: [0, -1, 0], d: 0 }];
    const top = snapped ? tall * 3 : tall;
    for (let i = 0; i < sides; i++) {
      const round = start + ((i + roll(-0.12, 0.12)) / sides) * TAU;
      planes.push(facing(round, roll(0.005, 0.035), half * roll(0.76, 1.04)));
      // Every other face of the point is the larger one.
      const rise = PI / 2 - point + (i % 2 ? 0.05 : -0.03);
      const reach = top * (i % 2 ? roll(1, 1.12) : roll(0.94, 1));
      planes.push(facing(round, rise, reach * sin(rise)));
    }
    if (snapped) planes.push(facing(roll(0, TAU), 1.571 - roll(0.08, 0.3), tall));
    return this.hewn(planes, bevel ?? half * 0.055, paint, {
      ...look,
      scale: scaled(look.scale, [1, 1, flat]),
    });
  }

  /** A flat piece with a broken outline, lying on its origin. */
  slab(
    paint: Paint,
    [long, thick, deep]: Triple,
    seed: number,
    { corners = 7, bevel = 0.18, ...placing }: Placing & { corners?: number; bevel?: number } = {},
  ): this {
    const roll = dice(seed);
    const start = roll(0, TAU);
    // Its outline is drawn round, and pressed into shape at the end.
    const planes: Plane[] = [
      { n: [0, -1, 0], d: 0 },
      facing(roll(0, TAU), 1.571 - roll(0, 0.05), thick),
    ];
    for (let i = 0; i < corners; i++) {
      const round = start + ((i + roll(-0.28, 0.28)) / corners) * TAU;
      planes.push(facing(round, roll(-0.18, 0.4), 0.5 * long * roll(0.78, 1)));
    }
    return this.hewn(planes, thick * bevel, paint, {
      ...placing,
      scale: scaled(placing.scale, [1, 1, deep / long]),
    });
  }

  /** A round thing along a line. Both ends are closed unless they come down to nothing. */
  tube(
    paint: Paint,
    line: readonly Triple[],
    half: (along: number) => number,
    sides = 9,
    {
      lobes = 0,
      depth = 0,
      twist = 0,
      square = 0,
      ...placing
    }: Placing & { lobes?: number; depth?: number; twist?: number; square?: number } = {},
  ): this {
    const last = line.length - 1;
    const first = this.points.length / 3;
    let out: Triple = [1, 0, 0];
    line.forEach((at, n) => {
      const [a, b] = [line[max(0, n - 1)] ?? at, line[min(last, n + 1)] ?? at];
      const way = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      // Carried along from one ring to the next, so that it never twists by itself.
      if (n === 0) out = abs(way[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0];
      const off = dot(out, way);
      out = unit([out[0] - way[0] * off, out[1] - way[1] * off, out[2] - way[2] * off]);
      const beside = cross(way, out);
      const [t, r] = [n / last, half(n / last)];
      for (let i = 0; i < sides; i++) {
        const round = (i / sides) * TAU;
        const wave = lobes ? cos(lobes * round) : 0;
        // The higher this is, the sharper its four corners are.
        const corner = square
          ? (abs(cos(round)) ** square + abs(sin(round)) ** square) ** (-1 / square)
          : 1;
        const wide = r * (1 + depth * wave) * corner;
        const [c, s] = [cos(round + twist * t) * wide, sin(round + twist * t) * wide];
        this.point(
          at[0] + out[0] * c + beside[0] * s,
          at[1] + out[1] * c + beside[1] * s,
          at[2] + out[2] * c + beside[2] * s,
          t,
          i / sides,
          wave,
        );
      }
    });
    this.round(first, last + 1, sides);
    for (const end of [0, last]) {
      const at = line[end];
      if (!at || half(end / last) < 1e-4) continue;
      const tip = this.point(...at, end / last, 0, 0);
      for (let i = 0; i < sides; i++) {
        const [a, b] = [first + end * sides + i, first + end * sides + ((i + 1) % sides)];
        if (end) this.faces.push(tip, a, b);
        else this.faces.push(tip, b, a);
      }
    }
    return this.finish(paint, placing);
  }

  /**
   * Turned about the upright, from its top down. The outline is drawn smoothly through what is
   * given. `lobes` makes it uneven all round, by `depth` of its width.
   */
  turned(
    paint: Paint,
    outline: readonly (readonly [y: number, half: number])[],
    sides: number,
    {
      steps = 0,
      lobes = 0,
      depth = 0,
      uneven = 0,
      twist = 0,
      ...placing
    }: Placing & TurnedLook = {},
  ): this {
    const drawn = steps
      ? curve(
          outline.map(([y, half]) => [half, y, 0]),
          steps,
        ).map(([half, y]) => [y, max(0, half)] as const)
      : outline;
    const first = this.points.length / 3;
    drawn.forEach(([y, half], n) => {
      const t = n / (drawn.length - 1);
      for (let i = 0; i < sides; i++) {
        const round = (i / sides) * TAU;
        const wave = lobes ? cos(lobes * round) : 0;
        const wide =
          half * (1 + depth * wave + uneven * lumps(cos(round) * 1.6 + 7, y * 2, sin(round) * 1.6));
        const at = round + twist * t;
        this.point(cos(at) * wide, y, sin(at) * wide, t, i / sides, wave);
      }
    });
    this.round(first, drawn.length, sides);
    return this.finish(paint, placing);
  }

  /** A leaf, a petal or a skin along a line. It is painted with u along it and v from -1 to 1. */
  leaf(paint: Paint, line: readonly Triple[], look: LeafLook, placing: Placing = {}): this {
    const { side, width, cup = 0, ripple, across = 4, phase = 0 } = look;
    const last = line.length - 1;
    const first = this.points.length / 3;
    line.forEach((at, n) => {
      const [a, b] = [line[max(0, n - 1)] ?? at, line[min(last, n + 1)] ?? at];
      const way = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const off = dot(side, way);
      const wide = unit([side[0] - way[0] * off, side[1] - way[1] * off, side[2] - way[2] * off]);
      const over = cross(wide, way);
      const t = n / last;
      const half = width(t) / 2;
      const lift = typeof cup === 'number' ? cup : cup(t);
      for (let i = 0; i <= across; i++) {
        const v = (2 * i) / across - 1;
        const wave = ripple ? ripple[1] * sin(t * ripple[0] * TAU + phase + v) * v * v : 0;
        const high = half * (lift * v * v + wave);
        this.point(
          at[0] + wide[0] * half * v + over[0] * high,
          at[1] + wide[1] * half * v + over[1] * high,
          at[2] + wide[2] * half * v + over[2] * high,
          t,
          v,
          wave,
        );
      }
    });
    this.weave(first, line.length, across + 1);
    return this.finish(paint, placing);
  }

  /** A flat piece with this outline, whose edges have curled up. Its middle is its origin. */
  plate(
    paint: Paint,
    reach: (round: number) => number,
    { curl, thick, sides = 30, ...placing }: Placing & PlateLook,
  ): this {
    const first = this.points.length / 3;
    // Over the top, round the rim and back underneath.
    const path = [[0, 0], [0.35, 0], [0.68, 0], [0.88, 0], [0.97, -0.08], [1, -0.4], [0.96, -1]] as const; // prettier-ignore
    for (const [t, down] of path)
      for (let i = 0; i < sides; i++) {
        const round = (i / sides) * TAU;
        const r = max(1e-3, reach(round) * t);
        const [x, z] = [cos(round) * r, sin(round) * r];
        const bump = lumps(x * 14 + (placing.at?.[0] ?? 0) * 50, 2, z * 14);
        this.point(x, curl * r * r + down * thick + 0.008 * bump, z, t, i / sides, bump);
      }
    this.round(first, path.length, sides);
    return this.finish(paint, placing);
  }

  /** Ground of its own under something, with an uneven rim that goes into what it stands on. */
  bed(
    paint: Paint,
    half: number,
    high: number,
    seed: number,
    { rough = 0.05, rings = 9, sides = 30, sink = 0.1, over, ...placing }: Placing & BedLook = {},
  ): this {
    const first = this.points.length / 3;
    const off = seed * 9.3;
    for (let n = 0; n <= rings; n++) {
      const t = n / rings;
      for (let i = 0; i < sides; i++) {
        const round = (i / sides) * TAU;
        const [c, s] = [cos(round), sin(round)];
        const rim = 1 + 0.5 * lumps(c * 1.4 + off, 0, s * 1.4) + 0.2 * lumps(c * 4, off, s * 4);
        const r = max(1e-3, half * t * lerp(1, rim, t));
        const bump =
          lumps(c * r * 5 + off, 3.1, s * r * 5) + 0.6 * lumps(c * r * 12, off, s * r * 12);
        const y =
          high * (1 - smooth(t, 0.1, 1)) + rough * bump * (1 - t * t) - sink * smooth(t, 0.72, 1);
        this.point(c * r, y + (over?.(c * r, s * r, t) ?? 0), s * r, t, i / sides, bump);
      }
    }
    this.round(first, rings + 1, sides);
    return this.finish(paint, placing);
  }

  /** Darkens the foot of it below `contact`, so that it sits in the ground and not on it. */
  build(contact = 0.3, depth = 0.34): BufferGeometry {
    const { points, tints, faces } = this;
    if (contact)
      for (let i = 0; i < points.length / 3; i++) {
        const value = 1 - depth * (1 - clamp((points[i * 3 + 1] ?? 0) / contact));
        for (let c = 0; c < 3; c++) tints[i * 4 + c] = (tints[i * 4 + c] ?? 0) * value;
      }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(tints, 4));
    const ways = waysOf(points, faces, 0, 0);
    for (let i = 0; i < ways.length; i += 3) {
      const [x = 0, y = 0, z = 0] = [ways[i], ways[i + 1], ways[i + 2]];
      const far = hypot(x, y, z);
      ways[i] = far ? x / far : 0;
      ways[i + 1] = far ? y / far : 1;
      ways[i + 2] = far ? z / far : 0;
    }
    geometry.setAttribute('normal', new Float32BufferAttribute(ways, 3));
    geometry.setIndex(new Uint32BufferAttribute(faces, 1));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

interface TurnedLook {
  steps?: number;
  lobes?: number;
  depth?: number;
  uneven?: number;
  twist?: number;
}
interface PlateLook {
  /** How much higher it is for every metre squared from its middle. */
  curl: number;
  thick: number;
  sides?: number;
}
interface BedLook {
  rough?: number;
  rings?: number;
  sides?: number;
  /** How far its rim goes down into the ground. */
  sink?: number;
  /** What lies on top of it at a place, such as ripples. */
  over?: (x: number, z: number, out: number) => number;
}

/** Which way each point faces, longer where more of the surface round it says so. */
function waysOf(points: number[], faces: number[], from: number, fromFace: number): Float32Array {
  const ways = new Float32Array(points.length - from * 3);
  for (let i = fromFace; i < faces.length; i += 3) {
    const [a, b, c] = [(faces[i] ?? 0) * 3, (faces[i + 1] ?? 0) * 3, (faces[i + 2] ?? 0) * 3];
    const [ax, ay, az] = [points[a] ?? 0, points[a + 1] ?? 0, points[a + 2] ?? 0];
    const [ux, uy, uz] = [
      (points[b] ?? 0) - ax,
      (points[b + 1] ?? 0) - ay,
      (points[b + 2] ?? 0) - az,
    ];
    const [vx, vy, vz] = [
      (points[c] ?? 0) - ax,
      (points[c + 1] ?? 0) - ay,
      (points[c + 2] ?? 0) - az,
    ];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const at of [a - from * 3, b - from * 3, c - from * 3]) {
      ways[at] = (ways[at] ?? 0) + nx;
      ways[at + 1] = (ways[at + 1] ?? 0) + ny;
      ways[at + 2] = (ways[at + 2] ?? 0) + nz;
    }
  }
  return ways;
}

const matrixOf = ({ at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }: Placing) =>
  new Matrix4().compose(
    new Vector3(...at),
    new Quaternion().setFromEuler(new Euler(...turn)),
    typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale),
  );
const scaled = (by: number | Triple = 1, [x, y, z]: Triple): Triple =>
  typeof by === 'number' ? [x * by, y * by, z * by] : [x * by[0], y * by[1], z * by[2]];

/** The same neighbours in the same order, wherever the list starts. */
function sameSides(a: string, b: string): boolean {
  return a.length === b.length && (a === '' || `,${b},${b},`.includes(`,${a},`));
}
function heights(loops: readonly (readonly Corner[])[]): [number, number] {
  let [low, high] = [Infinity, -Infinity];
  for (const loop of loops)
    for (const { at } of loop) {
      low = min(low, at[1]);
      high = max(high, at[1]);
    }
  return [low, high];
}

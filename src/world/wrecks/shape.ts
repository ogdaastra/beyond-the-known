import type { Vec3 } from '../../contracts';
import type { Mason } from '../city/mason';

/** Where something lies on the sea bed, and how it leans. */
export interface Berth {
  readonly at: Vec3;
  /** Radians about +Y. Its bow is along +X before the turn. */
  readonly turn: number;
  readonly roll?: number;
  /** Bow up. */
  readonly pitch?: number;
}
/** Takes a point of its own (along, up, across) to its place in the world. */
export type Frame = (u: number, h: number, v: number) => Vec3;

export const frame = ({ at: [x, y, z], turn, roll = 0, pitch = 0 }: Berth): Frame => {
  const [cr, sr] = [Math.cos(roll), Math.sin(roll)];
  const [cp, sp] = [Math.cos(pitch), Math.sin(pitch)];
  const [ct, st] = [Math.cos(turn), Math.sin(turn)];
  return (u, h, v) => {
    const up = h * cr - v * sr;
    const side = h * sr + v * cr;
    const run = u * cp - up * sp;
    return [x + run * ct + side * st, y + u * sp + up * cp, z - run * st + side * ct];
  };
};
/** Something that lies inside something else, and leans in its own way there. */
export const inside = (outer: Frame, berth: Berth): Frame => {
  const own = frame(berth);
  return (u, h, v) => outer(...own(u, h, v));
};

interface Look {
  /** Seen, but not felt. */
  readonly loose?: boolean;
  readonly light?: number;
  /** Metres taken off every edge. */
  readonly bevel?: number;
}

const mean = (points: readonly Vec3[]): Vec3 => {
  const sum: [number, number, number] = [0, 0, 0];
  for (const p of points) for (const i of [0, 1, 2] as const) sum[i] += p[i] / points.length;
  return sum;
};

/** Eight corners: the four of one end in order, and the four of the other. */
export function block8(m: Mason, ends: readonly [Vec3[], Vec3[]], colour: number, look: Look = {}) {
  const [near, far] = ends;
  const middle = mean([...near, ...far]);
  const { light = 1, loose = false } = look;
  const side = (points: (Vec3 | undefined)[], shade: number) => {
    m.outward(
      points.filter((p) => p !== undefined),
      middle,
      colour,
      light * shade,
      loose,
    );
  };
  for (let i = 0; i < 4; i++) {
    const k = (i + 1) % 4;
    side([near[i], near[k], far[k], far[i]], 1);
  }
  side(near, 0.94);
  side(far, 0.94);
}

/** A box round a point of `f`. `half` is half of its length, height and width. */
export function slab(
  m: Mason,
  f: Frame,
  [u, h, v]: Vec3,
  [a, b, c]: Vec3,
  colour: number,
  look: Look = {},
) {
  const { bevel = 0, light = 1, loose = false } = look;
  if (bevel <= 0) {
    const end = (s: number) => [
      f(u + s * a, h - b, v - c),
      f(u + s * a, h - b, v + c),
      f(u + s * a, h + b, v + c),
      f(u + s * a, h + b, v - c),
    ];
    block8(m, [end(-1), end(1)], colour, look);
    return;
  }
  const middle = f(u, h, v);
  const half = [a, b, c] as const;
  const point = (signs: readonly number[], flush: number): Vec3 => {
    const p = [0, 1, 2].map((i) => (signs[i] ?? 0) * ((half[i] ?? 0) - (i === flush ? 0 : bevel)));
    return f(u + (p[0] ?? 0), h + (p[1] ?? 0), v + (p[2] ?? 0));
  };
  const face = (points: Vec3[], shade: number) => {
    m.outward(points, middle, colour, shade * light, loose);
  };
  for (const i of [0, 1, 2]) {
    const [j, k] = [(i + 1) % 3, (i + 2) % 3];
    for (const s of [-1, 1]) {
      const at = (p: number, q: number, flush: number) => {
        const signs = [0, 0, 0];
        signs[i] = s;
        signs[j] = p;
        signs[k] = q;
        return point(signs, flush);
      };
      face([at(-1, -1, i), at(1, -1, i), at(1, 1, i), at(-1, 1, i)], 1);
      // The worn edge between this face and the next one round.
      for (const t of [-1, 1]) face([at(t, -1, i), at(t, 1, i), at(t, 1, j), at(t, -1, j)], 1.16);
    }
  }
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1])
        face(
          [0, 1, 2].map((i) => point([x, y, z], i)),
          1.16,
        );
}

/** A bar between two points of `f`. Its height is turned towards `up`. */
export function bar(
  m: Mason,
  f: Frame,
  from: Vec3,
  to: Vec3,
  [wide, high]: readonly [number, number],
  colour: number,
  { up = [0, 1, 0], ...look }: Look & { readonly up?: Vec3 } = {},
) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]] as const;
  const cross = (a: readonly number[], b: readonly number[]): Vec3 => {
    const [ax = 0, ay = 0, az = 0] = a;
    const [bx = 0, by = 0, bz = 0] = b;
    const c = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx] as const;
    const size = Math.hypot(...c) || 1;
    return [c[0] / size, c[1] / size, c[2] / size];
  };
  const across = cross(d, up);
  const above = cross(across, d);
  const end = (p: Vec3) =>
    (
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const
    ).map(([a, b]) => {
      const [i, j] = [(a * wide) / 2, (b * high) / 2];
      return f(
        p[0] + across[0] * i + above[0] * j,
        p[1] + across[1] * i + above[1] * j,
        p[2] + across[2] * i + above[2] * j,
      );
    });
  block8(m, [end(from), end(to)], colour, look);
}

/** Bars end to end along a line. */
export function strip(
  m: Mason,
  f: Frame,
  line: readonly Vec3[],
  size: readonly [number, number],
  colour: number,
  look: Look & { readonly up?: Vec3 } = {},
) {
  line.forEach((to, i) => {
    const from = line[i - 1];
    if (from) bar(m, f, from, to, size, colour, look);
  });
}

/** A round ring or a part of one, lying in the plane of two directions of `f`. */
export function ring(
  m: Mason,
  f: Frame,
  [u, h, v]: Vec3,
  radius: number,
  thick: number,
  colour: number,
  {
    plane = 'uv',
    sides = 12,
    from = 0,
    to = Math.PI * 2,
    ...look
  }: Look & {
    readonly plane?: 'uv' | 'uh' | 'hv';
    readonly sides?: number;
    readonly from?: number;
    readonly to?: number;
  } = {},
) {
  const at = (i: number, r: number): Vec3 => {
    const a = from + ((to - from) * i) / sides;
    const [p, q] = [r * Math.cos(a), r * Math.sin(a)];
    return plane === 'uv'
      ? [u + p, h, v + q]
      : plane === 'uh'
        ? [u + p, h + q, v]
        : [u, h + q, v + p];
  };
  const [x, y, z]: Vec3 = plane === 'uv' ? [0, 1, 0] : plane === 'uh' ? [0, 0, 1] : [1, 0, 0];
  const cut = (i: number): Vec3[] => {
    const [a, b] = [at(i, radius - thick / 2), at(i, radius + thick / 2)];
    const k = thick / 2;
    return [
      f(a[0] - x * k, a[1] - y * k, a[2] - z * k),
      f(b[0] - x * k, b[1] - y * k, b[2] - z * k),
      f(b[0] + x * k, b[1] + y * k, b[2] + z * k),
      f(a[0] + x * k, a[1] + y * k, a[2] + z * k),
    ];
  };
  for (let i = 0; i < sides; i++) block8(m, [cut(i), cut(i + 1)], colour, look);
}

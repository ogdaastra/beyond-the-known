import type { Vec2, Vec3 } from '../../contracts';
import { roll, type Mason } from './mason';

const { cos, hypot, max, min, sin } = Math;
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec3): Vec3 => {
  const long = hypot(...a) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};

/** A place on a curve. `u`, `v` and the way it runs, `n`, are square to each other. */
export interface Station {
  readonly at: Vec3;
  readonly u: Vec3;
  readonly v: Vec3;
  readonly n: Vec3;
}
/** A curve measured along itself in metres. */
export interface Track {
  readonly long: number;
  at(metres: number): Station;
}

/** Follows these points. `v` looks as nearly along `side` as it can, then turns by `twist`. */
export function track(points: readonly Vec3[], side: Vec3, twist = (_part: number) => 0): Track {
  const far = [0];
  points.forEach((p, i) => {
    const last = points[i - 1];
    if (last) far.push((far[i - 1] ?? 0) + hypot(...minus(p, last)));
  });
  const long = far.at(-1) ?? 0;
  const place = (metres: number): Vec3 => {
    let i = 1;
    while (i < points.length - 1 && (far[i] ?? 0) < metres) i++;
    const [a = [0, 0, 0], b = [0, 0, 0]] = [points[i - 1], points[i]];
    const [f, t] = [far[i - 1] ?? 0, far[i] ?? 1];
    // It goes straight on past either end.
    const k = (metres - f) / (t - f || 1);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  };
  return {
    long,
    at(metres) {
      const n = unit(minus(place(metres + 0.15), place(metres - 0.15)));
      const u = unit(cross(side, n));
      const v = cross(n, u);
      const a = twist(metres / long);
      const [c, s] = [cos(a), sin(a)];
      return {
        at: place(metres),
        n,
        u: [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s],
        v: [v[0] * c - u[0] * s, v[1] * c - u[1] * s, v[2] * c - u[2] * s],
      };
    },
  };
}

/** A point beside a station: along `u`, along `v`, and on along the way. */
export const beside = ({ at, u, v, n }: Station, [a, b]: Vec2, on = 0): Vec3 => [
  at[0] + u[0] * a + v[0] * b + n[0] * on,
  at[1] + u[1] * a + v[1] * b + n[1] * on,
  at[2] + u[2] * a + v[2] * b + n[2] * on,
];

export type Outline = (metres: number) => readonly Vec2[];
/** Draws an outline in by so many metres. */
const drawn = ([a, b]: Vec2, by: number): Vec2 => {
  const long = hypot(a, b) || 1;
  const k = max(0.2, 1 - by / long);
  return [a * k, b * k];
};

/** Skins two rings of corners that go the same way round, anticlockwise for whoever looks back. */
export function skin(
  m: Mason,
  near: readonly Vec3[],
  far: readonly Vec3[],
  colour: number | ((side: number) => number),
  [low, high]: readonly [number, number],
  loose = false,
) {
  near.forEach((a, i) => {
    const k = (i + 1) % near.length;
    const quad = [a, near[k], far[k], far[i]].filter((p) => p !== undefined);
    m.face(quad, typeof colour === 'number' ? colour : colour(i), [low, low, high, high], loose);
  });
}

/**
 * Cut stones one after another along a curve, each with an outline that changes on the way. Their
 * edges are worn round and chipped here and there, and mortar shows deep in the joints.
 */
export function voussoirs(
  m: Mason,
  way: Track,
  outline: Outline,
  {
    cuts,
    colour,
    mortar = 0x2b343c,
    joint = 0.014,
    bends = 1,
    wear = 0.16,
    slant = 0,
    broken = false,
  }: {
    /** Where one ends and the next begins, in metres along it. */
    readonly cuts: readonly number[];
    readonly colour: (stone: number) => number;
    readonly mortar?: number;
    /** Half as wide as the joints are. */
    readonly joint?: number;
    /** Outlines between the ends of each stone, which may depend on where it begins and ends. */
    readonly bends?: number | ((from: number, to: number) => number);
    /** How many corners in a hundredth have lost a chip. */
    readonly wear?: number;
    /** The last one goes on this far on the side of +U, and stops short on the other. */
    readonly slant?: number;
    /** The last one was broken across. */
    readonly broken?: boolean;
  },
) {
  const [first = 0, last = 0] = [cuts[0], cuts.at(-1)];
  const from = way.at(first).at;
  m.within([from[0], from[2]], () => {
    for (let i = 1; i < cuts.length; i++) {
      const [a, b] = [cuts[i - 1] ?? 0, cuts[i] ?? 0];
      const end = i === cuts.length - 1;
      const shade = 0.93 + 0.15 * roll(i, from[0], from[2]);
      // None of them was ever set quite true.
      const [du, dv] = [1, 2].map((k) => 0.022 * (roll(i, from[0] + k, from[2]) - 0.5)) as [
        number,
        number,
      ];
      const ring = (metres: number, by: number, edge: number) => {
        const station = way.at(metres);
        const points = outline(metres);
        const reach = max(...points.map(([u]) => Math.abs(u)));
        return points.map((p, k) => {
          const chance = roll(k + 0.37 * edge, i + from[0], from[2]);
          const chip = edge && chance < wear ? 0.03 + 0.09 * roll(k, edge, i) : 0;
          const [u, v] = drawn(p, by + chip);
          let on = edge * chip * 0.6;
          if (end && edge < 0) on += slant * (p[0] / reach) * (broken ? 0.4 : 1);
          if (end && edge < 0 && broken)
            on += 0.2 * (roll(k, i, from[2]) - 0.5) - 0.14 * Math.abs(sin(k * 0.8));
          return beside(station, [u + du, v + dv], on);
        });
      };
      const round = min(0.05, (b - a) / 6);
      const rings: (readonly [points: Vec3[], light: number])[] = [
        [ring(a + joint, 0.05, 1), 0.72],
        [ring(a + joint + round, 0, 0.5), 1],
      ];
      const more = typeof bends === 'number' ? bends : bends(a, b);
      for (let k = 1; k <= more; k++)
        rings.push([ring(a + ((b - a) * k) / (more + 1), 0, 0), 1.02]);
      if (end) rings.push([ring(b - round, 0, -0.5), 1], [ring(b, broken ? 0.02 : 0.05, -1), 0.95]);
      else rings.push([ring(b - joint - round, 0, -0.5), 1], [ring(b - joint, 0.05, -1), 0.76]);
      const own = colour(i - 1);
      const foot = rings[0]?.[0];
      if (i === 1 && foot) m.face([...foot].reverse(), own, [0.7 * shade]);
      rings.forEach(([far, light], k) => {
        const before = rings[k - 1];
        if (before) skin(m, before[0], far, own, [before[1] * shade, light * shade]);
      });
      if (!end) continue;
      // The head of it, with a middle of its own, since a break is never flat.
      const edge = rings.at(-1)?.[0] ?? [];
      const station = way.at(b);
      const heart = beside(station, [0, 0], broken ? -0.22 : 0);
      const inner = edge.map((p, k): Vec3 => {
        const t = 0.5 + (broken ? 0.16 * (roll(k, 7, i) - 0.5) : 0);
        const down = broken ? 0.16 * roll(k, 3, from[0]) : 0;
        return [0, 1, 2].map(
          (c) => (p[c] ?? 0) * t + (heart[c] ?? 0) * (1 - t) - (station.n[c] ?? 0) * down,
        ) as unknown as Vec3;
      });
      if (!broken) m.face(edge, own, [1.05 * shade]);
      else {
        skin(m, edge, inner, 0x6d7a80, [1.02, 0.9]);
        inner.forEach((p, k) => {
          const q = inner[(k + 1) % inner.length];
          if (q) m.face([p, q, heart], 0x6d7a80, [0.9]);
        });
      }
    }
    // One core through all of them, that fills the joints.
    const inner = (metres: number, by: number) => {
      const station = way.at(metres);
      return outline(metres).map((p) => beside(station, drawn(p, by)));
    };
    for (let i = 1; i < cuts.length - 1; i++) {
      const cut = cuts[i] ?? 0;
      // Fullest in the joint itself, and deep in the stone where corners are chipped.
      const full = inner(cut, 0.032);
      skin(m, inner(cut - 0.17, 0.17), full, mortar, [0.8, 0.8], true);
      skin(m, full, inner(cut + 0.17, 0.17), mortar, [0.8, 0.8], true);
    }
  });
  return last;
}

/** A band of metal that was forged round something long. */
export function strap(
  m: Mason,
  way: Track,
  outline: Outline,
  {
    at,
    wide,
    thick = 0.05,
    colour,
    tilt = 0,
  }: {
    readonly at: number;
    readonly wide: number;
    readonly thick?: number;
    readonly colour: number;
    /** It has slipped, and hangs lower on the side of +U by this much. */
    readonly tilt?: number;
  },
) {
  const middle = way.at(at);
  m.within([middle.at[0], middle.at[2]], () => {
    const ring = (on: number, by: number) => {
      const points = outline(at + on);
      const reach = max(...points.map(([u]) => Math.abs(u)));
      return points.map((p) => {
        const slip = tilt * (p[0] / reach);
        return beside(way.at(at + on - slip), drawn(p, -by));
      });
    };
    const half = wide / 2;
    const round = thick * 0.45;
    const rings = [
      [ring(-half, -0.03), 0.6],
      [ring(-half, thick - round), 0.85],
      [ring(-half + round, thick), 1],
      [ring(half - round, thick), 1.04],
      [ring(half, thick - round), 1],
      [ring(half, -0.03), 0.8],
    ] as const;
    rings.forEach(([far, light], k) => {
      const before = rings[k - 1];
      if (before) skin(m, before[0], far, colour, [before[1], light]);
    });
  });
}

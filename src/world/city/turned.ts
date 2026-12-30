import type { Vec2, Vec3 } from '../../contracts';
import { tone, type Cut, type Mason } from './mason';
import { beside, track } from './voussoirs';

const { abs, cos, min, PI, sign, sin } = Math;

/** One outline of a turned piece. */
export interface Ring {
  /** Half as wide and half as deep as it is, and how high it lies. */
  readonly wide: number;
  readonly deep: number;
  readonly up: number;
  /** How far its middle has gone aside and forward. */
  readonly aside?: number;
  readonly on?: number;
  /** How much higher it lies at its far side than in its middle. */
  readonly tilt?: Vec2;
}

/**
 * One piece of stone or metal in the round, cut to a row of outlines from its foot to its crown.
 * `square` is 2 for ovals and more for those with flat sides. `place` takes across, up and forward.
 */
export function turned(
  m: Mason,
  place: (u: number, h: number, v: number) => Vec3,
  rings: readonly Ring[],
  colours: readonly number[],
  { square = 2.6, sides = 16, ...cut }: Cut & { square?: number; sides?: number } = {},
) {
  m.loft(
    rings.map(({ wide, deep, up, aside = 0, on = 0, tilt = [0, 0] }) =>
      Array.from({ length: sides }, (_, i) => {
        const a = ((i + 0.5) / sides) * 2 * PI;
        const [c, s] = [cos(a), sin(a)].map((t) => sign(t) * abs(t) ** (2 / square)) as [
          number,
          number,
        ];
        return place(aside + wide * c, up + tilt[0] * c + tilt[1] * s, on + deep * s);
      }),
    ),
    // The last of its colours goes on to the crown.
    rings.slice(1).map((_, i) => colours[min(i, colours.length - 1)] ?? tone.slate),
    cut,
  );
}

/** An outline with corners that are cut off, half as wide and as deep as this. */
export const slim = (a: number, b: number): readonly Vec2[] => {
  const c = min(a, b) * 0.45;
  return [
    [a, c - b],
    [a, b - c],
    [a - c, b],
    [c - a, b],
    [-a, b - c],
    [-a, c - b],
    [c - a, -b],
    [a - c, -b],
  ];
};

/** One bent piece along these points, with corners cut off. `half` is its width and depth there. */
export function limb(
  m: Mason,
  points: readonly Vec3[],
  half: (t: number) => Vec2,
  side: Vec3,
  colour: (part: number) => number,
  cut?: Cut,
) {
  const way = track(points, side);
  const many = points.length - 1;
  m.chain(
    points.map((_, i) => {
      const t = i / many;
      const [a, b] = half(t);
      const station = way.at(way.long * t);
      return slim(a, b).map((at) => beside(station, at));
    }),
    colour,
    cut,
  );
}

/**
 * A thin sheet, bent any way. `point` gives its corners: so far along it, so far across, and on its
 * front (0) or its back (1). While it is `loose` nobody is held by it.
 */
export function leaf(
  m: Mason,
  point: (along: number, across: number, back: number) => Vec3,
  [long, broad]: readonly [number, number],
  colour: (along: number, across: number, back: number) => number,
  edge: number,
  loose = true,
) {
  const [x, , z] = point(0, 0, 0);
  const quad = (i: number, k: number, back: number) => [
    point(i, k, back),
    point(i, k + 1, back),
    point(i + 1, k + 1, back),
    point(i + 1, k, back),
  ];
  /**
   * Whether the corners go round it the right way on this side. All of its faces decide together,
   * because beside a thin edge that is bent far enough one alone can be wrong.
   */
  const right = (back: number) => {
    let sum = 0;
    for (let i = 0; i < long; i++)
      for (let k = 0; k < broad; k++) {
        const [a, b, c] = quad(i, k, back);
        const [p, q] = [point(i + 0.5, k + 0.5, back), point(i + 0.5, k + 0.5, 1 - back)];
        if (!a || !b || !c) continue;
        const [u, v] = [
          [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const,
          [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const,
        ];
        sum +=
          (u[1] * v[2] - u[2] * v[1]) * (p[0] - q[0]) +
          (u[2] * v[0] - u[0] * v[2]) * (p[1] - q[1]) +
          (u[0] * v[1] - u[1] * v[0]) * (p[2] - q[2]);
      }
    return sum > 0;
  };
  m.within([x, z], () => {
    for (const back of [0, 1]) {
      const own = right(back);
      for (let i = 0; i < long; i++)
        for (let k = 0; k < broad; k++) {
          const [a, b, c, d] = quad(i, k, back) as [Vec3, Vec3, Vec3, Vec3];
          // Creased the same way on both sides, or they would cross.
          m.face(own ? [a, b, c, d] : [a, d, c, b], colour(i, k, back), [1], loose);
        }
    }
    const rim = (a: Vec2, b: Vec2, inner: Vec2) => {
      m.outward(
        [point(...a, 0), point(...b, 0), point(...b, 1), point(...a, 1)],
        point(...inner, 0.5),
        edge,
        1,
        loose,
      );
    };
    for (let i = 0; i < long; i++) {
      rim([i, 0], [i + 1, 0], [i + 0.5, 1]);
      rim([i, broad], [i + 1, broad], [i + 0.5, broad - 1]);
    }
    for (let k = 0; k < broad; k++) {
      rim([0, k], [0, k + 1], [1, k + 0.5]);
      rim([long, k], [long, k + 1], [long - 1, k + 0.5]);
    }
  });
}

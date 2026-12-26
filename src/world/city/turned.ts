import type { Vec2, Vec3 } from '../../contracts';
import type { Cut, Mason } from './mason';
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
    colours,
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
  );
}

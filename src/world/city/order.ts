import type { Vec2, Vec3 } from '../../contracts';
import { among, laid, type Row, type Surface } from './laid';
import { tone, type Mason } from './mason';

const { abs, cos, hypot, max, min, PI, sign, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Along a wall, how high, and how far out of it. */
export type Onto = (u: number, y: number, into: number) => Vec3;

/** The line round an opening: it stands on `foot`, and its top may lean to one side. */
export interface Bow {
  readonly middle: number;
  readonly foot: number;
  /** Half as wide as it is, and as high. */
  readonly wide: number;
  readonly high: number;
  /** Two for an ellipse, and more for one with square shoulders. */
  readonly square: number;
  readonly aside?: number;
}

/** A place on it. `t` runs from 0 at its left foot over the top to 1 at the other one. */
export function bowed({ middle, foot, wide, high, square, aside = 0 }: Bow, t: number): Vec2 {
  const [c, s] = [cos(PI * (1 - t)), max(0, sin(PI * t))];
  const up = s ** (2 / square);
  return [middle + wide * sign(c) * abs(c) ** (2 / square) + aside * up ** 2, foot + high * up];
}

const PARTS = 16;
/** Radius of its edge. */
const ARRIS = 0.1;

/**
 * One order of a doorway: a band of cut stones round an opening, and the depth of the opening up to
 * the next order behind it. Its outer line may be another bow, or any place for each `t`.
 */
export function order(
  m: Mason,
  place: Onto,
  inner: Bow,
  outer: Bow | ((t: number) => Vec2),
  {
    front,
    deep,
    paints,
    broad = 1,
    wide = [0.9, 1.7],
    seed = 1,
    bends = [],
  }: {
    /** Where its face stands, and how far the opening goes back from there. */
    readonly front: number;
    readonly deep: number;
    readonly paints: readonly number[];
    /** In how many rows its face is laid. */
    readonly broad?: number;
    readonly wide?: readonly [number, number];
    readonly seed?: number;
    /** Places where its outer line has a corner. */
    readonly bends?: readonly number[];
  },
) {
  const beyond = typeof outer === 'function' ? outer : (t: number) => bowed(outer, t);
  const ts = [...Array.from({ length: PARTS + 1 }, (_, i) => i / PARTS), ...bends].sort(
    (a, b) => a - b,
  );
  const far = [0];
  ts.forEach((t, i) => {
    if (!i) return;
    const [a, b] = [bowed(inner, ts[i - 1] ?? 0), bowed(inner, t)];
    far.push((far[i - 1] ?? 0) + hypot(b[0] - a[0], b[1] - a[1]));
  });
  const long = far.at(-1) ?? 1;
  /** On the inner line, on the outer one, and the way into the opening. */
  const at = (s: number) => {
    const i = max(
      1,
      far.findIndex((metres) => metres >= min(s, long)),
    );
    const k = (s - (far[i - 1] ?? 0)) / ((far[i] ?? 1) - (far[i - 1] ?? 0) || 1);
    const [p, q] = [ts[i - 1] ?? 0, ts[i] ?? 1];
    const [a, b, c, d] = [bowed(inner, p), bowed(inner, q), beyond(p), beyond(q)];
    const run = hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return {
      on: [mix(a[0], b[0], k), mix(a[1], b[1], k)] as const,
      off: [mix(c[0], d[0], k), mix(c[1], d[1], k)] as const,
      way: [(b[1] - a[1]) / run, -(b[0] - a[0]) / run] as const,
    };
  };
  const face: Surface = (s, up, out) => {
    const { on, off, way } = at(s);
    // Straight in, then round the edge, then over the face.
    const turn = max(0, min(PI / 2, ((up + ARRIS) / (2 * ARRIS)) * (PI / 2)));
    const [in_, forth] = [cos(turn), sin(turn)];
    const back = front - ARRIS + min(0, up + ARRIS);
    const t = max(0, up - ARRIS);
    const span = hypot(off[0] - on[0], off[1] - on[1]) || 1;
    const [eu, ey] = [(off[0] - on[0]) / span, (off[1] - on[1]) / span];
    const across = ARRIS + t * max(0, span - ARRIS);
    const inset = turn >= PI / 2 ? 0 : (ARRIS + out) * in_;
    const u = on[0] + eu * across + way[0] * inset;
    const y = on[1] + ey * across + way[1] * inset;
    return place(u, y, back + (ARRIS + out) * forth);
  };
  const rows: Row[] = [
    ...(deep > 0.05 ? [{ low: -deep, high: 0 }] : []),
    ...Array.from({ length: broad }, (_, i) => ({
      low: i ? ARRIS + i / broad : 0,
      high: ARRIS + (i + 1) / broad,
    })),
  ];
  laid(m, face, {
    ...{ from: 0, to: long, rows, wide, seed, lost: 0, proud: 0.03 },
    bends: (a, b) => among(far, a, b),
    colour: (_, chance) => paints[Math.floor(chance * paints.length)] ?? tone.slate,
  });
}

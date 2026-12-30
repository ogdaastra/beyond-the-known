import type { Vec3 } from '../../contracts';
import { roll, type Mason } from './mason';

const { abs, max, min } = Math;

/** Where a point of a wall lies: metres along it, metres up it, and metres out of its face. */
export type Surface = (along: number, up: number, out: number) => Vec3;

/** A part of the wall that is left out. */
export interface Gap {
  readonly from: number;
  readonly to: number;
  readonly low: number;
  readonly high: number;
}

export interface Row {
  readonly low: number;
  readonly high: number;
  /** Bends that a stone makes between its foot and its head. */
  readonly bends?: number;
  /** How long its stones are, from and to. */
  readonly wide?: readonly [number, number];
  /** A thin line of something else, that is let in between two courses. */
  readonly line?: boolean;
}

/** Levels into rows. */
export const rows = (...levels: readonly number[]): Row[] =>
  levels.slice(1).map((high, i) => ({ low: levels[i] ?? 0, high }));

/**
 * Dresses any face, flat or bent, with cut stones that follow it. No two are as long, their joints
 * stand a little out of true, their edges are worn round, and some have lost a corner. Between them
 * lies mortar. It is seen from the front alone, so it belongs before rock.
 */
export function laid(
  m: Mason,
  face: Surface,
  {
    from,
    to,
    rows: courses,
    wide = [1.4, 2.7],
    bends = () => [],
    gaps = [],
    hidden,
    colour,
    lost = 0,
    ring = false,
    shift = 0,
    joint = 0.012,
    edge = 0.035,
    deep = 0.06,
    proud = 0.05,
    wear = 0.09,
    mortar = 0x333e47,
    seed = 1,
  }: {
    readonly from: number;
    readonly to: number;
    readonly rows: readonly Row[];
    readonly wide?: readonly [number, number];
    /**
     * Where a stone that lies between two places along the wall has to bend to follow it. The rows
     * over and under it bend at the same ones, so that nothing gapes between them.
     */
    readonly bends?: (from: number, to: number) => readonly number[];
    readonly gaps?: readonly Gap[];
    /** Nobody can see a stone here, because something else stands against it. */
    readonly hidden?: (along: number, up: number) => boolean;
    readonly colour: (row: number, chance: number) => number;
    /** How many of them have fallen out, as a part of one. */
    readonly lost?: number;
    /** It closes on itself, so that the joints at both ends are the same one. */
    readonly ring?: boolean;
    /** Every other course of a ring begins this much further on, so that not all of them close there. */
    readonly shift?: number;
    readonly joint?: number;
    readonly edge?: number;
    /** How far back the mortar lies. */
    readonly deep?: number;
    /** By how much one stands out before another at most. */
    readonly proud?: number;
    readonly wear?: number;
    readonly mortar?: number;
    readonly seed?: number;
  },
) {
  const middle = face((from + to) / 2, courses[0]?.low ?? 0, 0);
  const first = ((courses[0]?.low ?? 0) + (courses[0]?.high ?? 1)) / 2;
  // Right on a bend of it the answer can be wrong, so three places are asked.
  const asked = [0.5, 0.41, 0.23].map((k) => facing(face, from + (to - from) * k, first));
  const way = Math.sign(asked.reduce((sum, one) => sum + one, 0));
  const lay = (
    [a, b]: readonly [number, number],
    [low, high]: readonly [number, number],
    [lean, tilt]: readonly [number, number],
    row: number,
    { bends: up = 1, line = false }: Row,
  ) => {
    if (b - a < 0.05 || high - low < 0.03) return;
    if (hidden?.(a, high) && hidden(b, high) && hidden((a + b) / 2, high)) return;
    const chance = roll(a * 1.7 + seed, low * 3.1, b);
    const gone = chance < lost;
    const parts = [0, ...bends(a, b).map((s) => (s - a) / (b - a)), 1];
    const many = parts.length - 1;
    const part = (i: number) => parts[i] ?? 1;
    const thin = min(1, (high - low) / 0.4, (b - a) / 0.4);
    const [gap, soft] = [joint * thin, edge * thin];
    const stand = line ? -0.012 : (roll(b, seed, low) - 0.5) * proud;
    const put = (s: number, t: number, inset: number, out: number): Vec3 => {
      const left = a + lean * (t - 0.5) + inset;
      const right = b + tilt * (t - 0.5) - inset;
      return face(left + (right - left) * s, low + inset + (high - low - 2 * inset) * t, out);
    };
    /** Once round the edge, anticlockwise from the front. */
    const round = (inset: number, out: number, chips = false) => {
      const points: Vec3[] = [];
      const add = (s: number, t: number, corner: number) => {
        const off = chips && corner >= 0 && roll(corner + row, a, b) < wear;
        const by = off ? 0.05 + 0.13 * roll(corner, b, low) : 0;
        points.push(put(s, t, inset + by * thin, out - by * 0.45));
      };
      for (let i = 0; i < many; i++) add(part(i), 0, i ? -1 : 0);
      for (let i = 0; i < up; i++) add(1, i / up, i ? -1 : 1);
      for (let i = 0; i < many; i++) add(part(many - i), 1, i ? -1 : 2);
      for (let i = 0; i < up; i++) add(0, 1 - i / up, i ? -1 : 3);
      return points;
    };
    const paint = gone ? mortar : colour(row, roll(low, a, seed));
    const back = gone ? deep + 0.05 : 0;
    const shade = 0.94 + 0.12 * roll(a, b, seed);
    const band = (
      near: readonly Vec3[],
      far: readonly Vec3[],
      paint: number,
      [low, high]: readonly [number, number],
      loose: boolean,
    ) => {
      near.forEach((p, i) => {
        const k = (i + 1) % near.length;
        const quad = [p, near[k], far[k], far[i]].filter((at) => at !== undefined);
        if (way < 0) quad.reverse();
        m.face(quad, paint, way < 0 ? [high, high, low, low] : [low, low, high, high], loose);
      });
    };
    const inner = round(gap + soft, gone ? -back : stand, !gone && !line);
    // The joint is a groove that gets darker to its bottom, where the next stone begins.
    band(
      round(-max(gap, 0.05), -deep - 0.03),
      inner,
      paint,
      gone ? [0.7, 0.8] : [0.34, shade],
      line,
    );
    const at = (i: number, j: number): Vec3 => {
      const n = 2 * (many + up);
      // On the edge of the front it is the same point as in the ring round it.
      if (j === 0) return inner[i] ?? middle;
      if (i === many) return inner[many + j] ?? middle;
      if (j === up) return inner[2 * many + up - i] ?? middle;
      if (i === 0) return inner[(n - j) % n] ?? middle;
      return put(part(i), j / up, gap + soft, gone ? -back : stand);
    };
    for (let i = 0; i < many; i++)
      for (let j = 0; j < up; j++) {
        const quad = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        m.face(way < 0 ? quad.reverse() : quad, paint, [gone ? 0.8 : 1.04 * shade], line);
      }
  };
  m.within([middle[0], middle[2]], () => {
    courses.forEach((course, row) => {
      const { low, high, line } = course;
      const [short, long] = course.wide ?? wide;
      const on = row % 2 ? shift : 0;
      const [begin, stop] = [from + on, to + on];
      const joints = [begin];
      while ((joints.at(-1) ?? stop) < stop - short * 0.4) {
        const last = joints.at(-1) ?? begin;
        // The first one of every other course is short, so that no joint stands on another.
        const own = last === begin && row % 2 && !on ? 0.55 : 1;
        joints.push(last + own * (short + (long - short) * roll(row + seed, last, low)));
      }
      const [first, end] = [begin, joints.at(-1) ?? stop];
      // Stretched until the last one ends where the wall does.
      const fit = joints.map((s) => first + ((s - first) * (stop - first)) / (end - first || 1));
      const lean = fit.map((s, i) => {
        if (line || i === 0 || i === fit.length - 1) return 0;
        const most = min(0.16, (high - low) * 0.14);
        return (roll(s, row, seed) - 0.5) * 2 * most;
      });
      if (ring) lean[0] = lean[lean.length - 1] = 0;
      for (let i = 1; i < fit.length; i++) {
        const [a, b] = [fit[i - 1] ?? 0, fit[i] ?? 0];
        const [p, q] = [lean[i - 1] ?? 0, lean[i] ?? 0];
        let spans: (readonly [number, number, number, number])[] = [[a, b, low, high]];
        for (const gap of gaps)
          spans = spans.flatMap(([u, v, r, s]) => {
            if (gap.to <= u || gap.from >= v || gap.high <= r || gap.low >= s)
              return [[u, v, r, s] as const];
            const mid = [max(u, gap.from), min(v, gap.to)] as const;
            return [
              [u, min(v, gap.from), r, s] as const,
              [max(u, gap.to), v, r, s] as const,
              [...mid, max(r, gap.high), s] as const,
              [...mid, r, min(s, gap.low)] as const,
            ];
          });
        for (const [u, v, r, s] of spans) {
          const whole = r === low && s === high;
          lay([u, v], [r, s], [whole && u === a ? p : 0, whole && v === b ? q : 0], row, course);
        }
      }
    });
  });
}

/** One if along, up and out go round the way that faces are wound in, and minus one if not. */
function facing(face: Surface, along: number, up: number): number {
  const p = face(along, up, 0);
  const to = (q: Vec3): Vec3 => [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  const [a, b, c] = [
    to(face(along + 0.01, up, 0)),
    to(face(along, up + 0.01, 0)),
    to(face(along, up, 0.01)),
  ];
  const turn =
    (a[1] * b[2] - a[2] * b[1]) * c[0] +
    (a[2] * b[0] - a[0] * b[2]) * c[1] +
    (a[0] * b[1] - a[1] * b[0]) * c[2];
  return turn < 0 ? -1 : 1;
}

/** Those of the places that lie well between two others. */
export const among = (places: readonly number[], from: number, to: number) =>
  places.filter((s) => s > from + 0.08 && s < to - 0.08);

/** So many bends round a corner, from where it begins to where it ends. */
export const corner = (from: number, long: number, many: number) =>
  Array.from({ length: many + 1 }, (_, i) => from + (long * i) / many);

/** In how many pieces of about this length something is cut. */
export const pieces = (long: number, each: number) => max(1, Math.round(abs(long) / each));

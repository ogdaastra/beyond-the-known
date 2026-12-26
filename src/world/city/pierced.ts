import type { Vec3 } from '../../contracts';
import { among, laid, pieces, type Row, type Surface } from './laid';
import { tone, type Mason } from './mason';
import { outline, oval, upright } from './upright';

const { abs, ceil, cos, exp, hypot, max, min, PI, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Along a wall from its middle, how high, and how far to its front. */
export type Place = (u: number, y: number, v: number) => Vec3;

/** An opening, that stands on the ground and closes to a point somewhere over it. */
export interface Hole {
  readonly low: number;
  readonly high: number;
  /** Half as wide as it is at this height, and how far its middle has gone aside. */
  readonly wide: (y: number) => number;
  readonly aside?: (y: number) => number;
  /** How far it goes in. Without this it goes all the way through. */
  readonly into?: number;
  /** A line of metal goes round it. */
  readonly rim?: boolean;
}
export interface Wall {
  /** Half as long as it is, and half as thick. */
  readonly half: number;
  readonly deep: number;
  readonly foot: number;
  /** How high it is at each place along it. */
  readonly top: (u: number) => number;
  /** Heights where one course ends and the next begins. They are drawn out to reach the top. */
  readonly levels: readonly number[];
  readonly hole?: Hole;
  readonly wide?: readonly [number, number];
  readonly paints: readonly number[];
  readonly head?: number;
  /** How much thicker it is at its foot. */
  readonly skirt?: number;
  readonly seed?: number;
  /** How long each straight piece of it is, where the wall itself is bent. */
  readonly straight?: number;
  /** Nobody can see it here: so far along, so high, and on its front or its back. */
  readonly hidden?: (u: number, y: number, front: boolean) => boolean;
}

/**
 * A wall of cut stone that can be walked round: its ends are round, its top may rise and fall, and
 * the stones beside an opening are cut to its curve.
 */
export function pierced(
  m: Mason,
  place: Place,
  {
    half,
    deep,
    foot,
    top,
    levels,
    hole,
    paints,
    head = tone.pale,
    wide = [1.4, 2.6],
    skirt = 0.12,
    seed = 1,
    straight = hole ? 2.2 : 1.7,
    hidden,
  }: Wall,
) {
  const nose = min(deep * 0.8, half * 0.4);
  const reach = half - nose;
  const [end, long] = [nose * 1.3, 2 * reach];
  const all = 2 * end + long;
  const [sill, close] = [hole?.low ?? 0, hole?.high ?? 0];
  const most = hole?.wide(sill) ?? 0;
  const part = most / long;
  const lids = hole ? [0.5 - part, 0.5 + part].map((t) => end + t * long) : [];
  const parts = max(1, pieces(long, straight));
  const own = oval(end, long, end < 0.5 ? 2 : 3, parts);
  // A bend close beside an edge of the opening gives way to it.
  const corners = [...own.filter((s) => lids.every((lid) => abs(lid - s) > 0.09)), ...lids].sort(
    (a, b) => a - b,
  );
  const last = levels.at(-1) ?? 1;
  /** The opening here: its left and its right edge. */
  const lips = (y: number): readonly [number, number] => {
    if (!hole) return [0, 0];
    const held = max(sill, min(close, y));
    // Over it the stones go back to standing upright.
    const back = max(0, min(1, (y - close) / 2.4));
    const w = mix(hole.wide(held), most, back);
    const c = mix(hole.aside?.(held) ?? 0, 0, back);
    return [c - w, c + w];
  };
  const point = (t: number, side: number, tip: number, y: number, out: number): Vec3 => {
    const swell = skirt * exp(-max(0, y - foot - 0.7) / 0.9);
    const [a, b] = lips(y);
    const q = t - 0.5;
    const u = !hole
      ? 2 * q * reach
      : q < -part
        ? mix(-reach, a, (t || 0) / (0.5 - part))
        : q > part
          ? mix(b, reach, (q - part) / (0.5 - part))
          : mix(a, b, (q + part) / (2 * part));
    const much = out / (hypot(tip, side) || 1);
    return place(u + tip * (nose + swell + much), y, side * (deep + swell + much));
  };
  // Its top goes straight from bend to bend, so that a joint between two of them stays under the head.
  const crest = corners.map((s) => {
    const { t, nose: tip } = outline(s, end, long);
    const u = (2 * t - 1) * reach + tip * nose;
    return [u, top(u)] as const;
  });
  const crown = (u: number) => {
    const next = crest.findIndex(([at]) => at >= u);
    const [a, b] = [crest[max(0, next - 1)], crest.at(next)];
    if (!a || !b) return top(u);
    return b[0] - a[0] < 1e-6 ? b[1] : mix(a[1], b[1], (u - a[0]) / (b[0] - a[0]));
  };
  // The courses keep level beside an opening, and are drawn out over it.
  const from = hole ? close : foot + 0.3 * (last - foot);
  const drawn = (u: number, y: number) =>
    y <= from ? y : from + ((y - from) * (crown(u) - from)) / (last - from);
  const face: Surface = (s, y, out) => {
    const around = ((s % (2 * all)) + 2 * all) % (2 * all);
    const { t, side, nose: tip } = outline(around, end, long);
    const u = (2 * t - 1) * reach + tip * nose;
    return point(t, side, tip, drawn(u, y), out);
  };
  const courses = levels.slice(1).map((high, i): Row => ({ low: levels[i] ?? 0, high }));
  const through = hole && hole.into === undefined;
  upright(m, face, {
    ...{ half: corners, rows: courses, wide, seed, shift: 0.45 * wide[0] },
    ...(hidden && {
      hidden: (s: number, y: number) => {
        const { t, nose: tip } = outline(s % (2 * all), end, long);
        const u = (2 * t - 1) * reach + tip * nose;
        return hidden(u, drawn(u, y), s % (2 * all) < all);
      },
    }),
    gaps: hole
      ? [0, ...(through ? [all] : [])].map((on) => ({
          ...{ from: on + (lids[0] ?? 0), to: on + (lids[1] ?? 0) },
          ...{ low: foot - 1, high: close },
        }))
      : [],
    colour: (row, chance) =>
      paints[
        min(paints.length - 1, Math.floor((0.75 * chance + 0.05 * (row % 5)) * paints.length))
      ] ?? tone.slate,
    head: () => head,
  });
  if (!hole) return;

  // Up one side of the opening and down the other.
  const ys = levels.filter((y) => y > sill && y < close - 0.02);
  const climb = [sill, ...ys, close].flatMap((y, i, own) => {
    const next = own[i + 1];
    if (next === undefined) return [y];
    const many = ceil((next - y) / 1.1);
    return Array.from({ length: many }, (_, k) => mix(y, next, k / many));
  });
  const edge = (n: number, side: number, inset = 0, out = 0) => {
    const right = n >= climb.length;
    const y = climb[right ? 2 * climb.length - 1 - n : n] ?? sill;
    return point(0.5 + (right ? 1 : -1) * (part + inset), side, 0, y, out);
  };
  const count = 2 * climb.length - 1;
  const heart = (n: number) => {
    const y = climb[n >= climb.length ? 2 * climb.length - 1 - n : n] ?? sill;
    const [a, b] = lips(y);
    return [(a + b) / 2, y] as const;
  };
  const [ox, , oz] = place(0, 0, 0);
  if (through)
    m.within([ox, oz], () => {
      const deepest = pieces(2 * deep, 1.3);
      for (let n = 1; n <= count; n++)
        for (let k = 1; k <= deepest; k++) {
          const at = (i: number, j: number): Vec3 => {
            const [p, q] = [edge(i, 1), edge(i, -1)];
            return [0, 1, 2].map((e) => mix(p[e] ?? 0, q[e] ?? 0, j / deepest)) as unknown as Vec3;
          };
          const quad = [at(n - 1, k - 1), at(n, k - 1), at(n, k), at(n - 1, k)];
          // It looks at the middle of the opening, so what lies behind it is away from there.
          const [u, y] = heart(n - 0.5 < climb.length ? n - 1 : n);
          const [mx, my, mz] = place(u, y, 0);
          const c = [0, 1, 2].map((e) => quad.reduce((sum, p) => sum + (p[e] ?? 0) / 4, 0));
          const behind: Vec3 = [
            2 * (c[0] ?? 0) - mx,
            2 * (c[1] ?? 0) - my + 0.4,
            2 * (c[2] ?? 0) - mz,
          ];
          m.outward(quad, behind, paints[(n + k) % paints.length] ?? tone.slate, 0.86);
        }
    });
  else {
    const into = hole.into ?? 0;
    laid(
      m,
      (s, y, out) => {
        const [a, b] = lips(min(y, close));
        const [w, c] = [(b - a) / 2, (a + b) / 2];
        const turn = max(0, min(PI, s));
        const r = into * max(0, min(1, (w - 0.035) / (most - 0.035))) ** 0.5;
        return place(c - (w - out) * cos(turn), y, deep - (r - out) * sin(turn));
      },
      {
        ...{ from: 0, to: PI, wide: [0.9, 1.5], seed: seed + 5, joint: 0.006, proud: 0.02 },
        rows: [...climb.slice(0, -1).filter((_, i) => i % 2 === 0), close, close + 0.16]
          .map((high, i, own): Row => ({ low: own[i - 1] ?? sill - 0.3, high }))
          .filter(({ low, high }) => high - low > 0.05),
        bends: (from, to) =>
          among(
            Array.from({ length: 9 }, (_, i) => ((i + 1) * PI) / 10),
            from,
            to,
          ),
        colour: (_, chance) => (chance > 0.5 ? 0x7d7690 : 0x868098),
      },
    );
  }
  if (hole.rim)
    m.within([ox, oz], () => {
      const ring = [
        [-0.01, 0.0],
        [-0.01, 0.055],
        [0.035, 0.06],
        [0.045, 0.02],
      ].map(([a = 0, b = 0]) => [a / long, b] as const);
      for (let n = 1; n <= count; n++)
        for (let k = 1; k < ring.length; k++) {
          const at = (i: number, j: number) => edge(i, 1, ring[j]?.[0] ?? 0, ring[j]?.[1] ?? 0);
          m.outward(
            [at(n - 1, k - 1), at(n, k - 1), at(n, k), at(n - 1, k)],
            edge(n, 1, 0.02 / long, -0.05),
            k === 2 ? tone.bright : tone.alloy,
            1,
            true,
          );
        }
    });
}

/** Keeps its width up to a shoulder, and then sweeps over to a point. */
export const swept = (wide: number, shoulder: number, close: number) => (y: number) => {
  const t = max(0, min(1, (y - shoulder) / (close - shoulder)));
  return max(0.04, wide * (1 - t ** 1.7) ** 0.8 - 0.02 * abs(t));
};

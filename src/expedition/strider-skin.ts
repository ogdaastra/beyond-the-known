import { Vector3 } from 'three';
import type { Vec3 } from '../contracts';
import { loop } from './fittings';
import { sectionPoint, type Forge, type Station } from './forge';

/**
 * The body of the Strider as one smooth skin with rounded windows cut into it. A place on it has
 * two numbers: metres along the hull, and metres round its middle section from the ridge of the
 * roof, to the right if they are above 0.
 */
export type Spot = readonly [along: number, round: number];

const SQUARE = 4.5;
/** The middle stretch, that every other section narrows from. */
const [LOW, HIGH, HALF] = [0.86, 2.76, 1.4];
/** From the hull to its lining. */
export const WALL = 0.09;

const section = (x: number, half: number, low: number, high: number, square = SQUARE) => ({
  ...{ x, half, low, high, square },
});
/** From the nose to the stern. */
const stations: readonly Required<Station>[] = [
  section(2.64, 0.72, 0.8, 1.02, 2.5),
  section(2.625, 0.9, 0.74, 1.08, 2.7),
  section(2.58, 1.06, 0.7, 1.15, 3),
  section(2.5, 1.18, 0.69, 1.23, 3.3),
  section(2.38, 1.27, 0.72, 1.36, 3.7),
  section(2.22, 1.32, 0.76, 1.6, 4),
  section(2.0, 1.36, 0.81, 1.92, 4.3),
  section(1.75, 1.385, 0.85, 2.22),
  section(1.5, HALF, LOW, 2.47),
  section(1.28, HALF, LOW, 2.61),
  section(1.05, HALF, LOW, 2.69),
  section(0.7, HALF, LOW, 2.74),
  section(0.2, HALF, LOW, HIGH),
  section(-1.4, HALF, LOW, HIGH),
  section(-1.9, 1.398, LOW, 2.755),
  section(-2.2, 1.385, 0.87, 2.73, 4.4),
  section(-2.36, 1.35, 0.89, 2.69, 4.2),
  section(-2.45, 1.29, 0.93, 2.62, 4),
  section(-2.495, 1.2, 0.98, 2.53, 3.9),
];
export const [BOW, STERN] = [2.64, -2.495];

/** A smooth line through some numbers that never swings past them. */
function smoothly(at: readonly number[], value: readonly number[]): (x: number) => number {
  const slopes = at.map((_, i) => {
    const step = (k: number) =>
      ((value[k + 1] ?? 0) - (value[k] ?? 0)) / ((at[k + 1] ?? 1) - (at[k] ?? 0));
    if (i === 0) return step(0);
    if (i === at.length - 1) return step(i - 1);
    const [before, after] = [step(i - 1), step(i)];
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return (x) => {
    let i = 0;
    while (i + 2 < at.length && x > (at[i + 1] ?? 0)) i++;
    const [from = 0, to = 1] = [at[i], at[i + 1]];
    const span = to - from;
    const t = Math.max(0, Math.min(1, (x - from) / span));
    const [a = 0, b = 0, m = 0, n = 0] = [value[i], value[i + 1], slopes[i], slopes[i + 1]];
    const [s, u] = [t * t, t * t * t];
    return (
      a * (2 * u - 3 * s + 1) +
      m * span * (u - 2 * s + t) +
      b * (3 * s - 2 * u) +
      n * span * (u - s)
    );
  };
}
const sorted = [...stations].reverse();
const line = (of: (station: Required<Station>) => number) =>
  smoothly(
    sorted.map(({ x }) => x),
    sorted.map(of),
  );
const lines = {
  half: line((s) => s.half),
  low: line((s) => s.low),
  high: line((s) => s.high),
  square: line((s) => s.square),
};
export const sectionAt = (x: number): Required<Station> => ({
  x,
  half: lines.half(x),
  low: lines.low(x),
  high: lines.high(x),
  square: lines.square(x),
});

/** Angles round the section against metres round the middle one, from the ridge down the right. */
const STEPS = 720;
const middle = section(0, HALF, LOW, HIGH);
const metres: number[] = [0];
for (let i = 1; i <= STEPS; i++) {
  const [a, b] = [i - 1, i].map((k) => sectionPoint(middle, Math.PI / 2 - (k / STEPS) * Math.PI));
  if (a && b) metres.push((metres[i - 1] ?? 0) + Math.hypot(a[1] - b[1], a[2] - b[2]));
}
/** All the way round to the middle of the floor. */
export const KEEL = metres[STEPS] ?? 0;
function angleOf(round: number): number {
  const far = Math.min(KEEL, Math.abs(round));
  let [low, high] = [0, STEPS];
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if ((metres[mid] ?? 0) <= far) low = mid;
    else high = mid;
  }
  const [a = 0, b = 1] = [metres[low], metres[high]];
  const turn = ((low + (far - a) / Math.max(1e-9, b - a)) / STEPS) * Math.PI;
  return Math.PI / 2 - Math.sign(round || 1) * turn;
}
/** Metres round to a height on the side of the middle section, and to a place across its roof. */
export function roundTo(y: number): number {
  const s = (y - (LOW + HIGH) / 2) / ((HIGH - LOW) / 2);
  return metresAt(Math.asin(Math.sign(s) * Math.min(1, Math.abs(s)) ** (SQUARE / 2)));
}
export const acrossTo = (z: number, floor = false): number =>
  metresAt(Math.acos((z / HALF) ** (SQUARE / 2)) * (floor ? -1 : 1));
function metresAt(angle: number): number {
  const at = ((Math.PI / 2 - angle) / Math.PI) * STEPS;
  const i = Math.max(0, Math.min(STEPS - 1, Math.floor(at)));
  const [a = 0, b = 0] = [metres[i], metres[i + 1]];
  return a + (b - a) * (at - i);
}

const [p, q, r] = [new Vector3(), new Vector3(), new Vector3()];
const surface = (x: number, round: number): Vec3 => sectionPoint(sectionAt(x), angleOf(round));
/** Which way the skin faces there. */
export function outOf([x, round]: Spot): Vec3 {
  const e = 0.004;
  const [fore, aft] = [Math.min(BOW, x + e), Math.max(STERN, x - e)];
  p.set(...surface(fore, round)).sub(q.set(...surface(aft, round)));
  // A step round it never falls onto one of the quarter points, where the corner is too tight.
  q.set(...surface(x, round + e)).sub(r.set(...surface(x, round - e)));
  return q.cross(p).normalize().toArray();
}
/** A place on the skin, or `deep` metres in from it. */
export function onSkin(spot: Spot, deep = 0): Vec3 {
  const at = surface(...spot);
  if (!deep) return at;
  const out = outOf(spot);
  return [at[0] - out[0] * deep, at[1] - out[1] * deep, at[2] - out[2] * deep];
}

// ---------------------------------------------------------------------------------- Windows

export interface Pane {
  readonly fore: number;
  readonly aft: number;
  /** Metres round to both of its edges, the smaller one first. */
  readonly from: number;
  readonly to: number;
  readonly corner: number;
}
const lights = (fore: number, aft: number, low: number, high: number, corner: number): Pane[] => {
  const [from, to] = [roundTo(high), roundTo(low)];
  return [
    { fore, aft, from, to, corner },
    { fore, aft, from: -to, to: -from, corner },
  ];
};
/** The windscreen goes right across, with a small light beside it and two windows in each side. */
export const panes: readonly Pane[] = [
  { fore: 2.4, aft: 1.42, from: -acrossTo(1.17), to: acrossTo(1.17), corner: 0.17 },
  ...lights(2.15, 1.5, 1.76, 2.32, 0.13),
  ...lights(1.18, 0.14, 1.38, 2.26, 0.14),
  ...lights(-0.4, -1.26, 1.58, 2.26, 0.14),
];

/** Round the edge of a window, `grow` metres outside it. Always the same number of points. */
export function outline({ fore, aft, from, to, corner }: Pane, grow = 0, long = 5): Spot[] {
  const points: Spot[] = [];
  const radius = corner + grow;
  const [x0, x1] = [aft - grow, fore + grow];
  const [w0, w1] = [from - grow, to + grow];
  const corners = [
    [x1 - radius, w1 - radius, 0],
    [x0 + radius, w1 - radius, 1],
    [x0 + radius, w0 + radius, 2],
    [x1 - radius, w0 + radius, 3],
  ] as const;
  const bend = 5;
  for (const [i, [x, w, turn]] of corners.entries()) {
    for (let k = 0; k <= bend; k++) {
      const a = (turn + k / bend) * (Math.PI / 2);
      points.push([x + radius * Math.cos(a), w + radius * Math.sin(a)]);
    }
    // The straight stretch to the next corner may still follow a bend of the hull.
    const [last, next] = [points.at(-1), corners[(i + 1) % 4]];
    if (!last || !next) continue;
    const a = next[2] * (Math.PI / 2);
    const to_: Spot = [next[0] + radius * Math.cos(a), next[1] + radius * Math.sin(a)];
    const many = i % 2 ? Math.max(long, Math.ceil((to - from) / 0.13)) : long;
    for (let k = 1; k < many; k++)
      points.push([
        last[0] + ((to_[0] - last[0]) * k) / many,
        last[1] + ((to_[1] - last[1]) * k) / many,
      ]);
  }
  return points;
}

function centreOf(points: readonly Spot[]): Spot {
  const halfway = (k: 0 | 1) => {
    const values = points.map((point) => point[k]);
    return (Math.min(...values) + Math.max(...values)) / 2;
  };
  return [halfway(0), halfway(1)];
}
/**
 * Fills the gap between two loops that lie one inside the other, whatever each is made of.
 * The outer one has to be in sight of the middle of the inner one all the way round.
 */
export function zipper(
  outer: readonly Spot[],
  inner: readonly Spot[],
  put: (a: Spot, b: Spot, c: Spot) => void,
): void {
  const centre = centreOf(inner);
  const spread = (points: readonly Spot[]) =>
    ([0, 1] as const).map((k) =>
      Math.max(1e-6, ...points.map((point) => Math.abs(point[k] - centre[k]))),
    );
  const ordered = (points: readonly Spot[]) => {
    const [wide = 1, tall = 1] = spread(points);
    return points
      .map((point) => {
        const a = Math.atan2((point[1] - centre[1]) / tall, (point[0] - centre[0]) / wide);
        return { point, at: (a / (Math.PI * 2) + 1) % 1 };
      })
      .sort((a, b) => a.at - b.at);
  };
  const [out, in_] = [ordered(outer), ordered(inner)];
  const get = (list: typeof out, i: number) => {
    const one = list[i % list.length];
    return {
      point: one?.point ?? ([0, 0] as const),
      at: (one?.at ?? 0) + Number(i >= list.length),
    };
  };
  let [i, j] = [0, 0];
  while (i < out.length || j < in_.length) {
    const [a, b] = [get(out, i), get(in_, j)];
    const [c, d] = [get(out, i + 1), get(in_, j + 1)];
    if (j >= in_.length || (i < out.length && c.at <= d.at)) {
      put(a.point, c.point, b.point);
      i++;
    } else {
      put(a.point, d.point, b.point);
      j++;
    }
  }
}

/** How a patch of skin is drawn. */
export interface Sheet {
  /** Lines along the hull and round one side of it, besides those that the windows need. */
  readonly along: readonly number[];
  readonly round: readonly number[];
  readonly deep: number;
  readonly inward: boolean;
  /** One flat tint for each cell, so that stripes stay crisp. Null leaves it open. */
  readonly paint: (along: number, round: number, at: Vec3) => number | null;
  /** The windows are let into it with this much skin of their own round them. */
  readonly rim?: number;
}
const unique = (values: readonly number[]) =>
  [...values].sort((a, b) => a - b).filter((v, i, all) => !i || v - (all[i - 1] ?? 0) > 1e-5);

/** Draws the skin with its windows left open. */
export function skin(f: Forge, sheet: Sheet): void {
  const { deep, inward, paint, rim = 0.06 } = sheet;
  const patches = panes.map((pane) => ({
    pane,
    ...{ aft: pane.aft - rim, fore: pane.fore + rim, from: pane.from - rim, to: pane.to + rim },
  }));
  const [first = 0, last = 0] = [Math.min(...sheet.along), Math.max(...sheet.along)];
  const xs = unique([
    ...sheet.along,
    ...patches.flatMap(({ aft, fore }) => [aft, fore]).filter((x) => x > first && x < last),
  ]);
  const ws = unique([
    ...sheet.round.flatMap((w) => [w, -w]),
    ...patches.flatMap(({ from, to }) => [from, to]),
  ]);
  const inside = (x: number, w: number) =>
    patches.find(({ aft, fore, from, to }) => x > aft && x < fore && w > from && w < to);
  const point = (spot: Spot) => onSkin(spot, deep);
  const three = (a: Spot, b: Spot, c: Spot, tint: number) => {
    const [i, j, k] = [point(a), point(b), point(c)];
    // Whichever way the loops ran, the face looks out of the hull, or into the room.
    const flat = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (flat > 0 === inward) f.face(i, j, k, tint);
    else f.face(i, k, j, tint);
  };
  for (let i = 0; i + 1 < xs.length; i++)
    for (let j = 0; j + 1 < ws.length; j++) {
      const [x0 = 0, x1 = 0, w0 = 0, w1 = 0] = [xs[i], xs[i + 1], ws[j], ws[j + 1]];
      const [x, w] = [(x0 + x1) / 2, (w0 + w1) / 2];
      if (inside(x, w)) continue;
      const tint = paint(x, w, onSkin([x, w], deep));
      if (tint === null) continue;
      const [a, b, c, d] = [point([x0, w0]), point([x1, w0]), point([x1, w1]), point([x0, w1])];
      if (inward) f.quad(a, b, c, d, [tint]);
      else f.quad(d, c, b, a, [tint]);
    }
  for (const { pane, aft, fore, from, to } of patches) {
    if (fore > last) continue;
    const [across, down] = [
      xs.filter((x) => x >= aft - 1e-6 && x <= fore + 1e-6),
      ws.filter((w) => w >= from - 1e-6 && w <= to + 1e-6),
    ];
    const edge: Spot[] = [
      ...across.flatMap((x): Spot[] => [
        [x, from],
        [x, to],
      ]),
      ...down.slice(1, -1).flatMap((w): Spot[] => [
        [aft, w],
        [fore, w],
      ]),
    ];
    zipper(edge, outline(pane), (a, b, c) => {
      const [x, w] = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
      const tint = paint(x, w, onSkin([x, w], deep));
      if (tint !== null) three(a, b, c, tint);
    });
  }
}

/** The thickness of the wall, all round every opening in it. */
export function reveals(f: Forge, tint: number, from: number, to: number): void {
  for (const pane of panes) {
    const edge = outline(pane);
    for (const [i, a] of edge.entries()) {
      const b = edge[(i + 1) % edge.length];
      if (b) f.quad(onSkin(b, from), onSkin(a, from), onSkin(a, to), onSkin(b, to), [tint]);
    }
  }
}
/** A strip of rubber that holds the glass, `deep` in the wall. */
export function gaskets(
  f: Forge,
  tint: number,
  deep: number,
  size: { across: number; along: number; grow: number },
): void {
  for (const pane of panes) {
    const edge = outline(pane, size.grow);
    loop(
      f,
      tint,
      edge.map((spot) => onSkin(spot, deep)),
      edge.map(outOf),
      { ...size, half: true },
    );
  }
}

/** The glass itself, with the way that it faces. */
export function glazing(deep: number): { readonly at: number[]; readonly out: number[] } {
  const [at, out]: [number[], number[]] = [[], []];
  for (const pane of panes) {
    const edge = outline(pane, 0.01);
    const centre: Spot = [(pane.fore + pane.aft) / 2, (pane.from + pane.to) / 2];
    const rings = [1, 0.82, 0.58, 0.3, 0].map((share) =>
      edge.map(([x, w]): Spot => [
        centre[0] + (x - centre[0]) * share,
        centre[1] + (w - centre[1]) * share,
      ]),
    );
    for (let row = 0; row + 1 < rings.length; row++)
      for (let i = 0; i < edge.length; i++) {
        const next = (i + 1) % edge.length;
        const [a, b, c, d] = [
          rings[row]?.[i],
          rings[row]?.[next],
          rings[row + 1]?.[next],
          rings[row + 1]?.[i],
        ];
        if (!a || !b || !c || !d) continue;
        const faces = row + 2 < rings.length ? [a, c, b, a, d, c] : [a, d, b];
        for (const spot of faces) {
          at.push(...onSkin(spot, deep));
          out.push(...outOf(spot));
        }
      }
  }
  return { at, out };
}

import type { Vec3 } from '../contracts';

/**
 * Where the moving and lit parts of the scanner sit on its model, in metres round the grip. The
 * model is made from the same numbers in tools/asset-pipeline/scanner.ts.
 */
export const SCANNER = {
  /** Height of the middle of the body, and of the eye that the light comes out of. */
  axis: 0.078,
  /** The glass of that eye. */
  lens: -0.141,
  /** The pane over the hand. It leans back so that it faces the eyes. */
  pane: { y: 0.123, z: -0.016, lean: -0.42, wide: 0.106, high: 0.058 },
} as const;

/**
 * The body from above, in millimetres: a horseshoe, open to the front. Each row is one cut through
 * it, from the middle of its back to the tip of the right arm. The left is its mirror. A cut goes
 * from the outer edge to the inner one, and has half a height, how far it hangs under the axis, and
 * how square it is.
 */
const cuts = [
  // Outer x and z, inner x and z, height, drop, square.
  [0, -6, 0, -126, 25, 0, 2.6],
  [24, -9.5, 9.5, -128, 25, 0, 2.6],
  [40, -25, 18, -134, 25, 0, 2.6],
  [49.5, -54, 25, -144, 24.6, 0, 2.6],
  [56, -93, 29.5, -158, 23.8, 0.3, 2.6],
  [60, -135, 32.5, -177, 22, 1, 2.6],
  [60, -179, 34, -201, 19.4, 2.2, 2.6],
  [55, -221, 33, -228, 16, 3.8, 2.6],
  [46.5, -254, 30.5, -254, 12, 5.4, 2.5],
  [41.5, -265, 30, -264, 9.4, 6.2, 2.4],
] as const;
/** The number of the last cut, at the tip of an arm. */
export const TIP = cuts.length - 1;

/** One cut through the body, from -TIP at the tip of the left arm to TIP at that of the right. */
export interface Cut {
  readonly outer: readonly [x: number, z: number];
  readonly inner: readonly [x: number, z: number];
  readonly high: number;
  /** Height of its middle. */
  readonly y: number;
  readonly square: number;
}
export function cut(at: number): Cut {
  const side = at < 0 ? -1 : 1;
  const far = Math.min(TIP, Math.abs(at));
  const i = Math.min(TIP - 1, Math.floor(far));
  const t = far - i;
  const read = (row: number, column: number): number => {
    // Past the middle of the back it goes on into the other arm.
    const mirrored = row < 0 && (column === 0 || column === 2) ? -1 : 1;
    if (row > TIP) return 2 * read(TIP, column) - read(TIP - 1, column);
    return mirrored * (cuts[Math.abs(row)]?.[column] ?? 0);
  };
  const curve = (column: number): number => {
    const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((row) => read(row, column)) as [
      number,
      number,
      number,
      number,
    ];
    return b + (t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))) / 2;
  };
  return {
    outer: [side * curve(0), curve(1)],
    inner: [side * curve(2), curve(3)],
    high: curve(4),
    y: SCANNER.axis * 1000 - curve(5),
    square: curve(6),
  };
}

/** A point of a cut: how far from its middle to the outer edge (1) or the inner one (-1), and up. */
export function across({ outer, inner, high, y }: Cut, out: number, up: number): Vec3 {
  const mix = (axis: 0 | 1) =>
    (outer[axis] + inner[axis]) / 2 + ((outer[axis] - inner[axis]) / 2) * out;
  return [mix(0), y + high * up, mix(1)];
}
/** How far the other one goes, where a rounded cut has got that far along one of its axes. */
const bow = (share: number, square: number) =>
  Math.max(0, 1 - Math.min(1, Math.abs(share)) ** square) ** (1 / square);
/** On top of the body, that far from its inner edge. */
export function onTop(at: number, from: number): Vec3 {
  const one = cut(at);
  const wide = Math.hypot(one.outer[0] - one.inner[0], one.outer[1] - one.inner[1]);
  const out = (2 * from) / wide - 1;
  return across(one, out, bow(out, one.square));
}
/** On the inner face (-1) or the outer one (1), that far up or down as a share of the height. */
export function onFace(at: number, up: number, face: -1 | 1): Vec3 {
  const one = cut(at);
  return across(one, face * bow(up, one.square), up);
}

/** Where a small light sits: its middle, the way along the row, and the way that it faces. */
export interface Place {
  readonly at: Vec3;
  readonly along: Vec3;
  readonly out: Vec3;
}
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a: Vec3): Vec3 => {
  const long = Math.hypot(...a) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** A row of lights the same way apart, along `line`. `beside` is next to that, to face away from. */
function row(
  count: number,
  spans: readonly (readonly [from: number, to: number])[],
  line: (at: number) => Vec3,
  beside: (at: number) => Vec3,
): Place[] {
  const places: Place[] = [];
  const steps = 240;
  const each = count / spans.length;
  for (const [from, to] of spans) {
    const when = (i: number) => from + ((to - from) * i) / steps;
    const long = [0];
    for (let i = 1; i <= steps; i++)
      long.push((long[i - 1] ?? 0) + Math.hypot(...minus(line(when(i)), line(when(i - 1)))));
    for (let k = 0; k < each; k++) {
      const goal = ((k + 0.5) / each) * (long[steps] ?? 0);
      const at = when(long.findIndex((gone) => gone >= goal));
      const along = unit(minus(line(at + 0.02), line(at - 0.02)));
      const out = unit(cross(along, minus(beside(at), line(at))));
      const [x, y, z] = line(at);
      places.push({ at: [x / 1000, y / 1000, z / 1000], along, out });
    }
  }
  return places;
}

/** The rail of light on the inner face of both arms: the cuts it runs between, and its height. */
export const RAIL = { from: 1.9, to: 7.8, up: 0.3, down: -0.3, count: 28 } as const;
/** The track round the eye on top of the body, which fills up as something is recorded. */
export const TRACK = { to: 5.5, near: 9, far: 15, count: 14 } as const;

/** From the tip of the left arm round to the tip of the right one. */
export function railLights(): Place[] {
  const { from, to, up, down, count } = RAIL;
  const middle = (up + down) / 2;
  return row(
    count,
    [
      [-to, -from],
      [from, to],
    ],
    (at) => onFace(at, middle, -1),
    (at) => onFace(at, middle - 0.1, -1),
  );
}
export function trackLights(): Place[] {
  const { to, near, far, count } = TRACK;
  const middle = (near + far) / 2;
  return row(
    count,
    [[-to, to]],
    (at) => onTop(at, middle),
    (at) => onTop(at, middle + 1),
  );
}

import type { BufferGeometry, Matrix4 } from 'three';

/** What of a form is hard. */
export interface Shell {
  /** The largest pieces of the form, if there is more than one. */
  readonly pieces?: number;
  /** Something that bends is cut across, so many times for each metre-tall one. */
  readonly cuts?: number;
  /** Only the pieces that stand on the ground. */
  readonly foot?: true;
  /** A thicket with no large pieces is one round lump instead, as this share of its outline. */
  readonly whole?: number;
}

type Point = readonly [x: number, y: number, z: number];

/** Ways to look for the outermost corners of a part. Nobody could feel any more than these. */
const WAYS: readonly Point[] = [-2, -1, 0, 1, 2]
  .flatMap((x) => [-2, -1, 0, 1, 2].flatMap((y) => [-2, -1, 0, 1, 2].map((z): Point => [x, y, z])))
  .filter((way) => Math.max(...way.map(Math.abs)) === 2);

/** The pieces that a form is made of. A stack of slabs is one shape, and every slab its own piece. */
function piecesOf(geometry: BufferGeometry): [Point, Point, Point][][] {
  const at = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const known = new Map<string, number>();
  const corners: Point[] = [];
  const place = Array.from({ length: at.count }, (_, i) => {
    const point: Point = [at.getX(i), at.getY(i), at.getZ(i)];
    const key = point.map((v) => v.toFixed(3)).join();
    const same = known.get(key);
    if (same !== undefined) return same;
    known.set(key, corners.length);
    return corners.push(point) - 1;
  });
  const into = corners.map((_, i) => i);
  const root = (i: number): number => {
    let top = i;
    while (into[top] !== top) top = into[top] ?? top;
    into[i] = top;
    return top;
  };
  const faces: number[][] = [];
  const count = index ? index.count : at.count;
  for (let i = 0; i + 2 < count; i += 3) {
    const face = [0, 1, 2].map((n) => place[index ? index.getX(i + n) : i + n] ?? 0);
    const [a = 0, b = 0, c = 0] = face;
    into[root(a)] = root(b);
    into[root(b)] = root(c);
    faces.push(face);
  }
  const pieces = new Map<number, [Point, Point, Point][]>();
  for (const [a = 0, b = 0, c = 0] of faces) {
    const [p, q, r] = [corners[a], corners[b], corners[c]];
    if (!p || !q || !r) continue;
    const list = pieces.get(root(a));
    if (list) list.push([p, q, r]);
    else pieces.set(root(a), [[p, q, r]]);
  }
  return [...pieces.values()];
}

function boundsOf(points: readonly Point[]) {
  const [low, high] = [[0, 1, 2].map(() => Infinity), [0, 1, 2].map(() => -Infinity)];
  // One by one. A fine shape has more points than a call takes arguments.
  for (const point of points)
    for (let k = 0; k < 3; k++) {
      const at = point[k] ?? 0;
      if (at < (low[k] ?? 0)) low[k] = at;
      if (at > (high[k] ?? 0)) high[k] = at;
    }
  const wide = high.map((top, k) => (points.length ? top - (low[k] ?? 0) : 0));
  return { low, wide, bulk: wide.reduce((all, v) => all * Math.max(v, 1e-3), 1) };
}

/** The part of a piece between two heights, cut clean at both. */
function slice(faces: readonly [Point, Point, Point][], low: number, high: number): Point[] {
  const found: Point[] = [];
  for (const face of faces)
    face.forEach((a, n) => {
      if (a[1] >= low && a[1] <= high) found.push(a);
      const b = face[(n + 1) % 3] ?? a;
      for (const level of [low, high]) {
        if (a[1] < level === b[1] < level) continue;
        const t = (level - a[1]) / (b[1] - a[1]);
        found.push([a[0] + (b[0] - a[0]) * t, level, a[2] + (b[2] - a[2]) * t]);
      }
    });
  return found;
}

/** The outermost corners of a part, whatever its proportions. */
function outermost(points: readonly Point[]): Float32Array {
  const { low, wide } = boundsOf(points);
  const kept = new Set<Point>();
  for (const way of WAYS) {
    let [best, far] = [points[0], -Infinity];
    for (const point of points) {
      const out = way.reduce(
        (sum, v, k) => sum + v * (((point[k] ?? 0) - (low[k] ?? 0)) / Math.max(wide[k] ?? 0, 1e-3)),
        0,
      );
      if (out > far + 1e-6) [best, far] = [point, out];
    }
    if (best) kept.add(best);
  }
  return new Float32Array([...kept].flat());
}

/**
 * What of a plant or a stone is hard, as a few simple parts that together have the shape in which it
 * is drawn. Each is a list of corners, for something one metre tall.
 */
export function shellOf(geometry: BufferGeometry, shell: Shell): Float32Array[] {
  const { pieces = 1, cuts = 1, foot = false, whole } = shell;
  if (whole) {
    const points = piecesOf(geometry).flat(2);
    const { low, wide } = boundsOf(points);
    const [mx, mz] = [0, 2].map((k) => (low[k] ?? 0) + (wide[k] ?? 0) / 2) as [number, number];
    return [
      outermost(
        points.map(([x, y, z]) => [mx + (x - mx) * whole, y * whole, mz + (z - mz) * whole]),
      ),
    ];
  }
  return piecesOf(geometry)
    .map((faces) => ({ faces, ...boundsOf(faces.flat()) }))
    .filter(({ low }) => !foot || Math.abs(low[1] ?? 0) < 0.12)
    .sort((a, b) => b.bulk - a.bulk)
    .slice(0, pieces)
    .flatMap(({ faces, low: [, foot = 0], wide: [, tall = 0] }) => {
      // Something bent is not filled in from one end to the other.
      const n = Math.max(1, Math.round(tall * cuts));
      return Array.from({ length: n }, (_, i) =>
        outermost(slice(faces, foot + (tall * i) / n, foot + (tall * (i + 1)) / n)),
      );
    });
}

/** One part of it, where it stands. The corners count from the foot of the plant. */
export function stood(part: Float32Array, { elements: m }: Matrix4): Float32Array {
  const points = new Float32Array(part.length);
  for (let i = 0; i < part.length; i += 3) {
    const [x = 0, y = 0, z = 0] = [part[i], part[i + 1], part[i + 2]];
    for (let k = 0; k < 3; k++)
      points[i + k] = (m[k] ?? 0) * x + (m[4 + k] ?? 0) * y + (m[8 + k] ?? 0) * z;
  }
  return points;
}

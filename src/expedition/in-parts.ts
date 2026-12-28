import { Box3, BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Part, Vec3 } from '../contracts';

/** Things up to `size` metres are left out where nothing over `error` metres is to be missed. */
interface Leaves {
  readonly size: number;
  readonly error: number;
}

interface Choice {
  /** How often it is cut in two. */
  readonly cuts: number;
  /** From the smallest things to the largest. */
  readonly leaves?: readonly Leaves[];
  /** Two far corners of the room that it is seen from. What faces away from all of it goes. */
  readonly from?: readonly [Vec3, Vec3];
  /** How many of its corners to take, from the first on. */
  readonly corners?: number;
}

/** Metres. What is longer than this would make any piece too large to be out of view. */
const LONG = 0.6;

/** How large the thing is that each triangle belongs to: all that hangs together at its corners. */
function sizes(at: ArrayLike<number>): Float32Array {
  const corners = new Map<number, number>();
  const up: number[] = [];
  const top = (i: number) => {
    let at = i;
    for (let next = up[at] ?? at; next !== at; next = up[at] ?? at) {
      up[at] = up[next] ?? next;
      at = next;
    }
    return at;
  };
  // Half a millimetre apart is the same corner.
  const near = (i: number) => Math.round((at[i] ?? 0) * 2000) + 8192;
  const whose = new Uint32Array(at.length / 3);
  for (let v = 0; v < whose.length; v++) {
    const key = (near(v * 3) * 16384 + near(v * 3 + 1)) * 16384 + near(v * 3 + 2);
    let corner = corners.get(key);
    if (corner === undefined) {
      corners.set(key, (corner = up.length));
      up.push(corner);
    }
    whose[v] = corner;
    if (v % 3) up[top(corner)] = top(whose[v - 1] ?? 0);
  }
  const low = new Float32Array(up.length * 3).fill(Infinity);
  const high = new Float32Array(up.length * 3).fill(-Infinity);
  for (let v = 0; v < whose.length; v++) {
    const thing = top(whose[v] ?? 0) * 3;
    for (let k = 0; k < 3; k++) {
      const value = at[v * 3 + k] ?? 0;
      low[thing + k] = Math.min(low[thing + k] ?? 0, value);
      high[thing + k] = Math.max(high[thing + k] ?? 0, value);
    }
  }
  return Float32Array.from({ length: whose.length / 3 }, (_, t) => {
    const thing = top(whose[t * 3] ?? 0) * 3;
    return Math.max(...[0, 1, 2].map((k) => (high[thing + k] ?? 0) - (low[thing + k] ?? 0)));
  });
}

/** Whether anybody between two corners can be in front of triangle `t`. */
function faces(at: ArrayLike<number>, t: number, [low, high]: readonly [Vec3, Vec3]): boolean {
  const of = (corner: number, k: number) => at[t * 9 + corner * 3 + (k % 3)] ?? 0;
  let before = 0;
  for (let k = 0; k < 3; k++) {
    const way =
      (of(1, k + 1) - of(0, k + 1)) * (of(2, k + 2) - of(0, k + 2)) -
      (of(1, k + 2) - of(0, k + 2)) * (of(2, k + 1) - of(0, k + 1));
    before += way * (((way > 0 ? high : low)[k] ?? 0) - of(0, k));
  }
  return before > 0;
}

/**
 * The same shape cut into pieces, for something large that somebody sits in the middle of: only
 * the pieces in view are drawn, and the small things in them only from close by. It shares its
 * corners with the shape that it was made from, which has to be a plain list of triangles.
 */
export function inParts(shape: BufferGeometry, { cuts, leaves = [], from, corners }: Choice) {
  const at = shape.getAttribute('position').array;
  const size = leaves.length ? sizes(at) : null;
  const middle = (t: number, k: number) =>
    (at[t * 9 + k] ?? 0) + (at[t * 9 + 3 + k] ?? 0) + (at[t * 9 + 6 + k] ?? 0);

  const long = (t: number) => {
    for (let i = t * 9; i < t * 9 + 3; i++) {
      const [a, b, c] = [at[i] ?? 0, at[i + 3] ?? 0, at[i + 6] ?? 0];
      if (Math.max(a, b, c) - Math.min(a, b, c) > LONG) return true;
    }
    return false;
  };
  const all: number[] = [];
  const large: number[] = [];
  for (let t = 0; t < (corners ?? at.length / 3) / 3; t++)
    if (!from || faces(at, t, from)) (long(t) ? large : all).push(t);
  let pieces = [all];
  for (let i = 0; i < cuts; i++)
    pieces = pieces.flatMap((piece) => {
      const wide = [0, 1, 2].map((k) => {
        let [low, high] = [Infinity, -Infinity];
        for (const t of piece) {
          low = Math.min(low, middle(t, k));
          high = Math.max(high, middle(t, k));
        }
        return high - low;
      });
      const way = wide.indexOf(Math.max(...wide));
      piece.sort((a, b) => middle(a, way) - middle(b, way));
      const half = piece.length >> 1;
      return [piece.slice(0, half), piece.slice(half)];
    });

  if (large.length) pieces.push(large);

  const order: number[] = [];
  const run = (triangles: readonly number[]) => {
    const start = order.length;
    for (const t of triangles) order.push(t * 3, t * 3 + 1, t * 3 + 2);
    return { start, count: order.length - start };
  };
  const finest = pieces.map(run);
  const whole = order.length;
  const [box, point] = [new Box3(), new Vector3()];
  const parts = pieces.map((piece, i): Part => {
    box.makeEmpty();
    for (const t of piece)
      for (let v = t * 9; v < t * 9 + 9; v += 3) box.expandByPoint(point.fromArray(at, v));
    const center = box.getCenter(new Vector3());
    let radius = 0;
    for (const t of piece)
      for (let v = t * 9; v < t * 9 + 9; v += 3)
        radius = Math.max(radius, point.fromArray(at, v).distanceToSquared(center));
    return {
      center: center.toArray(),
      radius: Math.sqrt(radius),
      finest: finest[i] ?? { start: 0, count: 0 },
      simpler: leaves.map(({ size: least, error }) => ({
        ...run(piece.filter((t) => (size?.[t] ?? least) >= least)),
        error,
      })),
    };
  });

  const cut = new BufferGeometry();
  for (const [name, attribute] of Object.entries(shape.attributes))
    cut.setAttribute(name, attribute);
  cut.setIndex(new BufferAttribute(new Uint32Array(order), 1));
  // Whoever does not know of the pieces draws all of the finest.
  cut.setDrawRange(0, whole);
  cut.userData['parts'] = parts;
  cut.computeBoundingBox();
  cut.computeBoundingSphere();
  return cut;
}

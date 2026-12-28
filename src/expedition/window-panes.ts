import { Vector3, type BufferGeometry, type Matrix4, type Sphere } from 'three';

/** One flat piece of glass, in the frame of its home. */
export interface Pane {
  readonly middle: Vector3;
  /** Into the room that it is a window of. */
  readonly normal: Vector3;
  readonly area: number;
  /** From its middle to its furthest corner. */
  readonly reach: number;
  /** Its two sides, and half the length along each. */
  readonly across: Vector3;
  readonly up: Vector3;
  readonly size: readonly [number, number];
  /** The corners of its triangles. */
  readonly corners: readonly number[];
}

/** Metres between the middles of two pieces that lie in one plane and still are one window. */
const APART = 1.7;
/**
 * A bay of glass bulges, and each of its pieces leans a little. Somewhere on it, it is upright, and
 * that is where they meet their own eyes. So a pane that leans by less than this counts as upright.
 */
const LEANS = 0.3;
/** A pane overhead that leans by less than this counts as level. */
const FLAT = 0.97;
/** How much of what is around them a pane has to fill before it shows anything, and all of it. */
const [FAINT, FULL] = [0.01, 0.035];

const [a, b, c, d] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

/** The windows in a mesh of glass whose triangles have corners of their own. */
export function panesOf(geometry: BufferGeometry): Pane[] {
  const position = geometry.getAttribute('position');
  const panes: { middle: Vector3; normal: Vector3; area: number; corners: number[] }[] = [];
  for (let i = 0; i + 2 < position.count;) {
    const normal = new Vector3();
    const middle = new Vector3();
    const corners: number[] = [];
    let area = 0;
    const start = i;
    do {
      a.fromBufferAttribute(position, i);
      b.fromBufferAttribute(position, i + 1);
      c.fromBufferAttribute(position, i + 2);
      corners.push(...a.toArray(), ...b.toArray(), ...c.toArray());
      d.copy(a).add(b).add(c).divideScalar(3);
      b.sub(a).cross(c.sub(a));
      const share = b.length() / 2;
      normal.add(b);
      middle.addScaledVector(d, share);
      area += share;
      i += 3;
      // Four corners are two triangles, and those of a bent pane do not quite lie in one plane.
    } while (i === start + 3 && i + 2 < position.count && joined(position, i));
    if (area < 1e-6) continue;
    middle.divideScalar(area);
    normal.normalize();
    if (Math.abs(normal.y) < LEANS) normal.setY(0).normalize();
    // The roof of a passage is a little round, and would show a seam along the middle.
    else if (Math.abs(normal.y) > FLAT) normal.set(0, Math.sign(normal.y), 0);
    const same = panes.find(
      (pane) =>
        pane.normal.dot(normal) > 0.985 &&
        Math.abs(c.subVectors(middle, pane.middle).dot(pane.normal)) < 0.12 &&
        c.length() < APART,
    );
    if (!same) {
      panes.push({ middle, normal, area, corners });
      continue;
    }
    same.middle.lerp(middle, area / (area + same.area));
    same.area += area;
    same.corners.push(...corners);
  }
  return panes.map((pane) => {
    const { normal, corners, middle } = pane;
    const across = new Vector3(normal.z, 0, -normal.x);
    if (across.lengthSq() < 1e-6) across.set(1, 0, 0);
    across.normalize();
    const up = new Vector3().crossVectors(normal, across);
    let [reach, wide, high] = [0, 0, 0];
    for (let i = 0; i < corners.length; i += 3) {
      a.fromArray(corners, i).sub(middle);
      reach = Math.max(reach, a.length());
      wide = Math.max(wide, Math.abs(a.dot(across)));
      high = Math.max(high, Math.abs(a.dot(up)));
    }
    return { ...pane, reach, across, up, size: [wide, high] as const };
  });
}
/** Does the triangle at `i` start where the one before it does, and go on where that one ended? */
function joined(position: ReturnType<BufferGeometry['getAttribute']>, i: number): boolean {
  const meet = (p: number, q: number) =>
    a.fromBufferAttribute(position, p).distanceToSquared(d.fromBufferAttribute(position, q)) < 1e-8;
  return meet(i, i - 3) && meet(i + 1, i - 1);
}

/**
 * How clearly a pane shows somebody whose eye is there what is on their side of it. It only asks
 * where they stand, never which way they look: a reflection stays where it is when a head turns.
 */
export function clarity({ middle, normal, area }: Pane, eye: Vector3): number {
  a.subVectors(eye, middle);
  const off = a.dot(normal);
  if (off < 0.03) return 0;
  const far = a.length();
  const fills = (area * off) / far ** 3;
  const k = Math.min(1, Math.max(0, (fills - FAINT) / (FULL - FAINT)));
  // Glass overhead shows them the floor, upside down. Less of that is enough.
  return k * k * (3 - 2 * k) * (1 - 0.6 * Math.abs(normal.y));
}

/** Turns everything over by the plane of a pane. */
export function mirrorIn({ middle, normal }: Pane, out: Matrix4): Matrix4 {
  const { x, y, z } = normal;
  const far = 2 * normal.dot(middle);
  return out.set(
    ...([1 - 2 * x * x, -2 * x * y, -2 * x * z, far * x] as const),
    ...([-2 * x * y, 1 - 2 * y * y, -2 * y * z, far * y] as const),
    ...([-2 * x * z, -2 * y * z, 1 - 2 * z * z, far * z] as const),
    ...([0, 0, 0, 1] as const),
  );
}

/** Could any of `thing` be seen in the pane by an eye whose own image, behind it, is at `image`? */
export function shows({ middle, normal, across, up, size }: Pane, image: Vector3, thing: Sphere) {
  const { center, radius } = thing;
  const off = a.subVectors(center, middle).dot(normal);
  if (off < -radius) return false;
  const behind = b.subVectors(middle, image).dot(normal);
  // What is as near to the glass as that may be seen past any edge of it.
  if (off < radius) return true;
  // Where the line of sight goes through the glass, and how wide the thing is by then.
  const share = behind / (behind + off);
  const wide = (radius * behind) / (behind + off - radius);
  a.subVectors(center, image).multiplyScalar(share).add(image).sub(middle);
  return (
    Math.abs(a.dot(across)) < size[0] + 1.2 * wide && Math.abs(a.dot(up)) < size[1] + 1.2 * wide
  );
}

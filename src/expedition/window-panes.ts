import { Vector3, type BufferGeometry } from 'three';

/** One flat piece of glass: where its middle is, the way it faces, and how much of it there is. */
export interface Pane {
  readonly middle: Vector3;
  readonly normal: Vector3;
  readonly area: number;
}

/** Metres between the middles of two pieces that lie in one plane and still are one window. */
const APART = 1.7;
/**
 * A bay of glass bulges, and each of its pieces leans a little. Somewhere on it, it is upright, and
 * that is where they meet their own eyes. So a pane that leans by less than this counts as upright.
 */
const LEANS = 0.3;
/** Somebody has to be this near to a window to see themselves in it. */
export const NEAR = 5.5;
/** Another window has to be better by this much before the eye goes over to it. */
const STAYS = 0.09;

const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];

/** The windows in a mesh of glass whose triangles have corners of their own. */
export function panesOf(geometry: BufferGeometry): Pane[] {
  const position = geometry.getAttribute('position');
  const panes: { middle: Vector3; normal: Vector3; area: number }[] = [];
  for (let i = 0; i + 2 < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    const middle = a
      .clone()
      .add(b)
      .add(c)
      .multiplyScalar(1 / 3);
    const normal = b.sub(a).cross(c.sub(a)).clone();
    const area = normal.length() / 2;
    if (area < 1e-6) continue;
    normal.normalize();
    if (Math.abs(normal.y) < LEANS) normal.setY(0).normalize();
    const same = panes.find(
      (pane) =>
        Math.abs(pane.normal.dot(normal)) > 0.985 &&
        Math.abs(c.subVectors(middle, pane.middle).dot(pane.normal)) < 0.12 &&
        c.length() < APART,
    );
    if (!same) {
      panes.push({ middle, normal, area });
      continue;
    }
    same.middle.lerp(middle, area / (area + same.area));
    same.area += area;
  }
  return panes;
}

const to = new Vector3();
const across = new Vector3();
/** Radians that a pane of a bay may be turned to whoever stands before it. */
const BULGES = 0.2;
/**
 * The way that a pane faces for somebody whose eye is there, on their side of it. The glass is bent
 * between its frames, so it turns to them a little. Otherwise they would stand behind a frame.
 */
export function facing({ middle, normal }: Pane, eye: Vector3, out: Vector3): Vector3 {
  to.subVectors(eye, middle);
  out.copy(normal);
  if (out.dot(to) < 0) out.negate();
  if (Math.abs(normal.y) < LEANS) to.y = 0;
  const angle = out.angleTo(to.normalize());
  if (angle < 1e-4) return out;
  // Along the shortest way round, and no further than the glass is bent.
  const turn = Math.min(angle, BULGES);
  across.copy(to).addScaledVector(out, -to.dot(out)).normalize();
  return out.multiplyScalar(Math.cos(turn)).addScaledVector(across, Math.sin(turn));
}
/** How well somebody sees themselves in a pane, or nothing when they do not. */
function worth({ middle, normal }: Pane, eye: Vector3, look: Vector3): number {
  to.subVectors(middle, eye);
  const far = to.length();
  if (far > NEAR || far < 1e-3) return 0;
  // It has to be before them, and they before it.
  const ahead = to.dot(look) / far;
  const facing = Math.abs(normal.dot(look));
  if (Math.abs(to.dot(normal)) < 0.12 || facing < 0.35 || ahead < 0.3) return 0;
  return Math.max(0, 0.7 * ahead + facing - 0.09 * far);
}

/** The window that they look at, which is the one from before unless another is clearly nearer. */
export function windowBefore(
  panes: readonly Pane[],
  eye: Vector3,
  look: Vector3,
  last: Pane | null,
): Pane | null {
  let best: Pane | null = null;
  let most = 0;
  for (const pane of panes) {
    const value = worth(pane, eye, look) + (pane === last ? STAYS : 0);
    if (value <= (pane === last ? STAYS : 0) || value <= most) continue;
    most = value;
    best = pane;
  }
  return best;
}

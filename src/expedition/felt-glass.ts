import { Matrix4, Ray, Vector3, type Object3D, type BufferGeometry } from 'three';
import type { Vec3 } from '../contracts';

/** Where a hand meets a window. */
export interface OnGlass {
  readonly point: Vec3;
  /** Back at whoever is on this side of it. */
  readonly normal: Vec3;
  readonly distance: number;
}

const ray = new Ray();
const back = new Matrix4();
const [a, b, c, hit, normal] = Array.from({ length: 5 }, () => new Vector3()) as [
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
];

/**
 * The first glass on the way from a point, no further off than `metres`. `geometry` has corners of
 * its own for every triangle, in the frame of `root`. What is solid about a window is a flat box, a
 * hand's breadth nearer than the glass itself.
 */
export function feltGlass(
  { matrixWorld }: Pick<Object3D, 'matrixWorld'>,
  geometry: BufferGeometry,
  from: Vec3,
  way: Vec3,
  metres: number,
): OnGlass | null {
  ray.origin.fromArray(from);
  ray.direction.fromArray(way);
  ray.applyMatrix4(back.copy(matrixWorld).invert());
  const position = geometry.getAttribute('position');
  let least = metres;
  let found = false;
  for (let i = 0; i + 2 < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    if (!ray.intersectTriangle(a, b, c, false, hit)) continue;
    const far = hit.distanceTo(ray.origin);
    if (far >= least) continue;
    least = far;
    found = true;
    normal.subVectors(b, a).cross(c.sub(a));
  }
  if (!found) return null;
  normal.transformDirection(matrixWorld);
  const facing = normal.x * way[0] + normal.y * way[1] + normal.z * way[2];
  if (facing > 0) normal.negate();
  return {
    point: [from[0] + way[0] * least, from[1] + way[1] * least, from[2] + way[2] * least],
    normal: normal.toArray(),
    distance: least,
  };
}

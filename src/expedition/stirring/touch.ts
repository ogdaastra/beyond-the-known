import type { BufferGeometry } from 'three';
import type { Vec3 } from '../../contracts';

/** Metres round its middle that all of a hull is within. */
export const HULL_REACH = 3.2;

/** Where a hand comes to lie on a hull, in its own frame. */
export interface Felt {
  readonly point: Vec3;
  readonly normal: Vec3;
  readonly distance: number;
}

/**
 * The skin of a hull as it is drawn, for a palm that is laid on it. What is solid about it is only
 * three boxes, and a hand on those would lie in the water beside it.
 */
export class HullSkin {
  /** A corner of each triangle and the two sides from there. */
  private readonly faces: Float32Array;

  constructor(shape: BufferGeometry) {
    const at = shape.getAttribute('position');
    this.faces = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i += 3)
      for (const k of [0, 1, 2] as const) {
        const a = at.getComponent(i, k);
        this.faces[i * 3 + k] = a;
        this.faces[i * 3 + 3 + k] = at.getComponent(i + 1, k) - a;
        this.faces[i * 3 + 6 + k] = at.getComponent(i + 2, k) - a;
      }
  }

  /** The nearest of it along a line, in its own frame. `way` is one metre long. */
  ray([ox, oy, oz]: Vec3, [dx, dy, dz]: Vec3, metres: number): Felt | null {
    const { faces } = this;
    let best = metres;
    let hit = -1;
    const v = (i: number) => faces[i] ?? 0;
    for (let i = 0; i < faces.length; i += 9) {
      const [ax, ay, az] = [v(i + 3), v(i + 4), v(i + 5)];
      const [bx, by, bz] = [v(i + 6), v(i + 7), v(i + 8)];
      const px = dy * bz - dz * by;
      const py = dz * bx - dx * bz;
      const pz = dx * by - dy * bx;
      const facing = ax * px + ay * py + az * pz;
      // From behind it is not there.
      if (facing < 1e-9) continue;
      const [tx, ty, tz] = [ox - v(i), oy - v(i + 1), oz - v(i + 2)];
      const one = tx * px + ty * py + tz * pz;
      if (one < 0 || one > facing) continue;
      const qx = ty * az - tz * ay;
      const qy = tz * ax - tx * az;
      const qz = tx * ay - ty * ax;
      const two = dx * qx + dy * qy + dz * qz;
      if (two < 0 || one + two > facing) continue;
      const far = (bx * qx + by * qy + bz * qz) / facing;
      if (far < 0 || far >= best) continue;
      [best, hit] = [far, i];
    }
    if (hit < 0) return null;
    const [ax, ay, az] = [v(hit + 3), v(hit + 4), v(hit + 5)];
    const [bx, by, bz] = [v(hit + 6), v(hit + 7), v(hit + 8)];
    const [nx, ny, nz] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    const long = Math.hypot(nx, ny, nz) || 1;
    return {
      point: [ox + dx * best, oy + dy * best, oz + dz * best],
      normal: [nx / long, ny / long, nz / long],
      distance: best,
    };
  }
}

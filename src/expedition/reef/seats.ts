import { Vector3, type BufferGeometry } from 'three';
import { dice } from '../carve';

/** One place on the outside of a module, in its own frame, where something could hold on. */
export interface Seat {
  readonly at: Vector3;
  /** Away from the hull. */
  readonly out: Vector3;
}
export interface Skin {
  readonly seats: readonly Seat[];
  /** Square metres that one of them stands for. */
  readonly each: number;
}

/** Tries for each square metre. Many of them face down, or are in the way of something. */
const DENSE = 14;

/** Places all over a hull, however large or small its faces are. `low` is as high up as any may be. */
export function skinOf(hull: BufferGeometry, seed: number, low = Infinity): Skin {
  const points = hull.getAttribute('position');
  const roll = dice(seed);
  const [a, b, c, out] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const seats: Seat[] = [];
  let owed = roll();
  for (let i = 0; i + 2 < points.count; i += 3) {
    a.fromBufferAttribute(points, i);
    b.fromBufferAttribute(points, i + 1).sub(a);
    c.fromBufferAttribute(points, i + 2).sub(a);
    out.crossVectors(b, c);
    const area = out.length() / 2;
    // The underside is dark and scoured.
    if (area < 1e-6 || out.y / (2 * area) < -0.3) continue;
    out.divideScalar(2 * area);
    for (owed += area * DENSE; owed >= 1; owed--) {
      let [u, v] = [roll(), roll()];
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const at = a.clone().addScaledVector(b, u).addScaledVector(c, v);
      if (at.y < low) seats.push({ at, out: out.clone() });
    }
  }
  return { seats, each: 1 / DENSE };
}

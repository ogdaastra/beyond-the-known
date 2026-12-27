import { Vector3, type BufferGeometry } from 'three';
import { clamp } from './springs';

const { atan2, hypot, max, min, PI } = Math;
const TAU = 2 * PI;
/** How many ways round the arm it is felt. */
const ROUND = 48;

export type Felt = (z: number, angle: number) => number;

/**
 * How far the sleeve is from the middle of the arm, all round, between two places along it. All of
 * it is in millimetres, and in the pose that the arm is drawn in.
 */
export function outline(shape: BufferGeometry, low: number, high: number): Felt {
  const rows = Math.ceil((high - low) / 5) + 1;
  const at = shape.getAttribute('position');
  const { index } = shape;
  const far = new Float32Array(rows * ROUND);
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  const many = index ? index.count : at.count;
  const corner = (i: number, to: Vector3) =>
    to.fromBufferAttribute(at, index ? index.getX(i) : i).multiplyScalar(1000);
  const step = (high - low) / (rows - 1);
  for (let i = 0; i < many; i += 3) {
    corner(i, a);
    corner(i + 1, b);
    corner(i + 2, c);
    if (max(a.z, b.z, c.z) < low || min(a.z, b.z, c.z) > high) continue;
    // Every face is felt at a few points of it, which is as fine as the sleeve is drawn.
    const parts = 1 + Math.ceil(max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 4);
    for (let u = 0; u <= parts; u++)
      for (let v = 0; v <= parts - u; v++) {
        const [s, t] = [u / parts, v / parts];
        const x = a.x + (b.x - a.x) * s + (c.x - a.x) * t;
        const y = a.y + (b.y - a.y) * s + (c.y - a.y) * t;
        const z = a.z + (b.z - a.z) * s + (c.z - a.z) * t;
        const row = Math.round((z - low) / step);
        if (row < 0 || row >= rows) continue;
        const place = row * ROUND + (Math.round(((atan2(y, x) + TAU) / TAU) * ROUND) % ROUND);
        far[place] = max(far[place] ?? 0, hypot(x, y));
      }
  }
  return (z, angle) => {
    const row = clamp((z - low) / step, 0, rows - 1.001);
    const turn = ((((angle / TAU) % 1) + 1) % 1) * ROUND;
    const [r, t] = [Math.floor(row), Math.floor(turn)];
    const read = (i: number, j: number) => far[(r + i) * ROUND + ((t + j) % ROUND)] ?? 0;
    const [u, v] = [row - r, turn - t];
    return (
      (read(0, 0) * (1 - v) + read(0, 1) * v) * (1 - u) +
      (read(1, 0) * (1 - v) + read(1, 1) * v) * u
    );
  };
}

import type { BufferGeometry } from 'three';

/** Boxes along the longest side. */
const FINE = 40;
/** Boxes that a corner looks out to. */
const REACH = [1.6, 3, 5, 8] as const;
const MANY = 12;

/** Ways to look, spread evenly over the half that is above +Z. */
const looks = Array.from({ length: MANY }, (_, i) => {
  const up = Math.sqrt(1 - (i + 0.5) / MANY);
  const out = Math.sqrt(1 - up * up);
  const a = i * 2.39996;
  return [Math.cos(a) * out, Math.sin(a) * out, up] as const;
});

/**
 * Darkens the colours in corners and folds, where light hardly gets. What is solid is noted in a
 * grid of boxes, and every point looks round in it. That takes a few milliseconds.
 */
export function hollows(shape: BufferGeometry): void {
  shape.computeBoundingBox();
  const box = shape.boundingBox;
  const { index } = shape;
  if (!box || !index) return;
  const place = shape.getAttribute('position').array;
  const normal = shape.getAttribute('normal').array;
  const colour = shape.getAttribute('color').array;
  const faces = index.array;
  const long = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z);
  const cell = long / FINE;
  const [x0, y0, z0] = [box.min.x - cell, box.min.y - cell, box.min.z - cell];
  const nx = Math.ceil((box.max.x - x0) / cell) + 2;
  const ny = Math.ceil((box.max.y - y0) / cell) + 2;
  const nz = Math.ceil((box.max.z - z0) / cell) + 2;
  const full = new Uint8Array(nx * ny * nz);
  const mark = (x: number, y: number, z: number) => {
    const i = ((x - x0) / cell) | 0;
    const j = ((y - y0) / cell) | 0;
    const k = ((z - z0) / cell) | 0;
    full[(j * nz + k) * nx + i] = 1;
  };
  for (let f = 0; f < faces.length; f += 3) {
    const [a, b, c] = [(faces[f] ?? 0) * 3, (faces[f + 1] ?? 0) * 3, (faces[f + 2] ?? 0) * 3];
    const [ax, ay, az] = [place[a] ?? 0, place[a + 1] ?? 0, place[a + 2] ?? 0];
    const [ux, uy, uz] = [(place[b] ?? 0) - ax, (place[b + 1] ?? 0) - ay, (place[b + 2] ?? 0) - az];
    const [vx, vy, vz] = [(place[c] ?? 0) - ax, (place[c + 1] ?? 0) - ay, (place[c + 2] ?? 0) - az];
    const far = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz));
    const steps = Math.max(1, Math.ceil(far / (cell * 0.8)));
    for (let i = 0; i <= steps; i++)
      for (let k = 0; k <= steps - i; k++) {
        const [u, v] = [i / steps, k / steps];
        mark(ax + ux * u + vx * v, ay + uy * u + vy * v, az + uz * u + vz * v);
      }
  }
  const seen = (x: number, y: number, z: number) => {
    const i = ((x - x0) / cell) | 0;
    const j = ((y - y0) / cell) | 0;
    const k = ((z - z0) / cell) | 0;
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return 0;
    return full[(j * nz + k) * nx + i] ?? 0;
  };
  for (let i = 0; i < place.length; i += 3) {
    const [x, y, z] = [place[i] ?? 0, place[i + 1] ?? 0, place[i + 2] ?? 0];
    const [n, m, o] = [normal[i] ?? 0, normal[i + 1] ?? 0, normal[i + 2] ?? 0];
    // Two ways along the surface.
    const [px, py, pz] = Math.abs(m) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let [tx, ty, tz] = [py * o - pz * m, pz * n - px * o, px * m - py * n];
    const size = Math.hypot(tx, ty, tz) || 1;
    tx /= size;
    ty /= size;
    tz /= size;
    const [bx, by, bz] = [m * tz - o * ty, o * tx - n * tz, n * ty - m * tx];
    let shut = 0;
    for (const [a, b, c] of looks) {
      const [dx, dy, dz] = [
        tx * a + bx * b + n * c,
        ty * a + by * b + m * c,
        tz * a + bz * b + o * c,
      ];
      for (const [step, reach] of REACH.entries()) {
        const far = cell * reach;
        // Clear of the boxes that the surface itself is in.
        const [ox, oy, oz] = [x + n * cell * 1.1, y + m * cell * 1.1, z + o * cell * 1.1];
        if (!seen(ox + dx * far, oy + dy * far, oz + dz * far)) continue;
        shut += 1 - step * 0.2;
        break;
      }
    }
    const open = Math.max(0.22, 1 - 1.05 * (shut / MANY));
    for (let k = 0; k < 3; k++) colour[i + k] = (colour[i + k] ?? 0) * open;
  }
}

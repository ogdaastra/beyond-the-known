import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { PANE, PANE_SIZE } from '../../src/expedition/strider-dash';
import { striderParts } from '../../src/expedition/strider-model';
import { AISLE, EYE, FLOOR, HINGE, place } from '../../src/expedition/strider-plan';
import { onSkin, panes } from '../../src/expedition/strider-skin';
import { Vector3 } from 'three';

const parts = striderParts();
const faces = (geometry: BufferGeometry) =>
  (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;

/** Triangles as a corner and two edges, all moved by `by`. */
function solid(geometry: BufferGeometry, by: Vec3 = [0, 0, 0]): Float64Array {
  const from = geometry.getAttribute('position').array;
  const out = new Float64Array(from.length);
  for (let i = 0; i < from.length; i += 9)
    for (let k = 0; k < 3; k++) {
      const a = (from[i + k] ?? 0) + (by[k] ?? 0);
      out[i + k] = a;
      out[i + 3 + k] = (from[i + 3 + k] ?? 0) + (by[k] ?? 0) - a;
      out[i + 6 + k] = (from[i + 6 + k] ?? 0) + (by[k] ?? 0) - a;
    }
  return out;
}
/** Metres to the nearest face that is turned to whoever looks from `o` along `d`. */
function reach(t: Float64Array, o: Vec3, d: Vec3): number {
  let best = Infinity;
  const at = (i: number) => t[i] ?? 0;
  for (let i = 0; i < t.length; i += 9) {
    const [ax, ay, az] = [at(i + 3), at(i + 4), at(i + 5)];
    const [bx, by, bz] = [at(i + 6), at(i + 7), at(i + 8)];
    const px = d[1] * bz - d[2] * by;
    const py = d[2] * bx - d[0] * bz;
    const pz = d[0] * by - d[1] * bx;
    const det = ax * px + ay * py + az * pz;
    if (det < 1e-12) continue;
    const [tx, ty, tz] = [o[0] - at(i), o[1] - at(i + 1), o[2] - at(i + 2)];
    const u = (tx * px + ty * py + tz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = ty * az - tz * ay;
    const qy = tz * ax - tx * az;
    const qz = tx * ay - ty * ax;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const far = (bx * qx + by * qy + bz * qz) / det;
    if (far > 1e-4 && far < best) best = far;
  }
  return best;
}
const room = solid(parts.cabin);
const hull = solid(parts.hull);
const doors = [solid(parts.doorInside, HINGE), solid(parts.door, HINGE)] as const;
const way = (from: Vec3, to: Vec3): Vec3 => {
  const d = to.map((v, k) => v - (from[k] ?? 0));
  const long = Math.hypot(...d);
  return [(d[0] ?? 0) / long, (d[1] ?? 0) / long, (d[2] ?? 0) / long];
};
const along = (from: Vec3, d: Vec3, far: number): Vec3 => [
  from[0] + d[0] * far,
  from[1] + d[1] * far,
  from[2] + d[2] * far,
];
/** The same scattered numbers on every run. */
function scatter(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

describe("the Strider's cabin", () => {
  it('costs no more than it is worth', () => {
    expect(faces(parts.cabin)).toBeLessThan(45_000);
    expect(faces(parts.hull)).toBeLessThan(29_000);
    expect(faces(parts.wheel)).toBeLessThan(3_700);
  });

  it('leaves the way ahead clear, and the whole screen in view', () => {
    for (let side = -30; side <= 30; side += 5)
      for (let up = -14; up <= 12; up += 2) {
        const [a, b] = [side, up].map((angle) => (angle * Math.PI) / 180) as [number, number];
        const d: Vec3 = [Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)];
        expect(reach(room, EYE, d), `${String(side)}° aside, ${String(up)}° up`).toBe(Infinity);
      }
    for (const x of [-1, -0.5, 0, 0.5, 1])
      for (const y of [-1, 0, 1]) {
        const at = new Vector3((x * PANE_SIZE[0]) / 2.04, (y * PANE_SIZE[1]) / 2.04, 0.001);
        const spot = place(at.applyMatrix4(PANE).toArray());
        const far = Math.hypot(...spot.map((v, k) => v - (EYE[k] ?? 0)));
        const down = Math.asin((EYE[1] - spot[1]) / far);
        expect(reach(room, EYE, way(EYE, spot))).toBeGreaterThan(far - 0.004);
        // Straight ahead, it is above the edge of the picture.
        expect(down).toBeLessThan((37 * Math.PI) / 180);
      }
  });

  it('shows nothing of the outside in the room', () => {
    const random = scatter(11);
    const eyes = [EYE, place([-0.1, 1.95, 0.3]), place([-1.8, 1.5, -0.2])];
    const seen: string[] = [];
    for (const eye of eyes)
      for (let i = 0; i < 260; i++) {
        const [a, y] = [random() * Math.PI * 2, random() * 2 - 1];
        const r = Math.sqrt(1 - y * y);
        const d: Vec3 = [r * Math.cos(a), y, r * Math.sin(a)];
        const out = reach(hull, eye, d);
        const [x, h, z] = along(eye, d, out);
        const within = z > -1.5 && z < 2.38 && Math.abs(x) < AISLE && h > FLOOR + 0.003;
        if (within && out < Math.min(reach(room, eye, d), reach(doors[0], eye, d)))
          seen.push([x, h, z].map((v) => v.toFixed(2)).join());
      }
    expect(seen).toEqual([]);
  });

  it('keeps everything in it behind the skin of the hull', () => {
    const random = scatter(5);
    const windows = panes.map((pane, i) => ({
      middle: place(onSkin([(pane.fore + pane.aft) / 2, (pane.from + pane.to) / 2])),
      // The windscreen goes right across.
      wide: i ? 0.85 : 1.35,
    }));
    const seen: string[] = [];
    for (let i = 0; i < 700; i++) {
      // Towards the lower half of it, from all round.
      const a = random() * Math.PI * 2;
      const from: Vec3 = [5 * Math.sin(a), 0.2 + 2.4 * random(), 6 * Math.cos(a)];
      const to: Vec3 = [(random() - 0.5) * 2.2, 0.5 + 0.8 * random(), (random() - 0.5) * 4.6];
      const d = way(from, to);
      const far = reach(room, from, d);
      if (far >= Math.min(reach(hull, from, d), reach(doors[1], from, d))) continue;
      // Through a window anybody may look in.
      const open = windows.some(({ middle, wide }) => {
        const t = middle.reduce((sum, v, k) => sum + (v - (from[k] ?? 0)) * (d[k] ?? 0), 0);
        return Math.hypot(...along(from, d, t).map((v, k) => v - (middle[k] ?? 0))) < wide;
      });
      if (!open)
        seen.push(
          along(from, d, far)
            .map((v) => v.toFixed(2))
            .join(),
        );
    }
    expect(seen).toEqual([]);
  });
});

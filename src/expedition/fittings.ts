import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  type Matrix4,
  Vector3,
} from 'three';
import type { Vec3 } from '../contracts';
import { Forge } from './forge';

/** What the cabins of the smaller craft are put together from. */

/** Bolts have dulled in the sea. */
const iron = 0x74848c;

export const sides = [-1, 1] as const;
export const between = (from: number, to: number, count: number): number[] =>
  Array.from({ length: count }, (_, i) => from + ((to - from) * i) / Math.max(1, count - 1));

/** Builds something flat on its back and fixes it to a mount. */
export function fixed(f: Forge, at: Matrix4, build: (g: Forge) => void): void {
  const g = new Forge(0);
  build(g);
  const p = new Vector3();
  f.graft(g, (point) =>
    p
      .set(...point)
      .applyMatrix4(at)
      .toArray(),
  );
}

/** A pipe or a cable that bends through some points. */
export function hose(
  f: Forge,
  tint: number,
  points: readonly Vec3[],
  radius: number,
  rows = 14,
  round = 6,
) {
  const curve = new CatmullRomCurve3(
    points.map((point) => new Vector3(...point)),
    false,
    'centripetal',
  );
  const { normals, binormals } = curve.computeFrenetFrames(rows, false);
  const middles = curve.getSpacedPoints(rows);
  const p = new Vector3();
  const none = new Vector3();
  const at = (row: number, side: number): Vec3 => {
    const turn = (side / round) * Math.PI * 2;
    return p
      .copy(middles[row] ?? none)
      .addScaledVector(normals[row] ?? none, radius * Math.cos(turn))
      .addScaledVector(binormals[row] ?? none, radius * Math.sin(turn))
      .toArray();
  };
  for (let row = 0; row < rows; row++)
    for (let side = 0; side < round; side++)
      f.quad(at(row, side), at(row, side + 1), at(row + 1, side + 1), at(row + 1, side), [tint]);
}

/** Webbing that bends over some points, `wide` from edge to edge. `face` is where its top looks. */
export function strap(
  f: Forge,
  tint: number,
  points: readonly Vec3[],
  wide: number,
  face: Vec3 = [0.5, 1, 0],
  thick = 0.005,
): void {
  const curve = new CatmullRomCurve3(
    points.map((point) => new Vector3(...point)),
    false,
    'centripetal',
  );
  const rows = points.length * 3;
  const edges = Array.from({ length: rows + 1 }, (_, row): readonly Vec3[] => {
    const middle = curve.getPointAt(row / rows);
    const run = curve.getTangentAt(row / rows);
    const across = new Vector3(...face).cross(run).normalize();
    const top = run.clone().cross(across).multiplyScalar(thick);
    across.multiplyScalar(wide / 2);
    const [one, two] = [middle.clone().sub(across), middle.clone().add(across)];
    return [one, two, two.clone().add(top), one.clone().add(top)].map((point) => point.toArray());
  });
  for (let row = 0; row < rows; row++)
    for (const side of [1, 2, 3]) {
      const [a, b] = [edges[row], edges[row + 1]];
      const [p, q, r, s] = [a?.[side], a?.[(side + 1) % 4], b?.[(side + 1) % 4], b?.[side]];
      if (p && q && r && s) f.quad(p, q, r, s, [tint]);
    }
}

/**
 * A box whose edges are cut off, which catch the light. It takes less than half the triangles of a
 * rounded one.
 */
export function block(
  f: Forge,
  tint: number,
  size: Vec3,
  at: Vec3,
  cut: number,
  turn?: Vec3,
): void {
  const half = size.map((length) => length / 2);
  const corners: number[] = [];
  const spot = (signs: Vec3, long: number): Vec3 => {
    const [x, y, z] = signs.map((sign, i) => sign * ((half[i] ?? 0) - (i === long ? 0 : cut)));
    return [x ?? 0, y ?? 0, z ?? 0];
  };
  const face = (points: readonly Vec3[]) => {
    const [a, b, c] = points.map((point) => new Vector3(...point));
    if (!a || !b || !c) return;
    const out = b.clone().sub(a).cross(c.clone().sub(a)).dot(a.add(b).add(c)) > 0;
    for (let i = 1; i + 1 < points.length; i++)
      for (const k of out ? [0, i, i + 1] : [0, i + 1, i]) corners.push(...(points[k] ?? []));
  };
  for (const axis of [0, 1, 2]) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    const signs = (a: number, b: number, c: number): Vec3 => {
      const out: [number, number, number] = [0, 0, 0];
      out[axis] = a;
      out[u] = b;
      out[v] = c;
      return out;
    };
    for (const a of sides) {
      const flat = [signs(a, -1, -1), signs(a, 1, -1), signs(a, 1, 1), signs(a, -1, 1)];
      face(flat.map((corner) => spot(corner, axis)));
      for (const b of sides) {
        const [one, two] = [signs(-1, a, b), signs(1, a, b)];
        face([spot(one, u), spot(two, u), spot(two, v), spot(one, v)]);
        if (axis === 0) for (const x of sides) face([0, 1, 2].map((i) => spot([x, a, b], i)));
      }
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(corners, 3));
  f.part(shape, tint, { at, grain: 0, ...(turn && { turn }) });
}

/** Something flat that is let into a panel, of which only the front is seen. */
export const inset = (f: Forge, tint: number, size: Vec3, at: Vec3): Forge =>
  f.box(tint, size, { at, grain: 0 });

/** Head of a bolt, on a mount that faces the way that it does. */
export const bolt = (g: Forge, x: number, y: number, z: number, radius = 0.0055, tint = iron) =>
  g.tube(tint, radius * 0.8, radius, 0.006, 6, { at: [x, y, z], turn: [1.571, 0, 0], grain: 0 });
export const corners = (g: Forge, wide: number, tall: number, z: number, radius = 0.006) => {
  for (const x of sides) for (const y of sides) bolt(g, x * wide, y * tall, z, radius);
};

/** A bead that runs round a closed line. What lies on something needs only its upper `half`. */
export function loop(
  f: Forge,
  tint: number,
  points: readonly Vec3[],
  out: readonly Vec3[],
  { across, along, half = false }: { across: number; along: number; half?: boolean },
): void {
  const many = points.length;
  const round = half ? 4 : 6;
  const spot = (i: number) => new Vector3(...(points[(i + many) % many] ?? [0, 0, 0]));
  const rings = points.map((_, i) => {
    const up = new Vector3(...(out[i] ?? [0, 1, 0])).normalize();
    const run = spot(i + 1).sub(spot(i - 1));
    const side = run.cross(up).normalize();
    return Array.from({ length: round + 1 }, (_, k) => {
      const a = (k / round) * Math.PI * (half ? 1 : 2);
      return spot(i)
        .addScaledVector(side, across * Math.cos(a))
        .addScaledVector(up, along * Math.sin(a))
        .toArray();
    });
  });
  for (const [i, ring] of rings.entries()) {
    const next = rings[(i + 1) % many];
    for (let k = 0; k < round; k++) {
      const [a, b, c, d] = [ring[k], ring[k + 1], next?.[k + 1], next?.[k]];
      if (a && b && c && d) f.quad(d, c, b, a, [tint]);
    }
  }
}

/** Something turned on a lathe, about its own Z axis: `line` holds distances from it and along it. */
export function turned(
  f: Forge,
  line: readonly (readonly [radius: number, z: number, tint: number])[],
  steps: number,
  at: Vec3 = [0, 0, 0],
): void {
  const point = (radius: number, z: number, step: number): Vec3 => {
    const a = ((step % steps) / steps) * Math.PI * 2;
    return [at[0] + radius * Math.cos(a), at[1] + radius * Math.sin(a), at[2] + z];
  };
  for (let row = 0; row + 1 < line.length; row++) {
    const [from, to] = [line[row], line[row + 1]];
    if (!from || !to) continue;
    const [[r, z, tint], [s, w]] = [from, to];
    for (let i = 0; i < steps; i++)
      f.quad(point(r, z, i), point(r, z, i + 1), point(s, w, i + 1), point(s, w, i), [tint]);
  }
}

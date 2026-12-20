import type { ColliderShape, Vec3 } from '../contracts';

// Near mouth, pointing north along a level terrace in tile (0, 0).
export const basinPassage: Vec3 = [58, 4.8, 14];

// Local metres, looking north. The existing terrain passes through the open
// bottom of the arch at y=0 and remains the only floor for height queries.
const profile = [
  // inner x/y, outer x/y, left toe to right toe
  [-2.6, -1, -5, -1],
  [-2.2, 1.8, -4.7, 2.8],
  [-1.3, 3.1, -2, 5.6],
  [0.5, 3.5, 1.2, 5.2],
  [1.9, 2.6, 3.8, 3.7],
  [2.5, -1, 4.8, -1],
] as const;

export function bakeEntrance(lift = 0): Extract<ColliderShape, { kind: 'trimesh' }> {
  const vertices: number[] = [];
  const indices: number[] = [];
  function quad(a: number, b: number, c: number, d: number) {
    indices.push(a, b, c, a, c, d);
  }
  // Stagger the crown and pinch the throat without narrowing the walkable strip.
  const sections = [
    [0, 0, 1, 1],
    [-3, -0.35, 0.86, 0.92],
    [-7, 0.2, 1.05, 0.97],
    [-10, 0, 1, 1],
  ] as const;
  const stride = profile.length * 2;
  for (const [z, offset, width, rise] of sections) {
    const start = vertices.length / 3;
    for (const [x, y, u, v] of profile) {
      const i = vertices.length / 3;
      // A continuous uphill ceiling leads an ascending swimmer to open
      // water. Keep the buried toes fixed, including at the high mouth.
      const roof = (-z / 10) * lift;
      vertices.push(
        offset + x * width,
        y * rise + (y > 0 ? roof : 0),
        z,
        offset + u * width,
        v * rise + (v > 0 ? roof : 0),
        z,
      );
      if (i === start) continue;
      const j = i - stride;
      if (start === 0) quad(i - 2, i, i + 1, i - 1);
      else {
        quad(j - 2, i - 2, i, j);
        quad(j + 1, i + 1, i - 1, j - 1);
      }
    }
    if (start > 0) {
      const end = start + stride - 2;
      quad(start - stride, start - stride + 1, start + 1, start);
      quad(end - stride, end, end + 1, end - stride + 1);
    }
  }
  const back = (sections.length - 1) * stride;
  for (let i = back; i < back + stride - 2; i += 2) quad(i, i + 1, i + 3, i + 2);
  return {
    kind: 'trimesh',
    vertices: new Float32Array(vertices),
    indices: new Uint32Array(indices),
  };
}

import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { encodeMesh } from './model';

// Profiles are [height, scale, lateral drift, tint up to the next ring].
type Ring = readonly [number, number, number, string];
export function wildlife(level: 0 | 1) {
  const sides = level === 0 ? 12 : 8;
  const faces = new Map<string, number[]>();
  function face(tint: string, a: Vector3, b: Vector3, c: Vector3) {
    const values = faces.get(tint) ?? [];
    values.push(...a.toArray(), ...b.toArray(), ...c.toArray());
    faces.set(tint, values);
  }
  function loft(width: number, length: number, z: number, rings: Ring[]) {
    let last: Vector3[] = [];
    let previous = '';
    for (const [y, scale, drift, tint] of rings) {
      const point = (i: number) => {
        const angle = (i * 2 * Math.PI) / sides;
        return new Vector3(
          drift + width * scale * Math.cos(angle),
          y,
          z + length * scale * Math.sin(angle),
        );
      };
      const next = Array.from({ length: sides }, (_, i) => point(i));
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        const a = last[i],
          b = last[j],
          c = next[i],
          d = next[j];
        if (!c || !d) throw new Error('Incomplete profile');
        if (a && b) {
          face(previous, a, c, d);
          face(previous, a, d, b);
        } else face(tint, new Vector3(drift, y, z), c, d);
        if (!tint) face(previous, new Vector3(drift, y, z), d, c);
      }
      previous = tint;
      last = next;
    }
  }
  const dark = '#233040',
    stone = '#56616A',
    salt = '#B6B9AA';
  loft(0.154, 0.202, 0, [
    [0, 0.83, 0, dark],
    [0.038, 0.94, 0, '#DADC8D'],
    [0.058, 1, 0, dark],
    [0.092, 0.86, 0, ''],
  ]);
  function plate(width: number, length: number, z: number, peak: number, lean: number) {
    loft(width, length, z, [
      [0.056, 0.88, 0, dark],
      [0.072, 1, 0, stone],
      [peak - 0.015, 0.44, lean, salt],
      [peak, 0.33, lean, ''],
    ]);
  }
  plate(0.149, 0.093, -0.132, 0.153, -0.024);
  plate(0.175, 0.115, -0.006, 0.22, 0.018);
  plate(0.158, 0.119, 0.106, 0.181, -0.029);
  return encodeMesh(
    level ? 'chime-shell-far' : 'chime-shell',
    [...faces].map(([tint, values]) => {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new Float32BufferAttribute(values, 3));
      geometry.computeVertexNormals();
      return { geometry, tint };
    }),
  );
}

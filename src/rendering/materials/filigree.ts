import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';

type Point = [number, number, number];
const turn = Math.PI * 2;

/** Swept, faceted wire with a flattened back. Positive Z faces the observer.
 * Keep each chased surface in the same vertex-colour batch as its host. */
export function filigree(xyz: number[] = [], rgb: number[] = [], uv: number[] = []) {
  const tint = new Color();
  const a = new Vector3(),
    b = new Vector3();
  function face(p: Point, q: Point, r: Point, colour: number) {
    a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    b.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]);
    a.cross(b).normalize();
    tint.setHex(colour).multiplyScalar(0.8 + 0.21 * a.y + 0.24 * Math.abs(a.z));
    for (const v of [p, q, r]) {
      xyz.push(...v);
      rgb.push(tint.r, tint.g, tint.b);
      uv.push((v[0] + v[2] * 0.57) / 1.65, (v[1] + v[2] * 0.31) / 1.65);
    }
  }

  // Sections lie in a plane normal to the centreline in XY. Closing the
  // ends lets the same cut serve as an exposed tooth or a buried channel.
  function sweep(path: Point[], width: number, colour: number, taper = 1, depth = 0.72) {
    const sides = 6;
    let last: Point[] = [];
    for (const [i, p] of path.entries()) {
      const q = path[i - 1] ?? p,
        r = path[i + 1] ?? p;
      const angle = Math.atan2(r[1] - q[1], r[0] - q[0]);
      const radius = width * (1 + ((taper - 1) * i) / (path.length - 1));
      const ring: Point[] = [];
      for (let j = 0; j < sides; j++) {
        const theta = (j * turn) / sides;
        const cross = radius * Math.cos(theta);
        ring.push([
          p[0] - Math.sin(angle) * cross,
          p[1] + Math.cos(angle) * cross,
          p[2] + Math.sin(theta) * radius * depth,
        ]);
      }
      for (const [j, here] of ring.entries()) {
        const k = (j + 1) % sides,
          next = ring[k],
          u = last[j],
          v = last[k];
        if (!next) continue;
        if (u && v) {
          face(u, v, here, colour);
          face(v, next, here, colour);
        } else face(here, p, next, colour);
        if (i === path.length - 1) face(p, here, next, colour);
      }
      last = ring;
    }
  }

  function arc(
    x: number,
    y: number,
    z: number,
    r: number,
    width: number,
    colour: number,
    start = 0,
    end = turn,
    aspect = 1,
  ) {
    const steps = Math.max(4, Math.ceil(Math.abs(end - start) * 9));
    const path: Point[] = [];
    for (let j = 0; j <= steps; j++) {
      const angle = start + (j * (end - start)) / steps;
      path.push([x + r * Math.cos(angle), y + r * Math.sin(angle) * aspect, z]);
    }
    sweep(path, width, colour);
  }

  // A raised domed stone with a dark girdle and a small flat table.
  function stud(x: number, y: number, z: number, r: number, colour: number, side = 1) {
    const sides = 12;
    function point(j: number, radius: number, h: number): Point {
      return [
        x + r * radius * Math.cos((j * turn) / sides),
        y + side * r * radius * Math.sin((j * turn) / sides),
        z + side * r * h,
      ];
    }
    for (let j = 0; j < sides; j++) {
      const p = point(j, 1, -0.22),
        q = point(j + 1, 1, -0.22);
      const u = point(j, 0.84, 0.25),
        v = point(j + 1, 0.84, 0.25);
      const f = point(j, 0.48, 0.54),
        g = point(j + 1, 0.48, 0.54);
      face(p, q, u, colour);
      face(q, v, u, colour);
      face(u, v, f, colour);
      face(v, g, f, colour);
      face(f, g, point(0, 0, 0.54), colour);
    }
  }

  function build() {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(xyz, 3));
    geo.setAttribute('color', new Float32BufferAttribute(rgb, 3));
    geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    return geo;
  }
  return { sweep, arc, stud, build };
}

export type Filigree = ReturnType<typeof filigree>;

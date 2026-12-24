import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import { entityId, type Vec3 } from '../../contracts';
import type { CityServices } from '../city/mason';
import { glowing } from '../glow';
import { stranger } from './plan';
import { frame } from './shape';

const { cos, max, PI, sin } = Math;
const TURN = PI * 2;

/** The body: a long drop with three soft corners that turn a little on the way up. `t` runs from 0 to 1. */
function skin(a: number, t: number, off = 0): Vector3 {
  const r = 0.72 * sin(PI * t ** 0.78) ** 0.74;
  const corner = 1 + 0.16 * cos(3 * a - t * 1.7) * sin(PI * t);
  const q = r * corner + off;
  return new Vector3(q * cos(a), 0.92 + 2.45 * t, q * sin(a));
}

/** Points and colours of rounded sheets, with corners shared, so that the light runs over them. */
class Sheet {
  private readonly at: number[] = [];
  private readonly rgb: number[] = [];
  private readonly faces: number[] = [];
  /** `rows` by `sides` corners, closed round the sides. */
  tube(
    rows: number,
    sides: number,
    point: (i: number, k: number) => Vector3,
    colour: (k: number) => Color,
  ) {
    const start = this.at.length / 3;
    for (let k = 0; k <= rows; k++)
      for (let i = 0; i < sides; i++) {
        const p = point(i, k);
        const { r, g, b } = colour(k);
        this.at.push(p.x, p.y, p.z);
        this.rgb.push(r, g, b);
        if (k === rows) continue;
        const [a, c] = [start + k * sides + i, start + k * sides + ((i + 1) % sides)];
        this.faces.push(a, a + sides, c, c, a + sides, c + sides);
      }
  }
  /** A flat patch from its middle to its edge. */
  fan(middle: Vector3, edge: readonly Vector3[], colour: Color) {
    const start = this.at.length / 3;
    for (const p of [middle, ...edge]) {
      this.at.push(p.x, p.y, p.z);
      this.rgb.push(colour.r, colour.g, colour.b);
    }
    edge.forEach((_, i) =>
      this.faces.push(start, start + 1 + ((i + 1) % edge.length), start + 1 + i),
    );
  }
  build(place: (u: number, h: number, v: number) => Vec3): BufferGeometry {
    for (let i = 0; i < this.at.length; i += 3) {
      const p = place(this.at[i] ?? 0, this.at[i + 1] ?? 0, this.at[i + 2] ?? 0);
      this.at.splice(i, 3, ...p);
    }
    const shape = new BufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute(this.at, 3));
    shape.setAttribute('color', new Float32BufferAttribute(this.rgb, 3));
    shape.setIndex(this.faces);
    shape.computeVertexNormals();
    return shape;
  }
}

/** Three of everything, and not a straight line in it. Nobody who built here made this. */
export function shapeStranger(): { readonly body: BufferGeometry; readonly eyes: BufferGeometry } {
  const [body, eyes] = [new Sheet(), new Sheet()];
  const place = frame(stranger);
  const [low, high, band] = [0x120d0c, 0x35241d, 0x7a3c24].map((c) => new Color(c));
  const shade = new Color();
  const [rows, sides] = [30, 30];
  body.tube(
    rows,
    sides,
    (i, k) => skin((i / sides) * TURN, k / rows),
    (k) => {
      shade.lerpColors(low ?? shade, high ?? shade, (k / rows) ** 1.4);
      return k === 22 ? shade.lerp(band ?? shade, 0.5) : shade;
    },
  );
  for (let leg = 0; leg < 3; leg++) {
    const a = (leg * TURN) / 3 + 0.25;
    const out = (r: number, h: number) => new Vector3(r * cos(a), h, r * sin(a));
    const line = new CatmullRomCurve3([
      out(0.3, 1.5),
      out(0.72, 1.62),
      out(1.12, 1.34),
      out(1.3, 0.72),
      out(1.42, 0.16),
      out(1.66, 0),
    ]);
    const side = new Vector3(-sin(a), 0, cos(a));
    const [steps, round] = [18, 10];
    body.tube(
      steps,
      round,
      (i, k) => {
        const t = k / steps;
        // It ends in a rounded toe.
        const toe = Math.sqrt(max(0, 1 - (max(0, t - 0.88) / 0.12) ** 2));
        const thick = (0.2 * (1 - t) ** 1.3 + 0.045 + 0.35 * max(0, t - 0.8)) * toe;
        const b = (i / round) * TURN;
        const above = new Vector3().crossVectors(side, line.getTangent(t));
        return line
          .getPoint(t)
          .addScaledVector(side, -cos(b) * thick * 1.12)
          .addScaledVector(above, sin(b) * thick * (t > 0.95 ? 0.5 : 0.86));
      },
      (k) => shade.lerpColors(high ?? shade, low ?? shade, k / steps),
    );
    // A slit between each two of them, let into the skin.
    const b = a + PI / 3;
    const eye = (size: number, off: number) =>
      Array.from({ length: 16 }, (_, i) => {
        const c = (i / 16) * TURN;
        return skin(b + 0.13 * size * cos(c) * Math.abs(cos(c)), 0.6 + 0.095 * size * sin(c), off);
      });
    body.fan(skin(b, 0.6, 0.012), eye(1.5, 0.004), low ?? shade);
    eyes.fan(skin(b, 0.6, 0.02), eye(1, 0.016), new Color(0xd8683a));
  }
  return { body: body.build(place), eyes: eyes.build(place) };
}

export function mountStranger({ render, physics }: CityServices) {
  const { body, eyes } = shapeStranger();
  const paint = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.3,
    metalness: 0.15,
    emissive: 0x0b0806,
  });
  const light = glowing({ base: 0.35, swing: 0.9, body: 0x1a0d08 });
  const parts = [new Mesh(body, paint), new Mesh(eyes, light)];
  const { position } = body.attributes;
  const collider = physics.addCollider({
    group: 'static',
    userData: entityId('expanse_late_answer'),
    position: [0, 0, 0],
    shape: {
      kind: 'trimesh',
      vertices: new Float32Array(position?.array ?? []),
      indices: new Uint32Array(body.index?.array ?? []),
    },
  });
  parts.forEach((part, i) => {
    part.name = i ? 'stranger-eyes' : 'stranger';
    render.add(part, 'world');
  });
  return {
    parts,
    dispose() {
      for (const part of parts) {
        render.remove(part);
        part.geometry.dispose();
      }
      physics.removeCollider(collider);
      paint.dispose();
      light.dispose();
    },
  };
}

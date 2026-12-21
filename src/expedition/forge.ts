import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  OctahedronGeometry,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

type Triple = readonly [number, number, number];

export interface Placing {
  readonly at?: Triple;
  readonly turn?: Triple;
  readonly scale?: number | Triple;
  /** Colour at the top of the part. The base keeps the main tint. */
  readonly tip?: number;
  /** Facet-to-facet variation, 0 to 1. */
  readonly grain?: number;
}

/**
 * Builds one vertex-coloured, faceted batch out of simple solids, so a whole prop costs a
 * single draw. Everything here is authored in metres with +Y up.
 */
export class Forge {
  private readonly positions: number[] = [];
  private readonly colours: number[] = [];
  private seed = 1;

  constructor(private readonly shade = 0.34) {}

  /** Repeatable. The same prop comes out identical on every load. */
  random(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return (this.seed & 0xffff) / 0xffff;
  }

  part(shape: BufferGeometry, tint: number, placing: Placing = {}): this {
    const { at = [0, 0, 0], turn = [0, 0, 0], scale = 1, tip = tint, grain = 0.08 } = placing;
    const size = typeof scale === 'number' ? ([scale, scale, scale] as const) : scale;
    const matrix = new Matrix4().compose(
      new Vector3(...at),
      new Quaternion().setFromEuler(new Euler(...turn)),
      new Vector3(...size),
    );
    const flat = shape.index ? shape.toNonIndexed() : shape;
    flat.computeBoundingBox();
    const box = flat.boundingBox;
    const low = box?.min.y ?? 0;
    const span = Math.max(1e-6, (box?.max.y ?? 1) - low);
    const position = flat.getAttribute('position');
    const base = new Color(tint);
    const crown = new Color(tip);
    const colour = new Color();
    const point = new Vector3();
    let vary = 1;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      const rise = (point.y - low) / span;
      if (i % 3 === 0) vary = 1 - grain + 2 * grain * this.random();
      colour.lerpColors(base, crown, rise).multiplyScalar(vary);
      point.applyMatrix4(matrix);
      this.positions.push(point.x, point.y, point.z);
      this.colours.push(colour.r, colour.g, colour.b);
    }
    if (flat !== shape) flat.dispose();
    shape.dispose();
    return this;
  }

  box(tint: number, size: Triple, placing?: Placing): this {
    return this.part(new BoxGeometry(...size), tint, placing);
  }
  /** Panels and housings: a box with one soft edge that catches the light. */
  panel(tint: number, size: Triple, placing?: Placing, edge = 0.04): this {
    const radius = Math.min(edge, Math.min(...size) * 0.45);
    return this.part(new RoundedBoxGeometry(...size, 1, radius), tint, placing);
  }
  tube(tint: number, top: number, bottom: number, height: number, sides = 8, placing?: Placing) {
    return this.part(new CylinderGeometry(top, bottom, height, sides), tint, placing);
  }
  cone(tint: number, radius: number, height: number, sides = 6, placing?: Placing): this {
    return this.part(new ConeGeometry(radius, height, sides), tint, placing);
  }
  rock(tint: number, radius: number, placing?: Placing, detail = 0): this {
    return this.part(new IcosahedronGeometry(radius, detail), tint, placing);
  }
  gem(tint: number, radius: number, placing?: Placing): this {
    return this.part(new OctahedronGeometry(radius), tint, placing);
  }
  hoop(tint: number, radius: number, thickness: number, sides = 12, placing?: Placing): this {
    return this.part(new TorusGeometry(radius, thickness, 5, sides), tint, placing);
  }
  /** A six-sided crystal with a bevelled point, standing on its origin. */
  spar(tint: number, tip: number, radius: number, height: number, placing: Placing = {}): this {
    const body = new CylinderGeometry(radius * 0.86, radius, height * 0.72, 6);
    body.translate(0, height * 0.36, 0);
    const crown = new ConeGeometry(radius * 0.86, height * 0.28, 6);
    crown.translate(0, height * 0.86, 0);
    const edge = new Color(tint).lerp(new Color(tip), 0.72).getHex();
    return this.part(body, tint, { ...placing, tip: edge }).part(crown, edge, { ...placing, tip });
  }
  /** A thin curved leaf: `bend` metres of lean over its height, tapering to a point. */
  leaf(
    tint: number,
    tip: number,
    height: number,
    width: number,
    bend: number,
    placing: Placing = {},
    rows = 4,
  ): this {
    const points: number[] = [];
    const at = (row: number, side: number): Triple => {
      const t = row / rows;
      const half = width * 0.5 * Math.sin(Math.PI * Math.min(0.999, 0.18 + 0.82 * t)) ** 0.8;
      return [
        side * half,
        height * t * (1 - 0.18 * t * Math.abs(bend)),
        bend * t * t - Math.abs(side) * half * 0.35,
      ];
    };
    const face = (a: Triple, b: Triple, c: Triple) => {
      points.push(...a, ...b, ...c, ...a, ...c, ...b);
    };
    for (let row = 0; row < rows; row++) {
      for (const side of [-1, 1]) {
        const [a, b, c, d] = [at(row, 0), at(row, side), at(row + 1, side), at(row + 1, 0)];
        face(a, b, c);
        face(a, c, d);
      }
    }
    const shape = new BufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute(points, 3));
    return this.part(shape, tint, { ...placing, tip });
  }

  /** Darkens the foot of the prop so that it sits in the ground instead of on it. */
  build(contact = 0.3): BufferGeometry {
    const { positions, colours, shade } = this;
    for (let i = 0; i < positions.length; i += 3) {
      const rise = Math.max(0, Math.min(1, (positions[i + 1] ?? 0) / contact));
      const value = 1 - shade * (1 - rise);
      for (let c = 0; c < 3; c++) colours[i + c] = (colours[i + c] ?? 0) * value;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

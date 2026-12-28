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
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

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

/** One rounded-rectangle section of a hull or a corridor, along X. */
export interface Station {
  readonly x: number;
  readonly half: number;
  readonly low: number;
  readonly high: number;
  /** 2 is an ellipse, 8 almost a box. */
  readonly square?: number;
}

/** A point on a section, and the tint there. */
export type Paint = (x: number, y: number, z: number, angle: number) => number;

/** A baked lamp. Its light fades with distance and with the angle of the surface. */
export interface Lamp {
  readonly at: Triple;
  readonly colour: number;
  readonly power: number;
  readonly reach: number;
}

export function sectionPoint(station: Station, angle: number): Triple {
  const { x, half, low, high, square = 3 } = station;
  const power = 2 / square;
  // A fractional power turns rounding noise at the quarter points into a visible crack.
  const clean = (value: number) => (Math.abs(value) < 1e-9 ? 0 : value);
  const c = clean(Math.cos(angle));
  const s = clean(Math.sin(angle));
  return [
    x,
    (low + high) / 2 + ((high - low) / 2) * Math.sign(s) * Math.abs(s) ** power,
    half * Math.sign(c) * Math.abs(c) ** power,
  ];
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

  /** Corners of all the faces so far, three to a face, in the order in which they were drawn. */
  get corners(): number {
    return this.positions.length / 3;
  }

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

  private triangle(points: readonly Triple[], tints: readonly number[]): void {
    const colour = new Color();
    let last = -1;
    for (const [i, point] of points.entries()) {
      this.positions.push(...point);
      const tint = tints[i] ?? 0xffffff;
      if (tint !== last) colour.set((last = tint));
      this.colours.push(colour.r, colour.g, colour.b);
    }
  }

  quad(a: Triple, b: Triple, c: Triple, d: Triple, tints: readonly number[]): this {
    const [ta = 0, tb = ta, tc = ta, td = ta] = tints;
    this.triangle([a, b, c], [ta, tb, tc]);
    this.triangle([a, c, d], [ta, tc, td]);
    return this;
  }

  face(a: Triple, b: Triple, c: Triple, tint: number): this {
    this.triangle([a, b, c], [tint, tint, tint]);
    return this;
  }

  /** Skins rounded sections in order. `inward` turns the surface to face the inside of a room. */
  loft(
    stations: readonly Station[],
    angles: readonly number[],
    paint: Paint,
    inward = false,
  ): this {
    const at = (row: number, column: number): readonly [Triple, number] => {
      const station = stations[row];
      const angle = angles[column];
      if (!station || angle === undefined) throw new Error('Loft index out of range');
      const point = sectionPoint(station, angle);
      return [point, paint(...point, angle)];
    };
    for (let row = 0; row + 1 < stations.length; row++) {
      for (let column = 0; column + 1 < angles.length; column++) {
        const [a, ta] = at(row, column);
        const [b, tb] = at(row, column + 1);
        const [c, tc] = at(row + 1, column + 1);
        const [d, td] = at(row + 1, column);
        if (inward) this.quad(a, b, c, d, [ta, tb, tc, td]);
        else this.quad(a, d, c, b, [ta, td, tc, tb]);
      }
    }
    return this;
  }

  /** A ring between two sections, or a closed cap when `inner` shrinks to a point. */
  collar(
    outer: Station,
    inner: Station,
    angles: readonly number[],
    paint: Paint,
    facing: 1 | -1 = 1,
  ): this {
    for (let i = 0; i + 1 < angles.length; i++) {
      const [from = 0, to = 0] = [angles[i], angles[i + 1]];
      const a = sectionPoint(outer, from);
      const b = sectionPoint(inner, from);
      const c = sectionPoint(inner, to);
      const d = sectionPoint(outer, to);
      const tints = [paint(...a, from), paint(...b, from), paint(...c, to), paint(...d, to)];
      if (facing > 0) this.quad(a, b, c, d, tints);
      else this.quad(d, c, b, a, tints.reverse());
    }
    return this;
  }

  /**
   * Everything from another batch, colours included, with each point moved by `place`. A face
   * goes when `place` answers null for all three of its corners.
   */
  graft(other: Forge, place: (point: Triple) => Triple | null): this {
    const { positions, colours } = other;
    for (let face = 0; face * 9 < positions.length; face++) {
      const corners = [0, 1, 2].map((corner): Triple => {
        const from = face * 9 + corner * 3;
        return [positions[from] ?? 0, positions[from + 1] ?? 0, positions[from + 2] ?? 0];
      });
      const moved = corners.map(place);
      if (moved.every((point) => !point)) continue;
      for (const [i, point] of moved.entries())
        this.positions.push(...(point ?? corners[i] ?? ([0, 0, 0] as const)));
      this.colours.push(...colours.slice(face * 9, face * 9 + 9));
    }
    return this;
  }

  /**
   * Smooth across gentle bends and crisp at real edges. For hulls and machined parts. Corners
   * within a centimetre count as one, so something held in the hand asks for a `finer` look.
   */
  buildSmooth(contact = 0, crease = 0.6, finer = 1): BufferGeometry {
    const flat = contact ? this.build(contact) : this.plain();
    flat.scale(finer, finer, finer);
    const geometry = toCreasedNormals(flat, crease);
    if (geometry !== flat) flat.dispose();
    geometry.scale(1 / finer, 1 / finer, 1 / finer);
    geometry.computeBoundingSphere();
    return geometry;
  }

  private plain(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colours, 3));
    return geometry;
  }

  /**
   * Bakes an interior: fixed lamps, a soft fill and darker corners go into the vertex colours,
   * so a warm room costs one unlit draw and no live lights. `room` is its inner extent.
   */
  bakeRoom(
    lamps: readonly Lamp[],
    fill: number,
    room: { readonly min: Triple; readonly max: Triple },
    glow: (x: number, y: number, z: number) => number = () => 0,
  ): BufferGeometry {
    const geometry = this.buildSmooth();
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const colour = geometry.getAttribute('color');
    const base = new Color(fill);
    const lights = lamps.map((lamp) => ({
      ...lamp,
      tint: new Color(lamp.colour),
      place: new Vector3(...lamp.at),
    }));
    const p = new Vector3();
    const n = new Vector3();
    const toward = new Vector3();
    const sum = new Color();
    const albedo = new Color();
    const near = (gap: number, facing: number) =>
      Math.abs(facing) > 0.5 ? 1 : 1 - 0.36 * Math.exp(-Math.max(0, gap) / 0.2);
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i);
      n.fromBufferAttribute(normal, i);
      albedo.setRGB(colour.getX(i), colour.getY(i), colour.getZ(i));
      sum.copy(base);
      const { min, max } = room;
      const shade =
        near(p.y - min[1], n.y) *
        near(max[1] - p.y, n.y) *
        near(p.z - min[2], n.z) *
        near(max[2] - p.z, n.z) *
        near(max[0] - p.x, n.x);
      for (const { place, tint, power, reach } of lights) {
        toward.subVectors(place, p);
        const distance = toward.length();
        // Half-Lambert wrap: small rooms are full of bounced light.
        const facing = 0.5 + 0.5 * (toward.dot(n) / Math.max(1e-4, distance));
        const falloff = 1 / (1 + (distance / reach) ** 2);
        const amount = power * facing * facing * falloff;
        sum.r += tint.r * amount;
        sum.g += tint.g * amount;
        sum.b += tint.b * amount;
      }
      const own = glow(p.x, p.y, p.z);
      colour.setXYZ(
        i,
        albedo.r * (sum.r * shade + own),
        albedo.g * (sum.g * shade + own),
        albedo.b * (sum.b * shade + own),
      );
    }
    return geometry;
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

import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Matrix3,
  Matrix4,
  Path,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Uint32BufferAttribute,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Finish } from './finishes';
import { hollows } from './hollows';

export type Triple = readonly [number, number, number];
export type Pair = readonly [number, number];
/** A point of an outline, and how round the corner is there. */
type Corner = readonly [x: number, y: number, round?: number];

const { cos, hypot, max, min, PI, sin } = Math;
export const TAU = PI * 2;
export const HALF = PI / 2;
const NONE: Triple = [0, 0, 0];
/** Two edges that meet at less than this are one round surface. */
const CREASE = 0.62;

/** What is solid, or what is seen through. Each is one drawing. */
class Batch {
  readonly at: number[] = [];
  readonly normal: number[] = [];
  readonly colour: number[] = [];
  readonly finish: number[] = [];
  readonly faces: number[] = [];

  build(scale: number, shift: Vector3): BufferGeometry {
    const geometry = new BufferGeometry();
    const at = new Float32Array(this.at.length);
    for (let i = 0; i < at.length; i += 3) {
      at[i] = ((this.at[i] ?? 0) - shift.x) * scale;
      at[i + 1] = ((this.at[i + 1] ?? 0) - shift.y) * scale;
      at[i + 2] = ((this.at[i + 2] ?? 0) - shift.z) * scale;
    }
    geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colour, 3));
    geometry.setAttribute('finish', new Float32BufferAttribute(this.finish, 4));
    geometry.setIndex(new Uint32BufferAttribute(this.faces, 1));
    return geometry;
  }
}

/** A finished thing, standing on Y = 0 with its front to +Z. */
export interface Piece {
  readonly solid: BufferGeometry;
  /** Its glass, if it has any. */
  readonly clear: BufferGeometry | null;
  readonly height: number;
  /** Half of what it takes up to the sides, and to the front and back. */
  readonly half: Pair;
}

/**
 * Makes small things that are looked at from close by: edges are broken, round parts are round, and
 * every part says what it is made of. Any unit will do, because the whole is brought to size at
 * the end. X is to the right, Y up and Z towards whoever looks.
 */
export class Smith {
  private readonly solid = new Batch();
  private readonly clear = new Batch();
  private frame = new Matrix4();
  private seed = 7;
  /**
   * How long one unit is beside the ten or so that most things here are high. Something drawn in
   * smaller units says so, or its small parts are made far finer than anybody can see.
   */
  unit = 1;
  /** The part that is being drawn now, by the name that `part` gave it. */
  private drawing = '';

  /**
   * Draws the whole thing, or only one part of it, or all but one part. '' is everything that no part
   * is made of.
   */
  constructor(
    private readonly only: string | null = null,
    private readonly without: string | null = null,
  ) {}

  /** What comes off, runs out or is eaten, so that a hand can have the thing without it. */
  part(name: string, make: () => void): this {
    const { drawing } = this;
    this.drawing = name;
    make();
    this.drawing = drawing;
    return this;
  }

  /** The same on every run. */
  chance(from = 0, to = 1): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return from + ((to - from) * (this.seed & 0xffff)) / 0xffff;
  }

  /** Whatever `make` adds is moved, turned and scaled as one. */
  group(at: Triple, turn: Triple, scale: number | Triple, make: () => void): this {
    const { frame } = this;
    this.frame = frame.clone().multiply(placed(at, turn, scale));
    make();
    this.frame = frame;
    return this;
  }
  /** Several of the same in a circle about the upright. Each has its front outwards. */
  round(count: number, make: (angle: number, i: number) => void, from = 0): this {
    for (let i = 0; i < count; i++) {
      const angle = from + (i / count) * TAU;
      this.group(NONE, [0, angle, 0], 1, () => {
        make(angle, i);
      });
    }
    return this;
  }
  /** On the right and mirrored on the left. */
  both(make: (side: number) => void): this {
    make(1);
    return this.group(NONE, NONE, [-1, 1, 1], () => {
      make(-1);
    });
  }

  add(shape: BufferGeometry, finish: Finish, at: Triple = NONE, turn = NONE): this {
    if ((this.only ?? this.drawing) !== this.drawing || this.without === this.drawing) {
      shape.dispose();
      return this;
    }
    const matrix = this.frame.clone().multiply(placed(at, turn, 1));
    const flipped = matrix.determinant() < 0;
    const normals = new Matrix3().getNormalMatrix(matrix);
    const batch = finish.clear ? this.clear : this.solid;
    const first = batch.at.length / 3;
    const place = shape.getAttribute('position');
    const way = shape.getAttribute('normal');
    const own = shape.getAttribute('color');
    const colour = new Color(finish.colour);
    const p = new Vector3();
    const { metal = 0, rough = 0.5, glow = 0, weave = 0 } = finish;
    for (let i = 0; i < place.count; i++) {
      p.fromBufferAttribute(place, i).applyMatrix4(matrix);
      batch.at.push(p.x, p.y, p.z);
      p.fromBufferAttribute(way, i).applyMatrix3(normals).normalize();
      batch.normal.push(p.x, p.y, p.z);
      if ((own as typeof own | undefined) && !finish.plain)
        batch.colour.push(own.getX(i), own.getY(i), own.getZ(i));
      else batch.colour.push(colour.r, colour.g, colour.b);
      batch.finish.push(metal, rough, glow, weave);
    }
    const { index } = shape;
    const count = index?.count ?? place.count;
    const corner = (i: number) => first + (index ? index.getX(i) : i);
    for (let i = 0; i + 2 < count; i += 3)
      if (flipped) batch.faces.push(corner(i), corner(i + 2), corner(i + 1));
      else batch.faces.push(corner(i), corner(i + 1), corner(i + 2));
    shape.dispose();
    return this;
  }

  /** A box with soft edges. */
  box(finish: Finish, size: Triple, at?: Triple, turn?: Triple, soft?: number): this {
    const least = min(...size);
    const radius = min(soft ?? least * 0.18, least * 0.49);
    // A small edge needs fewer steps to look round.
    const seen = radius / this.unit;
    const steps = seen > 0.19 ? 3 : seen > 0.07 ? 2 : 1;
    return this.add(new RoundedBoxGeometry(...size, steps, radius), finish, at, turn);
  }

  /** A turned part with its edges broken. It stands up, with its middle at `at`. */
  rod(
    finish: Finish,
    radius: number | Pair,
    long: number,
    at?: Triple,
    turn?: Triple,
    soft?: number,
    sides?: number,
  ): this {
    const [low, high] = typeof radius === 'number' ? [radius, radius] : radius;
    const e = soft ?? min(low || 9, high || 9, long) * 0.14;
    const y = long / 2;
    return this.lathe(
      finish,
      [
        [0, -y],
        [max(0, low - e), -y],
        [low, -y + min(e, y)],
        [high, y - min(e, y)],
        [max(0, high - e), y],
        [0, y],
      ],
      at,
      turn,
      sides ?? roundness(max(low, high) / this.unit),
    );
  }

  /** An outline of radius and height from below to above, turned about the upright. */
  lathe(
    finish: Finish,
    outline: readonly Pair[],
    at?: Triple,
    turn?: Triple,
    sides?: number,
    arc = TAU,
  ): this {
    return this.add(turned(outline, sides ?? 36, arc), finish, at, turn);
  }

  ball(finish: Finish, size: number | Triple, at: Triple = NONE, turn: Triple = NONE): this {
    const scale = typeof size === 'number' ? ([size, size, size] as const) : size;
    return this.group(at, turn, scale, () => {
      const fine = roundness((typeof size === 'number' ? size : max(...size)) / this.unit);
      this.add(new SphereGeometry(1, fine, Math.ceil(fine * 0.6)), finish);
    });
  }

  /** It lies flat. An open one has its ends closed. */
  ring(finish: Finish, radius: number, thick: number, at?: Triple, turn?: Triple, arc = TAU): this {
    if (arc < TAU) {
      const steps = Math.ceil((arc / TAU) * 40) + 2;
      const points = Array.from({ length: steps }, (_, i): Triple => {
        const a = (i / (steps - 1)) * arc;
        return [cos(a) * radius, 0, -sin(a) * radius];
      });
      return this.hose(finish, thick, points, at, turn);
    }
    const shape = new TorusGeometry(
      radius,
      thick,
      thick / this.unit > 0.3 ? 14 : 8,
      roundness(radius / this.unit) + 10,
    );
    return this.add(shape.rotateX(HALF), finish, at, turn);
  }

  /** Through every point, with round ends. */
  hose(
    finish: Finish,
    radius: number,
    points: readonly Triple[],
    at?: Triple,
    turn?: Triple,
    closed = false,
    fine = 5,
  ): this {
    const line = new CatmullRomCurve3(
      points.map((point) => new Vector3(...point)),
      closed,
      'centripetal',
    );
    const steps = max(8, points.length * fine);
    this.add(new TubeGeometry(line, steps, radius, 9, closed), finish, at, turn);
    if (!closed)
      for (const t of [0, 1]) {
        const end = line.getPoint(t);
        this.group(at ?? NONE, turn ?? NONE, 1, () => {
          this.group(end.toArray(), NONE, radius, () => {
            this.add(new SphereGeometry(1, 9, 6), finish);
          });
        });
      }
    return this;
  }

  /** Wire wound along the upright. */
  coil(
    finish: Finish,
    radius: number | Pair,
    thick: number,
    long: number,
    turns: number,
    at?: Triple,
    turn?: Triple,
  ): this {
    const [from, to] = typeof radius === 'number' ? [radius, radius] : radius;
    const steps = Math.ceil(turns * 14);
    const points = Array.from({ length: steps + 1 }, (_, i): Triple => {
      const t = i / steps;
      const a = t * turns * TAU;
      const r = from + (to - from) * t;
      return [cos(a) * r, (t - 0.5) * long, sin(a) * r];
    });
    return this.hose(finish, thick, points, at, turn, false, 1);
  }

  /** Cut out of plate. The outline is seen from the front, and the plate has its middle there. */
  slab(
    finish: Finish,
    outline: readonly Corner[],
    thick: number,
    at?: Triple,
    turn?: Triple,
    soft = thick * 0.18,
    holes: readonly (readonly [x: number, y: number, r: number])[] = [],
  ): this {
    const shape = rounded(outline);
    for (const [x, y, r] of holes) {
      const hole = new Path();
      hole.absarc(x, y, r, 0, TAU, true);
      shape.holes.push(hole);
    }
    const depth = max(1e-3, thick - soft * 2);
    const cut = new ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: soft > 0,
      bevelSize: soft,
      bevelOffset: -soft,
      bevelThickness: soft,
      bevelSegments: 2,
      curveSegments: 10,
    });
    cut.translate(0, 0, -depth / 2);
    return this.add(creased(cut), finish, at, turn);
  }

  /**
   * A bent sheet with a thickness. `point` goes from 0 to 1 both ways, and the sheet lies on both
   * sides of it. With `shut` the ends of the first way meet.
   */
  sheet(
    finish: Finish,
    point: (u: number, v: number) => Triple,
    across: number,
    along: number,
    thick: number,
    at?: Triple,
    turn?: Triple,
    shut = false,
  ): this {
    return this.add(sheet(point, across, along, thick, shut), finish, at, turn);
  }

  /** The head of a screw, looking along +Z. */
  screw(finish: Finish, radius: number, at: Triple, turn: Triple = NONE): this {
    return this.group(at, turn, 1, () => {
      this.rod(
        finish,
        [radius, radius * 0.82],
        radius * 0.7,
        NONE,
        [HALF, 0, 0],
        radius * 0.18,
        16,
      );
      this.box(
        { colour: 0x141b20, rough: 0.9 },
        [radius * 1.3, radius * 0.26, radius * 0.2],
        [0, 0, radius * 0.29],
        [0, 0, at[0] * 3 + at[1] * 5],
      );
    });
  }

  /** As it was drawn, where it was drawn, or that many times as large. */
  asDrawn(scale = 1): Pick<Piece, 'solid' | 'clear'> {
    const solid = this.solid.build(scale, new Vector3());
    if (this.solid.faces.length) hollows(solid);
    const { clear } = this;
    return { solid, clear: clear.faces.length ? clear.build(scale, new Vector3()) : null };
  }

  /** Brings the whole to `size`, which is its longest side in metres, and stands it on the plate. */
  finish(size: number): Piece {
    const [low, high] = [new Vector3(1e9, 1e9, 1e9), new Vector3(-1e9, -1e9, -1e9)];
    const p = new Vector3();
    for (const { at } of [this.solid, this.clear])
      for (let i = 0; i < at.length; i += 3) {
        p.fromArray(at, i);
        low.min(p);
        high.max(p);
      }
    const span = high.clone().sub(low);
    const scale = size / max(span.x, span.y, span.z);
    const shift = new Vector3((low.x + high.x) / 2, low.y, (low.z + high.z) / 2);
    const solid = this.solid.build(scale, shift);
    const clear = this.clear.faces.length ? this.clear.build(scale, shift) : null;
    hollows(solid);
    return {
      solid,
      clear,
      height: span.y * scale,
      half: [(span.x * scale) / 2, (span.z * scale) / 2],
    };
  }
}

/** Sides that a round part of this size needs to look round. */
const roundness = (radius: number) => (radius < 0.4 ? 14 : radius < 1 ? 22 : 38);

function placed(at: Triple, turn: Triple, scale: number | Triple): Matrix4 {
  const size = typeof scale === 'number' ? ([scale, scale, scale] as const) : scale;
  return new Matrix4().compose(
    new Vector3(...at),
    new Quaternion().setFromEuler(new Euler(...turn)),
    new Vector3(...size),
  );
}

/** Corners cut round, for `slab`. */
function rounded(outline: readonly Corner[]): Shape {
  const shape = new Shape();
  const at = (i: number) => outline[(i + outline.length) % outline.length] ?? ([0, 0] as const);
  for (let i = 0; i < outline.length; i++) {
    const [x, y, r = 0] = at(i);
    const toward = ([tx, ty]: Corner): Pair => {
      const far = hypot(tx - x, ty - y) || 1;
      const go = min(r, far * 0.5) / far;
      return [x + (tx - x) * go, y + (ty - y) * go];
    };
    const [from, to] = [toward(at(i - 1)), toward(at(i + 1))];
    if (i) shape.lineTo(...from);
    else shape.moveTo(...from);
    if (r > 0) shape.quadraticCurveTo(x, y, ...to);
  }
  shape.closePath();
  return shape;
}

/** Smooth round gentle bends, and sharp at real edges. */
function creased(shape: BufferGeometry): BufferGeometry {
  const flat = shape.index ? shape.toNonIndexed() : shape;
  const place = flat.getAttribute('position');
  const faces: Vector3[] = [];
  const around = new Map<string, number[]>();
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  flat.computeBoundingBox();
  const span = flat.boundingBox?.getSize(new Vector3()).length() ?? 1;
  const step = 1e4 / span;
  const key = (i: number) =>
    `${Math.round(place.getX(i) * step)},${Math.round(place.getY(i) * step)},${Math.round(place.getZ(i) * step)}`;
  for (let i = 0; i < place.count; i += 3) {
    a.fromBufferAttribute(place, i);
    b.fromBufferAttribute(place, i + 1).sub(a);
    c.fromBufferAttribute(place, i + 2).sub(a);
    // Its length is twice the area, so that a sliver counts for little.
    faces.push(new Vector3().crossVectors(b, c));
    for (let k = 0; k < 3; k++) {
      const name = key(i + k);
      const list = around.get(name);
      if (list) list.push(i / 3);
      else around.set(name, [i / 3]);
    }
  }
  const units = faces.map((face) => face.clone().normalize());
  const normal = new Float32Array(place.count * 3);
  const limit = cos(CREASE);
  for (let i = 0; i < place.count; i++) {
    const own = units[(i / 3) | 0];
    if (!own) continue;
    a.set(0, 0, 0);
    for (const face of around.get(key(i)) ?? []) {
      const [way, weight] = [units[face], faces[face]];
      if (way && weight && way.dot(own) > limit) a.add(weight);
    }
    if (a.lengthSq() < 1e-20) a.copy(own);
    a.normalize().toArray(normal, i * 3);
  }
  flat.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  if (flat !== shape) shape.dispose();
  return flat;
}

function turned(line: readonly Pair[], sides: number, arc: number): BufferGeometry {
  // A whole outline may be given either way round. Its outside is on the right going up.
  const [head, tail] = [line[0], line.at(-1)];
  const whole =
    head && tail && ((!head[0] && !tail[0]) || hypot(head[0] - tail[0], head[1] - tail[1]) < 1e-6);
  let area = 0;
  for (const [i, [r, y]] of line.entries()) {
    const [r1, y1] = line[(i + 1) % line.length] ?? [0, 0];
    area += r * y1 - r1 * y;
  }
  const outline = whole && area < 0 ? [...line].reverse() : line;
  // Every stretch has its own way out. Where two of them hardly bend, they share one.
  const ways = outline.slice(1).map(([r, y], i): Pair => {
    const [r0, y0] = outline[i] ?? [0, 0];
    const long = hypot(r - r0, y - y0) || 1;
    return [(y - y0) / long, -(r - r0) / long];
  });
  const rows: { r: number; y: number; n: Pair }[] = [];
  const faces: number[] = [];
  const at: number[] = [];
  const normal: number[] = [];
  for (let i = 0; i < ways.length; i++) {
    const own = ways[i] ?? [1, 0];
    for (const [end, other] of [
      [i, ways[i - 1]],
      [i + 1, ways[i + 1]],
    ] as const) {
      const [r = 0, y = 0] = outline[end] ?? [];
      let n = own;
      if (other && other[0] * own[0] + other[1] * own[1] > cos(CREASE)) {
        const sum: Pair = [own[0] + other[0], own[1] + other[1]];
        const long = hypot(...sum);
        n = [sum[0] / long, sum[1] / long];
      }
      rows.push({ r, y, n });
    }
  }
  const columns = sides + 1;
  for (const { r, y, n } of rows)
    for (let k = 0; k < columns; k++) {
      const a = (k / sides) * arc;
      const [c, s] = [cos(a), sin(a)];
      at.push(r * s, y, r * c);
      normal.push(n[0] * s, n[1], n[0] * c);
    }
  for (let row = 0; row < rows.length; row += 2)
    for (let k = 0; k < sides; k++) {
      const [p, q] = [row * columns + k, (row + 1) * columns + k];
      if ((rows[row]?.r ?? 0) > 1e-9) faces.push(p, p + 1, q + 1);
      if ((rows[row + 1]?.r ?? 0) > 1e-9) faces.push(p, q + 1, q);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setIndex(faces);
  return geometry;
}

function sheet(
  point: (u: number, v: number) => Triple,
  across: number,
  along: number,
  thick: number,
  shut: boolean,
): BufferGeometry {
  const wide = across + 1;
  const tall = along + 1;
  const middle: Vector3[] = [];
  for (let j = 0; j < tall; j++)
    for (let i = 0; i < wide; i++)
      middle.push(new Vector3(...point(shut ? (i % across) / across : i / across, j / along)));
  const get = (i: number, j: number) => {
    const column = shut ? (i + across) % across : max(0, min(across, i));
    return middle[max(0, min(along, j)) * wide + column] ?? new Vector3();
  };
  const ways: Vector3[] = [];
  const [du, dv] = [new Vector3(), new Vector3()];
  for (let j = 0; j < tall; j++)
    for (let i = 0; i < wide; i++) {
      du.subVectors(get(i + 1, j), get(i - 1, j));
      dv.subVectors(get(i, j + 1), get(i, j - 1));
      const way = du.clone().cross(dv);
      ways.push(way.lengthSq() < 1e-18 ? new Vector3(0, 1, 0) : way.normalize());
    }
  const [at, normal, faces]: [number[], number[], number[]] = [[], [], []];
  const put = (p: Vector3, n: Vector3, off: number, way = n, sign = 1) => {
    at.push(p.x + n.x * off, p.y + n.y * off, p.z + n.z * off);
    normal.push(way.x * sign, way.y * sign, way.z * sign);
    return at.length / 3 - 1;
  };
  for (const side of [1, -1]) {
    const first = at.length / 3;
    for (const [i, p] of middle.entries()) {
      const n = ways[i];
      if (n) put(p, n, (side * thick) / 2, n, side);
    }
    for (let j = 0; j < along; j++)
      for (let i = 0; i < across; i++) {
        const a = first + j * wide + i;
        const [b, c, d] = [a + 1, a + wide + 1, a + wide];
        if (side > 0) faces.push(a, b, c, a, c, d);
        else faces.push(a, c, b, a, d, c);
      }
  }
  // Its edges, so that nothing can be looked into.
  const edge = (from: number, to: number, out: Vector3) => {
    const [p, q, n, m] = [middle[from], middle[to], ways[from], ways[to]];
    if (!p || !q || !n || !m) return;
    const half = thick / 2;
    const [a, b] = [put(p, n, half, out), put(q, m, half, out)];
    const [c, d] = [put(q, m, -half, out), put(p, n, -half, out)];
    // Whichever way round shows it from outside.
    du.fromArray(at, b * 3).sub(dv.fromArray(at, a * 3));
    const down = new Vector3().fromArray(at, d * 3).sub(dv);
    if (du.cross(down).dot(out) > 0) faces.push(a, b, d, b, c, d);
    else faces.push(a, d, b, b, d, c);
  };
  const out = new Vector3();
  for (let i = 0; i < across; i++) {
    const [low, high] = [i, along * wide + i];
    edge(low + 1, low, out.subVectors(get(i, 0), get(i, 1)).normalize());
    edge(high, high + 1, out.subVectors(get(i, along), get(i, along - 1)).normalize());
  }
  if (!shut)
    for (let j = 0; j < along; j++) {
      const [left, right] = [j * wide, j * wide + across];
      edge(left, left + wide, out.subVectors(get(0, j), get(1, j)).normalize());
      edge(right + wide, right, out.subVectors(get(across, j), get(across - 1, j)).normalize());
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setIndex(faces);
  return geometry;
}

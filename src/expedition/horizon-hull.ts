import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Euler,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { Forge, type Placing, type Station } from './forge';
import {
  DECK,
  HAWSE,
  HEADLAMPS,
  SCREWS,
  THRUSTERS,
  deck as deckEdge,
  pool,
  sail,
  sections,
} from './horizon-plan';

export type Triple = readonly [number, number, number];
type Pair = readonly [number, number];

export const tints = {
  ivory: 0xe7dec3,
  pale: 0xf3ecd8,
  accent: 0xf47736,
  slate: 0x39505c,
  deep: 0x26363f,
  seal: 0x17222d,
  steel: 0x8b9aa2,
  cloth: 0x345368,
  cream: 0xd8d0ba,
  timber: 0x8d8468,
  brass: 0xb8935a,
} as const;
const { ivory, pale, accent, slate, deep, seal, steel, timber, brass } = tints;

// ----------------------------------------------------------------------------------- Slipway

const mixed = (a: number, b: number, t: number) => a + (b - a) * t;
export const between = (a: Triple, b: Triple, t: number): Triple => [
  mixed(a[0], b[0], t),
  mixed(a[1], b[1], t),
  mixed(a[2], b[2], t),
];
/** So many numbers, evenly from one to the other. */
export const evenly = (from: number, to: number, steps: number): number[] =>
  Array.from({ length: steps + 1 }, (_, i) => mixed(from, to, i / steps));

const linear = new Map<number, Triple>();
function light(hex: number): Triple {
  let known = linear.get(hex);
  if (!known) {
    const { r, g, b } = new Color(hex);
    linear.set(hex, (known = [r, g, b]));
  }
  return known;
}

const poseOf = ({ at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }: Placing): Matrix4 =>
  new Matrix4().compose(
    new Vector3(...at),
    new Quaternion().setFromEuler(new Euler(...turn)),
    typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale),
  );

/** A frame at `at` whose Y axis is `up` and whose X axis is as near to `along` as that allows. */
export function frameAt(at: Triple, up: Triple, along: Triple): Matrix4 {
  const y = new Vector3(...up).normalize();
  const x = new Vector3(...along).addScaledVector(y, -y.dot(new Vector3(...along))).normalize();
  const z = new Vector3().crossVectors(x, y);
  return new Matrix4().makeBasis(x, y, z).setPosition(...at);
}

/** One place along a sweep, and which way its section stands up. */
export interface Knot {
  readonly at: Triple;
  readonly up: Triple;
}

/** How many sides make something of this radius look round from as near as anybody gets to it. */
const enough = (radius: number) =>
  Math.round(4 + 19 * Math.sqrt(Math.max(0, radius)) + 14 * radius);

/** Half round, square or chamfered sections for whatever runs along the ship. */
export const box = (wide: number, high: number, edge = 0.25 * Math.min(wide, high)): Pair[] => {
  const [w, h] = [wide / 2, high / 2];
  return [
    [w, -h + edge],
    [w, h - edge],
    [w - edge, h],
    [edge - w, h],
    [-w, h - edge],
    [-w, edge - h],
    [edge - w, -h],
    [w - edge, -h],
  ];
};
export const round = (radius: number, sides = 8): Pair[] =>
  Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides) * Math.PI * 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  });

/** Letters and figures as strokes on a grid four wide and six high. The pen is lifted at -9. */
const glyphs: Readonly<Record<string, readonly number[]>> = {
  H: [0, 0, 0, 6, -9, 4, 0, 4, 6, -9, 0, 3, 4, 3],
  O: [0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0, 0, 1],
  R: [0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3, -9, 2, 3, 4, 0],
  I: [2, 0, 2, 6],
  Z: [0, 6, 4, 6, 0, 0, 4, 0],
  N: [0, 0, 0, 6, 4, 0, 4, 6],
  A: [0, 0, 2, 6, 4, 0, -9, 0.7, 2, 3.3, 2],
  B: [0, 0, 0, 6, 3, 6, 4, 5, 3, 3, 0, 3, -9, 3, 3, 4, 1.5, 3, 0, 0, 0],
  Y: [0, 6, 2, 3, 4, 6, -9, 2, 3, 2, 0],
  E: [4, 0, 0, 0, 0, 6, 4, 6, -9, 0, 3, 3, 3],
  S: [4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1],
  T: [0, 6, 4, 6, -9, 2, 6, 2, 0],
  L: [0, 6, 0, 0, 4, 0],
  P: [0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3],
  M: [0, 0, 0, 6, 2, 3, 4, 6, 4, 0],
  U: [0, 6, 0, 1, 1, 0, 3, 0, 4, 1, 4, 6],
  D: [0, 0, 0, 6, 2.5, 6, 4, 4.5, 4, 1.5, 2.5, 0, 0, 0],
  V: [0, 6, 2, 0, 4, 6],
  G: [4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 3, 2.5, 3],
  K: [0, 0, 0, 6, -9, 4, 6, 0, 2.6, -9, 1.4, 3.7, 4, 0],
  W: [0, 6, 1, 0, 2, 4, 3, 0, 4, 6],
  F: [0, 0, 0, 6, 4, 6, -9, 0, 3, 3, 3],
  C: [4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1],
  '0': [0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0, 0, 1],
  '1': [1, 5, 2, 6, 2, 0],
  '2': [0, 5, 1, 6, 3, 6, 4, 5, 4, 4, 0, 0, 4, 0],
  '3': [0, 6, 4, 6, 2, 3.6, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1],
  '4': [3, 0, 3, 6, 0, 2, 4, 2],
  '-': [1, 3, 3, 3],
};

/**
 * What the forge can do, with what a shipyard needs on top of it: plates that follow a hull, bars
 * and pipes from one place to another, and whole assemblies that are put together on the bench and
 * then stood wherever they belong.
 */
export class Slipway extends Forge {
  private readonly laid: Float32Array[] = [];
  private readonly painted: Float32Array[] = [];
  private frame = new Matrix4();

  constructor() {
    super(0);
  }

  /** Everything that `work` puts down is measured from this frame. */
  on(frame: Matrix4, work: () => void): this {
    const before = this.frame;
    this.frame = before.clone().multiply(frame);
    work();
    this.frame = before;
    return this;
  }
  within(placing: Placing, work: () => void): this {
    return this.on(poseOf(placing), work);
  }
  /** Once on each side of her. What is on port is the mirror image. */
  sides(work: (side: 1 | -1) => void): this {
    for (const side of [1, -1] as const)
      this.within({ scale: [1, 1, side] }, () => {
        work(side);
      });
    return this;
  }

  /** Triangles, three corners each, in `frame`. A mirrored frame does not turn them inside out. */
  private lay(corners: Float32Array, colours: Float32Array, frame: Matrix4): void {
    const e = frame.elements;
    const flipped = frame.determinant() < 0;
    for (let i = 0; i < corners.length; i += 3) {
      const [x = 0, y = 0, z = 0] = [corners[i], corners[i + 1], corners[i + 2]];
      corners[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
      corners[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      corners[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    if (flipped)
      for (const list of [corners, colours])
        for (let i = 0; i < list.length; i += 9)
          for (let c = 0; c < 3; c++) {
            const kept = list[i + 3 + c] ?? 0;
            list[i + 3 + c] = list[i + 6 + c] ?? 0;
            list[i + 6 + c] = kept;
          }
    this.laid.push(corners);
    this.painted.push(colours);
  }

  override part(shape: BufferGeometry, tint: number, placing: Placing = {}): this {
    const { tip = tint, grain = 0 } = placing;
    const position = shape.getAttribute('position').array;
    const index = shape.index?.array;
    const count = index?.length ?? position.length / 3;
    const corners = new Float32Array(count * 3);
    const colours = new Float32Array(count * 3);
    let [low, high] = [Infinity, -Infinity];
    for (let i = 0; i < count; i++) {
      const from = (index?.[i] ?? i) * 3;
      for (let c = 0; c < 3; c++) corners[i * 3 + c] = position[from + c] ?? 0;
      const y = position[from + 1] ?? 0;
      if (y < low) low = y;
      if (y > high) high = y;
    }
    const [base, crown] = [light(tint), light(tip)];
    const span = Math.max(1e-6, high - low);
    let vary = 1;
    for (let i = 0; i < count; i++) {
      if (i % 3 === 0 && grain) vary = 1 - grain + 2 * grain * this.random();
      const rise = tip === tint ? 0 : ((corners[i * 3 + 1] ?? 0) - low) / span;
      for (let c = 0; c < 3; c++)
        colours[i * 3 + c] = mixed(base[c] ?? 0, crown[c] ?? 0, rise) * vary;
    }
    this.lay(corners, colours, this.frame.clone().multiply(poseOf(placing)));
    shape.dispose();
    return this;
  }

  override quad(a: Triple, b: Triple, c: Triple, d: Triple, tones: readonly number[]): this {
    const [ta = 0, tb = ta, tc = ta, td = ta] = tones;
    this.lay(
      new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]),
      new Float32Array([ta, tb, tc, ta, tc, td].flatMap(light)),
      this.frame,
    );
    return this;
  }

  /** A curved sheet over a grid. It faces the way that u crossed with v points. */
  sheet(
    tint: number | ((u: number, v: number) => number),
    across: number,
    up: number,
    at: (u: number, v: number) => Triple,
  ): this {
    const grid: Triple[] = [];
    for (let j = 0; j <= up; j++)
      for (let i = 0; i <= across; i++) grid.push(at(i / across, j / up));
    const corners = new Float32Array(across * up * 18);
    const colours = new Float32Array(across * up * 18);
    const same = (a?: Triple, b?: Triple) =>
      a?.[0] === b?.[0] && a?.[1] === b?.[1] && a?.[2] === b?.[2];
    let n = 0;
    for (let j = 0; j < up; j++)
      for (let i = 0; i < across; i++) {
        const first = j * (across + 1) + i;
        const tone = light(
          typeof tint === 'number' ? tint : tint((i + 0.5) / across, (j + 0.5) / up),
        );
        const [a, b, c, d] = [
          grid[first],
          grid[first + 1],
          grid[first + across + 2],
          grid[first + across + 1],
        ];
        for (const face of [
          [a, b, c],
          [a, c, d],
        ]) {
          // At the tip of a cone two corners fall together, and nothing is left to draw.
          if (same(face[0], face[1]) || same(face[1], face[2]) || same(face[0], face[2])) continue;
          for (const point of face)
            for (let k = 0; k < 3; k++, n++) {
              corners[n] = point?.[k] ?? 0;
              colours[n] = tone[k] ?? 0;
            }
        }
      }
    this.lay(corners.subarray(0, n), colours.subarray(0, n), this.frame);
    return this;
  }

  /** One section drawn along a line. `closed` joins its end to its beginning. */
  sweep(
    tint: number | ((along: number) => number),
    path: readonly Knot[],
    section: readonly Pair[],
    closed = false,
  ): this {
    const count = path.length;
    const at = (i: number) =>
      path[closed ? (i + count) % count : Math.max(0, Math.min(count - 1, i))];
    const rings = path.map(({ at: here, up }, i): Triple[] => {
      const [before, after] = [at(i - 1)?.at ?? here, at(i + 1)?.at ?? here];
      const [tx, ty, tz] = [after[0] - before[0], after[1] - before[1], after[2] - before[2]];
      // Out to the side, square to the way the line runs. Then what is up is made square to both.
      let [sx, sy, sz] = [
        ty * up[2] - tz * up[1],
        tz * up[0] - tx * up[2],
        tx * up[1] - ty * up[0],
      ];
      const side = Math.hypot(sx, sy, sz) || 1;
      [sx, sy, sz] = [sx / side, sy / side, sz / side];
      const long = Math.hypot(tx, ty, tz) || 1;
      const [ux, uy, uz] = [
        (sy * tz - sz * ty) / long,
        (sz * tx - sx * tz) / long,
        (sx * ty - sy * tx) / long,
      ];
      return section.map(([a, b]) => [
        here[0] + sx * a + ux * b,
        here[1] + sy * a + uy * b,
        here[2] + sz * a + uz * b,
      ]);
    });
    const last = closed ? count : count - 1;
    const sides = section.length;
    this.sheet(
      typeof tint === 'number' ? tint : (_u, v) => tint(v),
      sides,
      last,
      (u, v) =>
        rings[Math.round(v * last) % count]?.[(sides - Math.round(u * sides)) % sides] ?? [0, 0, 0],
    );
    if (!closed)
      for (const [ring, flip] of [
        [rings[0], false],
        [rings.at(-1), true],
      ] as const) {
        const tone = typeof tint === 'number' ? tint : tint(flip ? 1 : 0);
        const [first] = ring ?? [];
        if (!ring || !first) continue;
        for (let i = 1; i + 1 < sides; i++) {
          const [b, c] = [ring[i], ring[i + 1]];
          if (!b || !c) continue;
          const paint = light(tone);
          this.lay(
            new Float32Array([...first, ...(flip ? c : b), ...(flip ? b : c)]),
            new Float32Array([...paint, ...paint, ...paint]),
            this.frame,
          );
        }
      }
    return this;
  }

  /** A round bar from one place to another. */
  rod(tint: number, a: Triple, b: Triple, radius: number, most = 8, end = radius): this {
    const sides = Math.min(most, enough(radius));
    const up: Triple =
      Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]) + Math.abs(b[2] - a[2]) ? [1, 0, 0] : [0, 1, 0];
    if (end === radius)
      return this.sweep(
        tint,
        [
          { at: a, up },
          { at: b, up },
        ],
        round(radius, sides),
      );
    const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const long = Math.hypot(dx, dy, dz);
    const lie = frameAt(a, [dx, dy, dz], up[0] ? [1, 0, 0] : [0, 1, 0]);
    return this.on(lie, () => {
      this.tube(tint, end, radius, long, sides, { at: [0, long / 2, 0] });
    });
  }
  /** A square one, with its edges taken off. */
  beam(
    tint: number,
    a: Triple,
    b: Triple,
    wide: number,
    high = wide,
    up: Triple = [0, 1, 0],
  ): this {
    return this.sweep(
      tint,
      [
        { at: a, up },
        { at: b, up },
      ],
      box(wide, high),
    );
  }
  /** A pipe through these places, three numbers for each, with an easy bend at every one. */
  pipe(tint: number, places: readonly number[], radius: number, most = 8, bend = radius * 3): this {
    const sides = Math.min(most, enough(radius));
    const through = Array.from({ length: places.length / 3 }, (_, i): Triple => {
      const [x = 0, y = 0, z = 0] = places.slice(i * 3, i * 3 + 3);
      return [x, y, z];
    });
    const line: Triple[] = [];
    for (const [i, here] of through.entries()) {
      const [before, after] = [through[i - 1], through[i + 1]];
      if (!before || !after) {
        line.push(here);
        continue;
      }
      const short = (to: Triple) => {
        const long = Math.hypot(to[0] - here[0], to[1] - here[1], to[2] - here[2]);
        return between(here, to, Math.min(0.48, bend / Math.max(1e-6, long)));
      };
      const [a, b] = [short(before), short(after)];
      for (const t of [0, 0.25, 0.5, 0.75, 1])
        line.push(between(between(a, here, t), between(here, b, t), t));
    }
    // What is up is carried along from one piece to the next, so that the pipe never twists.
    const up = new Vector3();
    const along = new Vector3();
    const knots = line.map((here, i): Knot => {
      const [a, b] = [
        line[Math.max(0, i - 1)] ?? here,
        line[Math.min(line.length - 1, i + 1)] ?? here,
      ];
      along.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (!i) up.set(Math.abs(along.y) > 0.8 ? 1 : 0, Math.abs(along.y) > 0.8 ? 0 : 1, 0);
      up.addScaledVector(along, -up.dot(along)).normalize();
      return { at: here, up: [up.x, up.y, up.z] };
    });
    return this.sweep(tint, knots, round(radius, sides));
  }

  /** A box with every edge taken off, so that all of them catch the light. */
  block(tint: number, [x, y, z]: Triple, placing?: Placing, edge = 0.02): this {
    const e = Math.min(edge, Math.min(x, y, z) * 0.45);
    // Nobody would see the edge of anything as fine as that.
    if (e < 0.0085 || Math.max(x, y, z) < 0.1) return this.box(tint, [x, y, z], placing);
    const [a, b, c] = [x / 2, y / 2, z / 2];
    const points: number[] = [];
    const face = (p: Triple, q: Triple, r: Triple, s: Triple) =>
      points.push(...p, ...q, ...r, ...p, ...r, ...s);
    for (const i of [1, -1]) {
      const turn = (p: Triple, q: Triple, r: Triple, s: Triple) => {
        if (i > 0) face(p, q, r, s);
        else face(s, r, q, p);
      };
      turn(
        [i * a, e - b, e - c],
        [i * a, b - e, e - c],
        [i * a, b - e, c - e],
        [i * a, e - b, c - e],
      );
      turn(
        [e - a, i * b, e - c],
        [e - a, i * b, c - e],
        [a - e, i * b, c - e],
        [a - e, i * b, e - c],
      );
      turn(
        [e - a, e - b, i * c],
        [a - e, e - b, i * c],
        [a - e, b - e, i * c],
        [e - a, b - e, i * c],
      );
      for (const j of [1, -1]) {
        const edgeTurn = (p: Triple, q: Triple, r: Triple, s: Triple) => {
          if (i * j > 0) face(p, q, r, s);
          else face(s, r, q, p);
        };
        edgeTurn(
          [i * a, j * (b - e), c - e],
          [i * a, j * (b - e), e - c],
          [i * (a - e), j * b, e - c],
          [i * (a - e), j * b, c - e],
        );
        edgeTurn(
          [a - e, i * b, j * (c - e)],
          [e - a, i * b, j * (c - e)],
          [e - a, i * (b - e), j * c],
          [a - e, i * (b - e), j * c],
        );
        edgeTurn(
          [i * (a - e), b - e, j * c],
          [i * (a - e), e - b, j * c],
          [i * a, e - b, j * (c - e)],
          [i * a, b - e, j * (c - e)],
        );
        for (const k of [1, -1]) {
          const [p, q, r]: Triple[] = [
            [i * a, j * (b - e), k * (c - e)],
            [i * (a - e), j * b, k * (c - e)],
            [i * (a - e), j * (b - e), k * c],
          ];
          if (p && q && r)
            points.push(...p, ...(i * j * k > 0 ? q : r), ...(i * j * k > 0 ? r : q));
        }
      }
    }
    const shape = new BufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute(points, 3));
    return this.part(shape, tint, placing);
  }

  /** Turned on a lathe about Y: a radius and a height, over and over, from the bottom up. */
  turned(
    tint: number | readonly number[],
    outline: readonly number[],
    most = 16,
    placing: Placing = {},
  ): this {
    return this.within(placing, () => {
      const sides = Math.min(most, enough(Math.max(...outline.filter((_value, i) => i % 2 === 0))));
      const steps = outline.length / 2 - 1;
      this.sheet(
        typeof tint === 'number' ? tint : (_u, v) => tint[Math.floor(v * steps)] ?? tint[0] ?? 0,
        sides,
        steps,
        (u, v) => {
          const row = Math.round(v * steps) * 2;
          const radius = outline[row] ?? 0;
          const angle = -(Math.round(u * sides) % sides) * ((Math.PI * 2) / sides);
          return [Math.cos(angle) * radius, outline[row + 1] ?? 0, Math.sin(angle) * radius];
        },
      );
    });
  }
  /** A bolt head standing on its origin. */
  stud(tint: number, radius: number, placing?: Placing): this {
    return this.turned(tint, [radius, 0, radius * 0.8, radius * 0.8, 0, radius * 0.8], 6, placing);
  }
  /** Painted words, in the plane of X and Y, that read from +Z. */
  letters(words: string, tint: number, tall: number, placing: Placing = {}, bold = 0.14): this {
    const unit = tall / 6;
    const pitch = unit * 5.4;
    return this.within(placing, () => {
      for (let i = 0; i < words.length; i++) {
        const stroke = glyphs[words.charAt(i)] ?? [];
        const left = (i - words.length / 2) * pitch + unit * 0.7;
        for (let k = 0; k + 3 < stroke.length; k += 2) {
          if (stroke[k] === -9) k++;
          const [x0 = 0, y0 = 0, x1 = -9, y1 = 0] = stroke.slice(k, k + 4);
          if (x1 === -9) continue;
          const long = Math.hypot(x1 - x0, y1 - y0);
          const half = (tall * bold) / 2;
          const [dx, dy] = [((x1 - x0) / long) * half, ((y1 - y0) / long) * half];
          const [ax, ay] = [left + x0 * unit - dx * 0.8, (y0 - 3) * unit - dy * 0.8];
          const [bx, by] = [left + x1 * unit + dx * 0.8, (y1 - 3) * unit + dy * 0.8];
          const corners: Triple[] = [
            [ax + dy, ay - dx, 0],
            [bx + dy, by - dx, 0],
          ];
          this.quad(
            ...(corners as [Triple, Triple]),
            [bx - dy, by + dx, 0],
            [ax - dy, ay + dx, 0],
            [tint],
          );
        }
      }
    });
  }

  get empty(): boolean {
    return this.laid.length === 0;
  }
  /** Smooth across gentle bends and crisp at real edges. */
  finish(crease = 0.62): BufferGeometry {
    const count = this.laid.reduce((sum, list) => sum + list.length, 0);
    const [corners, colours] = [new Float32Array(count), new Float32Array(count)];
    let n = 0;
    for (const [i, list] of this.laid.entries()) {
      // Small fittings are finished to a fraction of a millimetre, so they are scaled up for it.
      for (let k = 0; k < list.length; k++) corners[n + k] = (list[k] ?? 0) * FINE;
      colours.set(this.painted[i] ?? [], n);
      n += list.length;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(corners, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
    toCreasedNormals(geometry, crease);
    const position = geometry.getAttribute('position').array;
    for (let k = 0; k < count; k++) position[k] = (position[k] ?? 0) / FINE;
    return geometry;
  }
}
const FINE = 16;

/**
 * Where there is something, in cells of a hand's width. It tells how much light finds its way into
 * a corner, under a bench or behind a pipe, and that is what makes things stand where they stand.
 */
export class Shade {
  private readonly size: Triple;
  private readonly cells: Uint8Array;
  constructor(
    private readonly low: Triple,
    high: Triple,
    private readonly cell: number,
  ) {
    const span = (i: 0 | 1 | 2) => Math.ceil((high[i] - low[i]) / cell) + 1;
    this.size = [span(0), span(1), span(2)];
    this.cells = new Uint8Array(this.size[0] * this.size[1] * this.size[2]);
  }
  private index(x: number, y: number, z: number): number {
    const { low, cell, size } = this;
    const i = Math.floor((x - low[0]) / cell);
    const j = Math.floor((y - low[1]) / cell);
    const k = Math.floor((z - low[2]) / cell);
    if (i < 0 || j < 0 || k < 0 || i >= size[0] || j >= size[1] || k >= size[2]) return -1;
    return (k * size[1] + j) * size[0] + i;
  }
  fill(geometry: BufferGeometry): this {
    const p = geometry.getAttribute('position').array;
    const pitch = this.cell * 0.8;
    for (let i = 0; i < p.length; i += 9) {
      const [ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0, cx = 0, cy = 0, cz = 0] = p.subarray(
        i,
        i + 9,
      );
      const [ux, uy, uz, vx, vy, vz] = [bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az];
      const m = Math.ceil(Math.sqrt(ux * ux + uy * uy + uz * uz) / pitch);
      const n = Math.ceil(Math.sqrt(vx * vx + vy * vy + vz * vz) / pitch);
      for (let a = 0; a <= m; a++)
        for (let b = 0; b <= n; b++) {
          const s = m ? a / m : 0;
          const t = n ? b / n : 0;
          if (s + t > 1.001) break;
          const at = this.index(ax + ux * s + vx * t, ay + uy * s + vy * t, az + uz * s + vz * t);
          if (at >= 0) this.cells[at] = 1;
        }
    }
    return this;
  }
  /** 1 when nothing stands in the way for this many metres, and less when something does. */
  clear(x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number): number {
    const { cell, cells, low } = this;
    const [wide, tall, deep] = this.size;
    const [ox, oy, oz] = [(x - low[0]) / cell, (y - low[1]) / cell, (z - low[2]) / cell];
    const until = far / cell;
    let through = 1;
    for (let t = 1.7; t < until; t += 1.3) {
      const i = Math.floor(ox + dx * t);
      const j = Math.floor(oy + dy * t);
      const k = Math.floor(oz + dz * t);
      if (i < 0 || j < 0 || k < 0 || i >= wide || j >= tall || k >= deep) continue;
      if (!cells[(k * tall + j) * wide + i]) continue;
      through *= 0.36;
      if (through < 0.09) return 0;
    }
    return through;
  }
  /** 1 out in the open, towards 0 in a crack. */
  open(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
    // In cells, from a little way off the surface.
    const { cell, cells, low } = this;
    const [wide, tall, deep] = this.size;
    const ox = (x - low[0]) / cell + nx * 1.3;
    const oy = (y - low[1]) / cell + ny * 1.3;
    const oz = (z - low[2]) / cell + nz * 1.3;
    let hit = 0;
    let all = 0;
    for (let look = 0; look < looks.length; look += 3) {
      const dx = looks[look] ?? 0;
      const dy = looks[look + 1] ?? 0;
      const dz = looks[look + 2] ?? 0;
      const facing = dx * nx + dy * ny + dz * nz;
      if (facing < 0.3) continue;
      all += facing;
      for (let stride = 0; stride < strides.length; stride += 2) {
        const step = strides[stride] ?? 0;
        const i = Math.floor(ox + dx * step);
        const j = Math.floor(oy + dy * step);
        const k = Math.floor(oz + dz * step);
        if (i < 0 || j < 0 || k < 0 || i >= wide || j >= tall || k >= deep) continue;
        if (!cells[(k * tall + j) * wide + i]) continue;
        hit += facing * (strides[stride + 1] ?? 0);
        break;
      }
    }
    return all ? 1 - hit / all : 1;
  }
}
/** The corners of a die with twenty faces, and how dark something is by how many cells away. */
const looks = new Float64Array(
  [-1, 1].flatMap((a) =>
    [-1, 1].flatMap((b) => [
      ...[0, a * 0.5257, b * 0.8507],
      ...[a * 0.5257, b * 0.8507, 0],
      ...[b * 0.8507, 0, a * 0.5257],
      ...[a * 0.577, b * 0.577, 0.577],
      ...[a * 0.577, b * 0.577, -0.577],
    ]),
  ),
);
const strides = new Float64Array([1, 1, 2.1, 0.8, 3.6, 0.55, 5.6, 0.32]);

/**
 * For every corner the first one that is in the same place and looks the same way. Most of them are
 * shared by a handful of triangles, and there is no need to work out their light more than once.
 */
export function repeats(geometry: BufferGeometry): Int32Array {
  const p = geometry.getAttribute('position').array as Float32Array;
  const n = geometry.getAttribute('normal').array as Float32Array;
  const count = p.length / 3;
  const size = 2 ** Math.ceil(Math.log2(count * 1.7 + 8));
  const slots = new Int32Array(size).fill(-1);
  const first = new Int32Array(count);
  const [a, b] = [
    new Int32Array(p.buffer, p.byteOffset, p.length),
    new Int32Array(n.buffer, n.byteOffset, n.length),
  ];
  for (let v = 0; v < count; v++) {
    const i = v * 3;
    let hash = Math.imul(a[i] ?? 0, 73856093) ^ Math.imul(a[i + 1] ?? 0, 19349663);
    hash ^= Math.imul(a[i + 2] ?? 0, 83492791) ^ Math.imul(b[i] ?? 0, 39916801);
    hash ^= Math.imul(b[i + 1] ?? 0, 27644437) ^ Math.imul(b[i + 2] ?? 0, 6700417);
    let at = (hash ^ (hash >>> 15)) & (size - 1);
    for (;;) {
      const other = slots[at] ?? -1;
      if (other < 0) {
        slots[at] = first[v] = v;
        break;
      }
      const j = other * 3;
      if (
        p[i] === p[j] &&
        p[i + 1] === p[j + 1] &&
        p[i + 2] === p[j + 2] &&
        n[i] === n[j] &&
        n[i + 1] === n[j + 1] &&
        n[i + 2] === n[j + 2]
      ) {
        first[v] = other;
        break;
      }
      at = (at + 1) & (size - 1);
    }
  }
  return first;
}

/** Shade in the corners, and what the sea does to paint: rust-brown under the waterline and salt. */
export function weathered(geometry: BufferGeometry, shade: Shade, sea = true): BufferGeometry {
  const p = geometry.getAttribute('position').array;
  const n = geometry.getAttribute('normal').array;
  const c = geometry.getAttribute('color').array;
  const first = repeats(geometry);
  const light = new Float32Array(first.length);
  for (let v = 0; v < first.length; v++) {
    const i = v * 3;
    const [x = 0, y = 0, z = 0] = [p[i], p[i + 1], p[i + 2]];
    const before = first[v] ?? v;
    const open = (light[v] =
      before < v
        ? (light[before] ?? 1)
        : shade.open(x, y, z, n[i] ?? 0, n[i + 1] ?? 0, n[i + 2] ?? 0));
    const dark = 0.4 + 0.6 * open;
    const blotch =
      0.5 +
      0.25 * Math.sin(x * 2.1 + 3 * Math.sin(y * 1.3 + z)) +
      0.25 * Math.sin(z * 2.7 + y * 3.1 + x * 0.7);
    const soiled = sea ? Math.max(0, Math.min(1, (0.35 - y) / 1.1)) * 0.16 * blotch : 0;
    c[i] = (c[i] ?? 0) * dark * (1 - soiled);
    c[i + 1] = (c[i + 1] ?? 0) * dark * (1 - soiled * 0.55);
    c[i + 2] = (c[i + 2] ?? 0) * dark * (1 - soiled * 0.9);
  }
  return geometry;
}

// -------------------------------------------------------------------------------------- Skin

const last = sections.at(-1) ?? { x: 0, half: 1, low: 0, high: 1 };
/** Her sections, with a round stern to close them. */
const lines: readonly Station[] = [
  ...sections,
  { x: last.x - 0.34, half: 1.32, low: -1.32, high: 1.06, square: 2.5 },
  { x: last.x - 0.5, half: 0.7, low: -0.76, high: 0.52, square: 2.4 },
];
export const STERN = last.x - 0.5;

type Shape = 'half' | 'low' | 'high' | 'square';
const value = (station: Station, name: Shape) => station[name] ?? 3;
/** How fast each measure changes at each section, eased so that no curve swings past its points. */
const slopes = (['half', 'low', 'high', 'square'] as const).map((name) =>
  lines.map((station, i) => {
    const [before, after] = [lines[i - 1], lines[i + 1]];
    if (!before || !after) return 0;
    const a = (value(station, name) - value(before, name)) / (station.x - before.x);
    const b = (value(after, name) - value(station, name)) / (after.x - station.x);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }),
);
function stationAt(x: number): [half: number, middle: number, tall: number, square: number] {
  let i = 0;
  while (i < lines.length - 2 && x < (lines[i + 1]?.x ?? 0)) i++;
  const [a, b] = [lines[i], lines[i + 1]];
  if (!a || !b) return [0, 0, 0, 2];
  const wide = b.x - a.x;
  const t = Math.max(0, Math.min(1, (x - a.x) / wide));
  const [t2, t3] = [t * t, t * t * t];
  const measure = (name: Shape, n: number) =>
    (2 * t3 - 3 * t2 + 1) * value(a, name) +
    (t3 - 2 * t2 + t) * wide * (slopes[n]?.[i] ?? 0) +
    (3 * t2 - 2 * t3) * value(b, name) +
    (t3 - t2) * wide * (slopes[n]?.[i + 1] ?? 0);
  const [low, high] = [measure('low', 1), measure('high', 2)];
  return [measure('half', 0), (low + high) / 2, (high - low) / 2, measure('square', 3)];
}

/** On her skin at `x`, this way round: 0 is straight out to starboard and a quarter turn is up. */
export function skin(x: number, turn: number, out = 0): Triple {
  const [half, middle, tall, square] = stationAt(x);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const r = (Math.abs(c) ** square + Math.abs(s) ** square) ** (-1 / square);
  const at: Triple = [x, middle + tall * r * s, half * r * c];
  if (!out) return at;
  const [nx, ny, nz] = outward(x, turn);
  return [at[0] + nx * out, at[1] + ny * out, at[2] + nz * out];
}
/** Which way is out, there. */
export function outward(x: number, turn: number): Triple {
  const [a, b] = [skin(x + 0.04, turn), skin(x - 0.04, turn)];
  const [c, d] = [skin(x, turn + 0.03), skin(x, turn - 0.03)];
  const [ax, ay, az] = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const [bx, by, bz] = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
  const [x_, y_, z_] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
  const long = Math.hypot(x_, y_, z_) || 1;
  return [x_ / long, y_ / long, z_ / long];
}
/** Which way round to a height, on the starboard side. */
export function roundAt(x: number, y: number): number {
  const [, middle, tall, square] = stationAt(x);
  const s = Math.max(-1, Math.min(1, (y - middle) / tall));
  return Math.atan2(s, (1 - Math.abs(s) ** square) ** (1 / square));
}
/** Which way round to a distance from her middle line, above or below. */
export function roundTo(x: number, z: number, up: 1 | -1): number {
  const [half, , , square] = stationAt(x);
  const c = Math.max(-1, Math.min(1, z / half));
  return Math.atan2(up * (1 - Math.abs(c) ** square) ** (1 / square), c);
}
/** Half her width at a height, or 0 above and below her. */
export function halfAt(x: number, y: number): number {
  const [half, middle, tall, square] = stationAt(x);
  const s = Math.abs((y - middle) / tall);
  return s >= 1 ? 0 : half * (1 - s ** square) ** (1 / square);
}
/** Something fastened to her side: +Y stands out from the skin and +X lies forward along it. */
export const mount = (x: number, turn: number, out = 0): Matrix4 => {
  const [a, b] = [skin(x + 0.05, turn), skin(x - 0.05, turn)];
  return frameAt(skin(x, turn, out), outward(x, turn), [a[0] - b[0], a[1] - b[1], a[2] - b[2]]);
};

// ------------------------------------------------------------------------------------ Windows

const degrees = Math.PI / 180;
/** The great window at the bow: how far forward its frame is, by which way round she it is. */
const eye = [
  [-90, 17.12],
  [-44, 17.08],
  [-30, 16.62],
  [-15, 15.9],
  [0, 15.02],
  [20, 14.02],
  [45, 13.05],
  [68, 12.52],
  [90, 12.4],
] as const;
export const EYE_LOW = -40 * degrees;
export function eyeAt(turn: number): number {
  const angle = Math.asin(Math.sin(turn)) / degrees;
  let i = 0;
  while (i < eye.length - 2 && angle > (eye[i + 1]?.[0] ?? 90)) i++;
  const [p, a, b, q] = [
    eye[Math.max(0, i - 1)],
    eye[i],
    eye[i + 1],
    eye[Math.min(eye.length - 1, i + 2)],
  ];
  if (!p || !a || !b || !q) return 13;
  const t = (angle - a[0]) / (b[0] - a[0]);
  const [m, n] = [
    ((b[1] - p[1]) / Math.max(1, b[0] - p[0])) * (b[0] - a[0]),
    ((q[1] - a[1]) / Math.max(1, q[0] - a[0])) * (b[0] - a[0]),
  ];
  const [t2, t3] = [t * t, t * t * t];
  return (
    (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * m + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * n
  );
}
/** The foremost point of the glass, where all of its frames run together. */
export const NOSE = 17.1;
/** Frames of the great window, by which way round. None of them stands in front of whoever steers. */
export const RIBS = [-14, 12, 39, 69]
  .flatMap((angle) => [angle * degrees, (180 - angle) * degrees])
  .sort((a, b) => a - b);
/** A point of the great window, from 0 at its frame to 1 at the nose. */
export const gaze = (t: number, turn: number, out = 0): Triple => {
  const from = eyeAt(turn);
  return skin(from + (NOSE - from) * t, turn, out);
};

export interface Port {
  readonly side: 1 | -1;
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly tall: number;
  /** 2 is round. */
  readonly square: number;
  /** The plate it is cut in. */
  readonly plate: Pair;
}
const port = (side: 1 | -1, x: number, y: number, r = 0.31): Port => ({
  side,
  x,
  y,
  wide: r,
  tall: r,
  square: 2,
  plate: [x - 0.62, x + 0.62],
});
const long = (
  side: 1 | -1,
  x: number,
  y: number,
  wide: number,
  tall: number,
  plate: Pair,
): Port => ({
  side,
  x,
  y,
  wide,
  tall,
  square: 7,
  plate,
});
/** Every window in her sides. The rooms behind are cut to the same list. */
export const ports: readonly Port[] = [
  ...([1, -1] as const).flatMap((side) => [
    long(side, 6.35, 0.72, 2.32, 0.55, [3.75, 8.95]),
    port(side, -11.55, 0.72),
    port(side, -13.35, 0.72),
    long(side, -17.15, 1.0, 1.3, 0.2, [-18.7, -15.6]),
  ]),
  port(-1, -1.15, 0.62),
  port(-1, 1.6, 0.72),
  port(1, -1.3, 0.72),
  port(1, 0.4, 0.72),
  port(1, 2.1, 0.72),
];

/** Round the edge of a window: a place along her and a height for each. */
export function rimOf(
  { x, y, wide, tall, square, plate }: Port,
  low: number,
  high: number,
  steps = 10,
) {
  const [aft, fore] = plate;
  const edge: Pair[] = [];
  const across = square > 2 ? steps * 2 : steps;
  for (const u of evenly(0, 1, across).slice(0, -1)) edge.push([mixed(fore, aft, u), high]);
  for (const v of evenly(0, 1, steps).slice(0, -1)) edge.push([aft, mixed(high, low, v)]);
  for (const u of evenly(0, 1, across).slice(0, -1)) edge.push([mixed(aft, fore, u), low]);
  for (const v of evenly(0, 1, steps).slice(0, -1)) edge.push([fore, mixed(low, high, v)]);
  const middle = (low + high) / 2;
  return edge.map(([ex, turn]) => {
    const [dx, dy] = [(ex - x) / ((fore - aft) / 2), (turn - middle) / ((high - low) / 2)];
    const r = (Math.abs(dx) ** square + Math.abs(dy) ** square) ** (-1 / square);
    return { edge: [ex, turn] as Pair, rim: [x + dx * r * wide, y + dy * r * tall] as Pair };
  });
}

// ------------------------------------------------------------------------------------ Plating

/** Which way round to a height or a width on her middle section. These run the whole length of her. */
export const girth = (y: number) => roundAt(0, y);
export const under = (z: number) => roundTo(0, z, -1);
const over = (z: number) => roundTo(0, z, 1);

type Edge = number | ((other: number) => number);
const edgeAt = (edge: Edge, other: number) => (typeof edge === 'number' ? edge : edge(other));

interface Plate {
  readonly up?: number;
  /** Metres that it stands proud of the rest. */
  readonly out?: number;
}
const GAP = 0.013;
/**
 * Where plates have their corners, so that two strakes always share them and no light gets in
 * between. They lie closer together where she narrows.
 */
const corners: readonly number[] = [
  ...[17.12, 17.0, 16.86, 16.68, 16.45, 16.15, 15.8, 15.45, 15.1, 14.7, 14.3, 13.9, 13.5, 13.1],
  ...evenly(12.7, -14.5, 40),
  ...evenly(-14.9, -19.7, 12),
  ...[-19.95, -20.2, -20.4, -20.55, -20.65],
];

/** One plate of her side, with a groove round it that its neighbours share. */
export function plate(
  f: Slipway,
  tint: number,
  aft: number,
  fore: Edge,
  low: Edge,
  high: Edge,
  { up = 2, out = 0 }: Plate = {},
): void {
  const front = typeof fore === 'number' ? fore : NOSE + 0.02;
  const along = [
    aft,
    ...corners.filter((x) => x > aft + 0.04 && x < front - 0.04).reverse(),
    front,
  ];
  const across = along.length - 1;
  /** `u` counts corners and `v` goes from 0 to 1. Both edges can be drawn in by the groove. */
  const at = (u: number, v: number, depth: number, sunk = 0): Triple => {
    const way = mixed(edgeAt(low, aft), edgeAt(high, aft), v);
    const end = edgeAt(fore, way);
    const x = Math.max(aft + sunk, Math.min(end - sunk, along[Math.round(u)] ?? 0));
    return skin(x, mixed(edgeAt(low, x), edgeAt(high, x), v), depth);
  };
  const [p, q] = [at(across / 2, 0, 0), at(across / 2, 1, 0)];
  const dv = Math.min(0.2, GAP / Math.max(0.05, Math.hypot(p[1] - q[1], p[2] - q[2])));
  const inner = (v: number) => dv + (1 - 2 * dv) * v;
  f.sheet(tint, across, up, (u, v) => at(u * across, inner(v), out, GAP));
  const rim = (u: number, v: number) => at(u, v, -GAP);
  const lip = (u: number, v: number) => at(u, inner(v), out, GAP);
  f.sheet(tint, across, 1, (u, v) => (v ? lip(u * across, 0) : rim(u * across, 0)));
  f.sheet(tint, across, 1, (u, v) => (v ? rim(u * across, 1) : lip(u * across, 1)));
  f.sheet(tint, 1, up, (u, v) => (u ? lip(0, v) : rim(0, v)));
  f.sheet(tint, 1, up, (u, v) => (u ? rim(across, v) : lip(across, v)));
}

/** A plate with a window in it, and the frame that the glass is bolted into. */
function pierced(f: Slipway, tint: number, hole: Port, low: number, high: number): void {
  const list = rimOf(hole, low, high);
  const [cx, cy] = [hole.x, (low + high) / 2];
  const count = list.length;
  const [aft, fore] = hole.plate;
  const inset: Pair = [1 - (2 * GAP) / (fore - aft), 1 - (2 * GAP) / ((high - low) * 3.4)];
  const pick = (u: number) => list[Math.round(u * count) % count] ?? { edge: [0, 0], rim: [0, 0] };
  const outer = (u: number, scale: Pair, depth: number) => {
    const [x, turn] = pick(u).edge;
    return skin(
      cx + (x - (aft + fore) / 2) * scale[0] + (aft + fore) / 2 - cx,
      cy + (turn - cy) * scale[1],
      depth,
    );
  };
  f.sheet(tint, count, 1, (u, v) => outer(u, v ? inset : [1, 1], v ? 0 : -GAP));
  f.sheet(tint, count, 2, (u, v) => {
    const { edge, rim } = pick(u);
    const x = mixed((aft + fore) / 2 + (edge[0] - (aft + fore) / 2) * inset[0], rim[0], v);
    const turn = mixed(cy + (edge[1] - cy) * inset[1], roundAt(rim[0], rim[1]), v);
    return skin(x, turn);
  });
  const small = hole.square <= 2;
  const knots = list.map(({ rim: [x, y] }): Knot => {
    const turn = roundAt(x, y);
    return { at: skin(x, turn, 0.012), up: outward(x, turn) };
  });
  // The frame stands out from the plate, with a ring of bolts in it and the glass set deep.
  f.sweep(small ? steel : seal, knots, box(small ? 0.09 : 0.13, 0.085, 0.022), true);
  f.sheet(seal, count, 1, (u, v) => {
    const [x, y] = pick(u).rim;
    return skin(x, roundAt(x, y), v ? -0.2 : 0.02);
  });
  if (small)
    for (let i = 0; i < 8; i++) {
      const angle = ((i + 0.5) / 8) * Math.PI * 2;
      const [x, y] = [
        hole.x + Math.cos(angle) * (hole.wide + 0.005),
        hole.y + Math.sin(angle) * (hole.tall + 0.005),
      ];
      f.on(mount(x, roundAt(x, y), 0.05), () => f.stud(brass, 0.014));
    }
  // A gutter over it, so that what runs down her side does not run down the glass.
  const brow = small ? hole.wide + 0.13 : hole.wide + 0.16;
  const curve = evenly(-1, 1, small ? 12 : 16).map((t): Knot => {
    const x = hole.x + t * brow;
    const drop = small
      ? 0.34 * (1 - Math.sqrt(Math.max(0, 1 - t * t * 0.86))) * 1.4
      : 0.22 * Math.abs(t) ** 14;
    const turn = roundAt(x, hole.y + hole.tall + 0.15 - drop);
    return { at: skin(x, turn, 0.025), up: outward(x, turn) };
  });
  f.sweep(small ? tint : accent, curve, box(0.035, 0.06, 0.012));
}

const STAGGER = 2.35;
/** Where the frames of the bulkheads show through her side. */
export const FRAMES = [9.35, 3.25, -2.45, -7.6, -14.75] as const;

/** Her strakes from the keel up: which way round each begins, its colour, and how it is cut. */
const strakes: readonly { readonly low: number; readonly tint: number; readonly up?: number }[] = [
  { low: under(0.42), tint: slate },
  { low: under(1.7), tint: slate },
  { low: under(2.95), tint: slate, up: 3 },
  { low: girth(-3.3), tint: slate, up: 3 },
  { low: girth(-2.5), tint: slate },
  { low: girth(-1.55), tint: slate },
  { low: girth(-0.66), tint: deep, up: 1 },
  { low: girth(-0.32), tint: accent, up: 1 },
  { low: girth(0.04), tint: ivory, up: 3 },
  { low: girth(1.4), tint: ivory, up: 3 },
  { low: over(3.2), tint: pale },
  { low: over(1.65), tint: pale },
];
/** The deck stands on her back between these, and nothing of the plating shows there. */
const CASING = { fore: 8.7, aft: -14.15, half: 3.24 } as const;
const WELL = { fore: -8.4, aft: -14.2, half: 2.8 } as const;

function plating(f: Slipway): void {
  f.sides((side) => {
    const cut = ports.filter((hole) => hole.side === side);
    for (const [row, { low, tint, up = 2 }] of strakes.entries()) {
      const high = strakes[row + 1]?.low ?? Math.PI / 2;
      const top = row >= 10;
      // Seams, staggered from one strake to the next, and a cut wherever something else begins.
      const windows = row === 8;
      const seams = new Set<number>();
      for (let x = 11.2 + (row % 2) * 1.1; x > -19.6; x -= STAGGER) seams.add(x);
      let list = [...seams];
      const kept: number[] = [];
      const clear = (from: number, to: number) => {
        list = list.filter((x) => x > to + 0.5 || x < from - 0.5);
        kept.push(from, to);
      };
      if (windows) for (const { plate: at } of cut) clear(...at);
      if (row < 3) clear(WELL.aft, WELL.fore);
      if (top) clear(CASING.aft, CASING.fore);
      list = [...new Set([...list, ...kept, STERN])].sort((a, b) => b - a);
      let fore: Edge = eyeAt;
      for (const aft of list) {
        const ahead = typeof fore === 'number' ? fore : 13;
        const at = (aft + ahead) / 2;
        const hole = windows
          ? cut.find(({ x }) => Math.abs(x - at) < 0.05 || (x > aft && x < ahead))
          : undefined;
        const shade = new Color(tint).multiplyScalar(0.93 + 0.1 * f.random()).getHex();
        if (hole && typeof fore === 'number') pierced(f, tint, hole, low, high);
        else if (top && at < CASING.fore && at > CASING.aft) {
          // Only a strip of it shows along the foot of the deck.
          if (row === 10)
            plate(f, shade, aft, fore, low, (x) => roundTo(x, CASING.half - 0.24, 1), {
              up: 1,
            });
        } else if (row < 3 && at < WELL.fore && at > WELL.aft) {
          if (row === 2) plate(f, shade, aft, fore, (x) => roundTo(x, WELL.half, -1), high, { up });
        } else
          plate(f, shade, aft, fore, low, high, {
            up,
            out: row === 11 && at > CASING.fore ? -0.05 : 0,
          });
        fore = aft;
      }
    }
  });
  // What closes her at the stern.
  f.sheet(slate, 24, 2, (u, v) => {
    const [x, y, z] = skin(STERN, (Math.round(u * 24) % 24) * (Math.PI / 12));
    return [x - 0.05 * v, mixed(y, -0.12, v), z * (1 - v)];
  });
}

/** Heavy hoops outside the bulkheads, with a row of bolts down each edge. */
function hoops(f: Slipway): void {
  for (const x of FRAMES) {
    const low = x < WELL.fore && x > WELL.aft ? WELL.half : 0.42;
    const from = roundTo(x, low, -1);
    const to = roundTo(x, CASING.half - 0.1, 1);
    f.sides(() => {
      const path = evenly(from, x > CASING.fore ? Math.PI / 2 : to, 34).map((turn): Knot => ({
        at: skin(x, turn, 0.012),
        up: outward(x, turn),
      }));
      f.sweep(
        (t) => {
          const y = path[Math.round(t * 34)]?.at[1] ?? 0;
          return y < -0.5 ? deep : y < 0.08 ? accent : y > 1.95 ? pale : 0xd9d0b4;
        },
        path,
        box(0.26, 0.07, 0.025),
      );
      for (const y of [-3, -2.55, -2.1, -1.65, -1.2, -0.8, 0.32, 0.62, 0.92, 1.22, 1.5])
        for (const dx of [-0.085, 0.085])
          f.on(mount(x + dx, roundAt(x, y), 0.045), () => f.stud(y > 0 ? steel : 0x5d6d76, 0.022));
    });
  }
}

/** The frame of the great window, its ribs and the casting at the nose that holds them together. */
function greatWindow(f: Slipway): void {
  const [from, to] = [EYE_LOW - 0.06, Math.PI - EYE_LOW + 0.06];
  const rim = evenly(from, to, 72).map((turn): Knot => ({
    at: skin(eyeAt(turn), turn, 0.02),
    up: outward(eyeAt(turn), turn),
  }));
  f.sweep(seal, rim, box(0.34, 0.16, 0.05));
  const lip = evenly(from, to, 72).map((turn): Knot => {
    const x = eyeAt(turn) - 0.25;
    return { at: skin(x, turn, 0.012), up: outward(x, turn) };
  });
  f.sweep(accent, lip, box(0.12, 0.06, 0.02));
  for (const turn of evenly(from + 0.05, to - 0.05, 46))
    f.on(mount(eyeAt(turn) - 0.03, turn, 0.095), () => f.stud(steel, 0.024));
  for (const turn of RIBS) {
    const path = evenly(0, 1.02, 16).map((t): Knot => ({
      at: gaze(t, turn, 0),
      up: outward(eyeAt(turn) + (NOSE - eyeAt(turn)) * t, turn),
    }));
    f.sweep(seal, path, box(0.15, 0.17, 0.045));
    f.sweep(
      steel,
      path.map(({ at, up }) => ({
        at: [at[0] + up[0] * 0.085, at[1] + up[1] * 0.085, at[2] + up[2] * 0.085],
        up,
      })),
      box(0.05, 0.03, 0.01),
    );
  }
  for (const [t, wide] of [[0.52, 0.16]] as const) {
    const path = evenly(EYE_LOW, Math.PI - EYE_LOW, 60).map((turn): Knot => {
      const x = eyeAt(turn) + (NOSE - eyeAt(turn)) * t;
      return { at: skin(x, turn), up: outward(x, turn) };
    });
    f.sweep(seal, path, box(wide, 0.17, 0.045));
  }
  // The casting at the nose, with a lamp of its own in the middle.
  const ring = evenly(0, 1, 40)
    .slice(0, -1)
    .map((t): Knot => ({
      at: skin(17.02, t * Math.PI * 2, 0.02),
      up: outward(17.02, t * Math.PI * 2),
    }));
  f.sweep(accent, ring, box(0.14, 0.12, 0.04), true);
  const shape = (turn: number, x: number, size: number): Triple => {
    const [, y, z] = skin(17.08, turn, 0.05);
    return [x, -0.75 + (y + 0.75) * size, z * size];
  };
  const steps: readonly (readonly [number, number, number])[] = [
    [17.0, 1, slate],
    [17.2, 0.93, slate],
    [17.36, 0.76, slate],
    [17.4, 0.6, seal],
    [17.33, 0.54, brass],
    [17.35, 0.47, 0x1d4450],
    [17.43, 0.3, 0x2a5f6b],
    [17.46, 0, 0x2a5f6b],
  ];
  for (const [i, [x, size, tint]] of steps.entries()) {
    const next = steps[i + 1];
    if (next)
      f.sheet(tint, 40, 1, (u, v) => shape(-u * Math.PI * 2, v ? next[0] : x, v ? next[1] : size));
  }
}

/** Glass for the great window and every other. It is set a little way into its frame. */
export function glazing(): BufferGeometry {
  const f = new Slipway();
  const turns = [EYE_LOW, ...RIBS, Math.PI - EYE_LOW];
  for (let i = 0; i + 1 < turns.length; i++) {
    const [a = 0, b = 0] = [turns[i], turns[i + 1]];
    f.sheet(0xffffff, 12, 8, (u, v) => gaze(u, mixed(a, b, v), -0.02));
  }
  for (const hole of ports)
    f.within({ scale: [1, 1, hole.side] }, () => {
      const rim = rimOf(hole, -0.2, 0.2);
      f.sheet(0xffffff, rim.length, 3, (u, v) => {
        const [x, y] = rim[Math.round(u * rim.length) % rim.length]?.rim ?? [0, 0];
        const [px, py] = [mixed(x, hole.x, v), mixed(y, hole.y, v)];
        return skin(px, roundAt(px, py), -0.12);
      });
    });
  return f.finish(1.2);
}

// ------------------------------------------------------------------------------ Moving parts

/** One thing that moves: where it turns, what it is fastened to, and the stage that brings it. */
export interface Limb {
  readonly name: string;
  readonly at: Triple;
  readonly stage: number;
  readonly parent: string | null;
}

/** Everything that moves, drawn in one go. Each piece is made where it rests, and turns about its own place. */
export class Rigging {
  readonly limbs: Limb[] = [];
  private readonly made: Slipway[] = [];

  /** `work` measures from the place it turns about. */
  limb(
    name: string,
    stage: number,
    at: Triple,
    work: (f: Slipway) => void,
    parent: string | null = null,
  ): this {
    const f = new Slipway();
    f.within({ at }, () => {
      work(f);
    });
    this.limbs.push({ name, at, stage, parent });
    this.made.push(f);
    return this;
  }

  /** `finish` lights a piece while it is still in its place. */
  finish(
    finish: (geometry: BufferGeometry, limb: Limb) => BufferGeometry,
    crease = 0.62,
  ): BufferGeometry {
    const list = this.made
      .map((f, i) => {
        const limb = this.limbs[i];
        const geometry = f.empty ? null : f.finish(crease);
        return limb && geometry ? { geometry: finish(geometry, limb), limb, i } : null;
      })
      .filter((piece) => piece !== null);
    const merged = new BufferGeometry();
    const count = list.reduce(
      (sum, { geometry }) => sum + geometry.getAttribute('position').count,
      0,
    );
    const names = Object.keys(list[0]?.geometry.attributes ?? {});
    for (const name of names) {
      const { itemSize: size = 3, normalized = false } = list[0]?.geometry.getAttribute(name) ?? {};
      const all = normalized ? new Uint8Array(count * size) : new Float32Array(count * size);
      let n = 0;
      for (const {
        geometry,
        limb: { at },
      } of list) {
        const values = geometry.getAttribute(name).array;
        all.set(values, n);
        if (name === 'position')
          for (let k = 0; k < values.length; k++) all[n + k] = (all[n + k] ?? 0) - (at[k % 3] ?? 0);
        n += values.length;
      }
      merged.setAttribute(name, new BufferAttribute(all, size, normalized));
    }
    const [which, much] = [new Uint8Array(count * 4), new Uint8Array(count * 4)];
    let n = 0;
    for (const { geometry, i } of list) {
      const { count: corners } = geometry.getAttribute('position');
      for (let k = 0; k < corners; k++, n++) {
        which[n * 4] = i;
        much[n * 4] = 255;
      }
      geometry.dispose();
    }
    merged.setAttribute('skinIndex', new BufferAttribute(which, 4));
    merged.setAttribute('skinWeight', new BufferAttribute(much, 4, true));
    return merged;
  }
}

// ------------------------------------------------------------------------------------ On deck

export const TOPSIDE = DECK + 0.012;
/** The deck from above: half its width by how far forward, with a tongue at either end. */
const outline: readonly Pair[] = [
  [12.05, 0.06],
  [11.98, 0.62],
  [11.6, 1.22],
  [10.7, 2.02],
  [9.7, 2.68],
  [8.8, 3.08],
  [7.8, CASING.half],
  [0, CASING.half],
  [-13.4, CASING.half],
  [-14.1, 3.1],
  [-15, 2.62],
  [-15.9, 1.86],
  [-16.4, 1.12],
  [-16.62, 0.5],
  [-16.66, 0.06],
];
function deckHalf(x: number): number {
  let i = 0;
  while (i < outline.length - 2 && x < (outline[i + 1]?.[0] ?? 0)) i++;
  const [a, b] = [outline[i] ?? [0, 0], outline[i + 1] ?? [0, 0]];
  return mixed(a[1], b[1], Math.max(0, Math.min(1, (a[0] - x) / (a[0] - b[0]))));
}

function decking(f: Slipway): void {
  // The bed under the planks, dark enough to show between them.
  const run = outline.flatMap(([x, half], i) => {
    const next = outline[i + 1];
    if (!next) return [[x, half] as Pair];
    const steps = Math.max(1, Math.round((x - next[0]) / 1.2));
    return evenly(0, 1, steps)
      .slice(0, -1)
      .map((t): Pair => [mixed(x, next[0], t), mixed(half, next[1], t)]);
  });
  const rows = run.length - 1;
  f.sheet(0x2a2c28, 1, rows, (u, v) => {
    const [x, half] = run[Math.round(v * rows)] ?? [0, 0];
    return [x, TOPSIDE - 0.02, mixed(half, -half, u)];
  });
  // Planks, laid fore and aft on both sides of a wide one down the middle.
  const lay = (z: number, wide: number, tone: number) => {
    const reach = Math.abs(z) + wide / 2;
    const ends: number[] = [];
    for (const from of [12.05, -16.66]) {
      let x: number = from;
      while (deckHalf(x) < reach + 0.13 && Math.abs(x - from) < 9) x -= Math.sign(from) * 0.04;
      ends.push(x);
    }
    const [fore = 0, aft = 0] = ends;
    let x = fore;
    while (x > aft + 0.3) {
      const length = Math.min(x - aft, 2.6 + 2.2 * f.random());
      const tint = new Color(tone).multiplyScalar(0.86 + 0.26 * f.random()).getHex();
      const [a, b, w] = [x - 0.006, x - length + 0.006, wide / 2 - 0.007];
      const steps = Math.max(1, Math.round(length / 1.3));
      f.sheet(tint, 1, steps, (u, v) => [mixed(a, b, v), TOPSIDE, z + mixed(w, -w, u)]);
      x -= length;
    }
  };
  const teak = 0x9c8a68;
  lay(0, 0.3, 0x7f7257);
  for (let i = 0; i < 20; i++)
    for (const side of [-1, 1]) lay(side * (0.225 + i * 0.15), 0.15, teak);
  f.sides(() => {
    // A covering board round the edge, a rounded lip, and a wall with holes for the water to run out.
    f.sheet(0x6f654e, 1, rows, (u, v) => {
      const [x, half] = run[Math.round(v * rows)] ?? [0, 0];
      return [x, TOPSIDE + 0.004, Math.max(0, half - u * 0.14)];
    });
    const lip = run.map(([x, half]): Knot => ({ at: [x, DECK - 0.035, half], up: [0, 1, 0] }));
    f.sweep(ivory, lip, box(0.09, 0.11, 0.03));
    f.sheet(
      (_u, v) => (v < 0.45 ? 0xc9c0a4 : ivory),
      rows,
      2,
      (u, v) => {
        const [x, half] = run[Math.round((1 - u) * rows)] ?? [0, 0];
        const foot = skin(x, roundTo(x, half + 0.03, 1))[1] - 0.05;
        return [x, mixed(foot, DECK - 0.05, v), half + 0.03 * (1 - v)];
      },
    );
    for (let x = 8.2; x > -13.8; x -= 0.72) {
      if (FRAMES.some((frame) => Math.abs(frame - x) < 0.4)) continue;
      const half = deckHalf(x);
      const foot = skin(x, roundTo(x, half + 0.03, 1))[1];
      f.block(
        seal,
        [0.42, 0.13, 0.03],
        { at: [x, (foot + DECK) / 2 - 0.02, half + 0.014], turn: [-0.06, 0, 0] },
        0.012,
      );
    }
  });
}

/** Rails all round the open deck, with a gate in them for whoever comes aboard. */
function rails(f: Slipway): void {
  const z = deckEdge.half + 0.07;
  const [fore, aft] = [deckEdge.fore + 0.07, deckEdge.aft - 0.07];
  const gate: Pair = [-12.9, -11.9];
  const top = DECK + 1.02;
  const post = (x: number, side: number) => {
    f.rod(ivory, [x, DECK, z * side], [x, top - 0.02, z * side], 0.019, 6);
    f.turned(steel, [0.055, 0, 0.05, 0.03, 0.026, 0.07], 8, { at: [x, TOPSIDE, z * side] });
  };
  const run = (from: Triple, to: Triple) => {
    f.rod(accent, [from[0], top, from[2]], [to[0], top, to[2]], 0.028, 8);
    for (const y of [0.34, 0.68])
      f.rod(steel, [from[0], DECK + y, from[2]], [to[0], DECK + y, to[2]], 0.011, 5);
  };
  for (const side of [1, -1]) {
    if (side > 0) {
      run([fore, 0, z], [gate[1], 0, z]);
      run([gate[0], 0, z], [aft, 0, z]);
    } else run([fore, 0, -z], [aft, 0, -z]);
    for (let i = 0; i <= 15; i++) {
      const x = mixed(fore, i < 15 && side > 0 ? gate[1] : aft, side > 0 ? i / 14 : i / 15);
      if (side < 0 || i <= 14) post(x, side);
    }
  }
  post(gate[0], 1);
  post(aft, 1);
  for (const x of [fore, aft]) {
    run([x, 0, -z], [x, 0, z]);
    for (const at of [-1.55, 0, 1.55]) f.rod(ivory, [x, DECK, at], [x, top, at], 0.019, 6);
  }
  // The gate: two short chains and a board that says what it is.
  for (const y of [0.92, 0.5]) {
    const line = evenly(0, 1, 6).map((t): Triple => [
      mixed(gate[0], gate[1], t),
      DECK + y - 0.12 * Math.sin(t * Math.PI),
      z,
    ]);
    f.pipe(accent, line.flat(), 0.013, 5, 0.05);
  }
  f.block(accent, [0.42, 0.16, 0.02], { at: [-12.4, DECK + 0.6, z] }, 0.008);
  // Cloth laced to the rails round the wheel, against the spray, with her name on it.
  f.sides((side) => {
    const [a, b] = [-1.1, 2.9];
    f.sheet(
      (u) => (Math.floor(u * 9) % 2 ? 0x3b5f78 : tints.cloth),
      18,
      3,
      (u, v) => {
        const x = mixed(a, b, u);
        return [
          x,
          mixed(DECK + 0.12, top - 0.05, v),
          z + 0.03 + 0.02 * Math.sin(u * 9 * Math.PI) ** 2 * Math.sin(v * Math.PI),
        ];
      },
    );
    f.sheet(0x2c4a5c, 18, 1, (u, v) => [
      mixed(b, a, u),
      mixed(DECK + 0.12, top - 0.05, v),
      z - 0.02,
    ]);
    f.letters(
      'HORIZON',
      pale,
      0.42,
      { at: [(a + b) / 2, DECK + 0.56, z + 0.06], ...(side < 0 && { scale: [-1, 1, 1] }) },
      0.15,
    );
  });
  // Two rings to throw to somebody in the water.
  for (const [x, side] of [
    [4.6, 1],
    [-7.2, -1],
    [-10.6, 1],
  ] as const) {
    const at: Triple = [x, DECK + 0.6, (z + 0.07) * side];
    for (let k = 0; k < 8; k++) {
      const arc = evenly(k / 8, (k + 1) / 8, 3).map((t): Knot => ({
        at: [
          at[0] + Math.cos(t * Math.PI * 2) * 0.27,
          at[1] + Math.sin(t * Math.PI * 2) * 0.27,
          at[2],
        ],
        up: [0, 0, 1],
      }));
      f.sweep(k % 2 ? pale : accent, arc, round(0.062, 8));
    }
  }
}

/** The great cover over the bay. It is only lifted in a dock, to put something large in there. */
function bayCover(f: Slipway): void {
  const [fore, aft, half] = [-8.75, -13.15, 2.2];
  const y = TOPSIDE + 0.012;
  const corners: Triple[] = [
    [fore, y, half],
    [aft, y, half],
    [aft, y, -half],
    [fore, y, -half],
  ];
  for (const [i, a] of corners.entries()) {
    const b = corners[(i + 1) % 4];
    if (b) f.beam(seal, a, b, 0.16, 0.05);
  }
  f.sides(() => {
    f.block(
      slate,
      [fore - aft - 0.12, 0.05, half - 0.06],
      { at: [(fore + aft) / 2, y, half / 2] },
      0.02,
    );
    for (let i = 0; i < 4; i++)
      f.block(
        0x45606d,
        [0.92, 0.03, half - 0.5],
        { at: [mixed(fore, aft, (i + 0.5) / 4), y + 0.03, half / 2 + 0.06] },
        0.014,
      );
    // Stripes along the join, hinges along the outside, and an eye at each corner to lift it by.
    for (let i = 0; i < 14; i++)
      f.block(
        i % 2 ? accent : seal,
        [0.31, 0.012, 0.13],
        { at: [mixed(fore, aft, (i + 0.5) / 14), y + 0.03, 0.09] },
        0.004,
      );
    for (const x of [-9.4, -10.95, -12.5]) {
      f.block(steel, [0.4, 0.05, 0.16], { at: [x, y + 0.03, half - 0.02] }, 0.015);
      f.rod(brass, [x - 0.24, y + 0.06, half - 0.02], [x + 0.24, y + 0.06, half - 0.02], 0.028, 8);
      f.hoop(steel, 0.06, 0.014, 10, { at: [x - 0.76, y + 0.07, 1.0] });
    }
    for (const x of [fore - 0.3, aft + 0.3])
      f.block(accent, [0.1, 0.05, 0.28], { at: [x, y + 0.035, 0.36] }, 0.015);
  });
  f.letters('BAY', pale, 0.5, {
    at: [-10.0, y + 0.052, 1.15],
    turn: [-Math.PI / 2, 0, -Math.PI / 2],
  });
}

/** Mooring gear at both ends, and whatever else has its place on deck. */
function deckGear(f: Slipway): void {
  f.sides(() => {
    // Bitts in pairs, fairleads at the edge and cleats along it.
    for (const [x, z] of [
      [9.25, 2.25],
      [-14.9, 1.75],
    ] as const) {
      f.block(seal, [0.62, 0.05, 0.26], { at: [x, TOPSIDE + 0.02, z] }, 0.02);
      for (const dx of [-0.17, 0.17])
        f.turned(
          [slate, slate, slate, accent, accent],
          [0.075, 0, 0.066, 0.05, 0.066, 0.3, 0.09, 0.32, 0.09, 0.36, 0, 0.38],
          12,
          { at: [x + dx, TOPSIDE + 0.03, z] },
        );
      for (let i = 0; i < 4; i++)
        f.hoop(0xcfc6a8, 0.084, 0.013, 12, {
          at: [x + (i % 2 ? 0.17 : -0.17), TOPSIDE + 0.11 + i * 0.03, z],
          turn: [Math.PI / 2, 0, 0],
        });
    }
    for (const x of [10.35, -15.55]) {
      const z = deckHalf(x) - 0.05;
      f.block(steel, [0.34, 0.05, 0.14], { at: [x, TOPSIDE + 0.02, z] }, 0.02);
      for (const dx of [-0.12, 0.12])
        f.pipe(
          steel,
          [x + dx, TOPSIDE + 0.02, z, x + dx, TOPSIDE + 0.15, z, x + dx * 0.25, TOPSIDE + 0.17, z],
          0.028,
          7,
          0.05,
        );
    }
    for (const x of [6.4, 1.0, -6.6]) {
      f.block(seal, [0.14, 0.05, 0.08], { at: [x, DECK + 0.02, CASING.half - 0.06] });
      f.pipe(
        steel,
        [
          x - 0.17,
          DECK + 0.075,
          CASING.half - 0.06,
          x,
          DECK + 0.06,
          CASING.half - 0.06,
          x + 0.17,
          DECK + 0.075,
          CASING.half - 0.06,
        ],
        0.018,
        7,
      );
    }
  });
  // The bed of the windlass, a stopper for the chain and the pipe it goes down.
  const y = TOPSIDE;
  f.block(seal, [1.0, 0.06, 1.3], { at: [10.55, y + 0.02, 0] }, 0.03);
  f.sides(() => {
    f.turned([slate, slate, seal], [0.2, 0, 0.2, 0.05, 0.15, 0.07, 0.13, 0.4], 14, {
      at: [10.55, y + 0.02, 0.52],
    });
    f.block(ivory, [0.36, 0.42, 0.12], { at: [10.55, y + 0.26, 0.42] }, 0.05);
  });
  f.block(slate, [0.3, 0.3, 0.34], { at: [10.18, y + 0.2, -0.2] }, 0.05);
  f.block(accent, [0.05, 0.12, 0.2], { at: [10.02, y + 0.24, -0.2] }, 0.02);
  f.block(slate, [0.34, 0.12, 0.26], { at: [11.15, y + 0.07, 0.26] }, 0.03);
  f.turned([seal, steel, steel], [0.21, 0, 0.19, 0.05, 0.15, 0.09, 0.12, 0.05, 0.12, -0.08], 14, {
    at: [11.55, y, 0.42],
  });
  f.turned(seal, [0.125, 0, 0, 0.002], 12, { at: [11.55, y + 0.006, 0.42] });
  // A round hatch for the locker under the foredeck.
  hatch(f, [9.1, y, -0.75], 0.36);
  hatch(f, [-15.0, y, 0], 0.32);
  // The binnacle: a compass under a glass, and what the wheel on deck needs beside it.
  const x = 0.36;
  f.turned(
    [seal, slate, slate, ivory, ivory],
    [0.24, 0, 0.24, 0.04, 0.13, 0.1, 0.11, 0.72, 0.17, 0.8, 0.2, 0.9],
    16,
    { at: [x, y, 0] },
  );
  f.block(ivory, [0.3, 0.26, 0.92], { at: [x + 0.04, y + 0.98, 0], turn: [0, 0, 0.42] }, 0.07);
  f.block(seal, [0.03, 0.2, 0.8], { at: [x - 0.115, y + 0.965, 0], turn: [0, 0, 0.42] }, 0.01);
  f.turned(
    [brass, brass, 0x2a4d58, 0x3c6a74],
    [0.13, 0, 0.135, 0.04, 0.12, 0.06, 0.09, 0.13, 0, 0.17],
    18,
    { at: [x + 0.03, y + 1.1, 0] },
  );
  for (const z of [-0.3, 0.3]) {
    f.turned([steel, pale], [0.055, 0, 0.055, 0.02, 0, 0.02], 14, {
      at: [x - 0.13, y + 0.98, z],
      turn: [0, 0, Math.PI / 2 + 0.42],
    });
    f.rod(steel, [x, y + 0.75, z * 1.1], [x - 0.28, y + 0.72, z * 1.1], 0.02);
  }
  f.pipe(
    steel,
    [x + 0.1, y, 0.5, x + 0.1, y + 1.0, 0.5, x + 0.1, y + 1.0, -0.5, x + 0.1, y, -0.5],
    0.022,
    7,
    0.16,
  );
  f.within({ at: [x - 0.21, y + 1.0, 0] }, () =>
    f.turned(seal, [0.05, 0, 0.05, 0.2], 12, { turn: [0, 0, -Math.PI / 2] }),
  );
  // A grating to stand on, a coil of rope and a boathook in its clips.
  for (let i = 0; i < 6; i++)
    f.block(0x7a6d52, [0.8, 0.03, 0.075], { at: [-0.75, y + 0.012, -0.34 + i * 0.135] }, 0.008);
  for (let i = 0; i < 4; i++)
    f.hoop(0xcfc6a8, 0.24 - i * 0.012, 0.022, 20, {
      at: [-1.9, y + 0.025 + i * 0.035, 2.45],
      turn: [Math.PI / 2, 0, 0],
    });
  f.rod(timber, [-6.2, y + 0.09, -2.72], [-9.0, y + 0.09, -2.72], 0.019, 6);
  f.pipe(brass, [-9.0, y + 0.09, -2.72, -9.2, y + 0.09, -2.72, -9.12, y + 0.09, -2.6], 0.016, 6);
  for (const at of [-6.6, -8.6]) f.block(steel, [0.05, 0.1, 0.09], { at: [at, y + 0.05, -2.72] });
}

/** A small round hatch with a wheel on it. */
function hatch(f: Slipway, at: Triple, r: number): void {
  f.within({ at }, () => {
    f.turned(
      [seal, seal, ivory, ivory, pale],
      [r + 0.09, 0, r + 0.08, 0.05, r, 0.06, r, 0.1, r * 0.7, 0.16, 0, 0.18],
      22,
    );
    f.hoop(accent, r * 0.42, 0.018, 18, { at: [0, 0.25, 0], turn: [Math.PI / 2, 0, 0] });
    for (const a of [0, 1.05, 2.1])
      f.rod(
        accent,
        [Math.cos(a) * r * 0.42, 0.25, Math.sin(a) * r * 0.42],
        [-Math.cos(a) * r * 0.42, 0.25, -Math.sin(a) * r * 0.42],
        0.012,
        5,
      );
    f.rod(steel, [0, 0.15, 0], [0, 0.26, 0], 0.025);
    for (const z of [-0.12, 0.12])
      f.block(steel, [0.2, 0.05, 0.06], { at: [-r - 0.04, 0.08, z] }, 0.015);
  });
}

// ------------------------------------------------------------------------------------- Sail

const SAIL = { roof: sail.top, door: 2.0 } as const;
/** Half of the sail from above, from the edge of its door round to the front. */
const plan: readonly Pair[] = [
  [sail.aft + 0.02, sail.door + 0.02],
  [sail.aft + 0.02, 1.1],
  [sail.aft + 0.06, 1.3],
  [sail.aft + 0.2, 1.44],
  [sail.aft + 0.45, sail.half],
  [-4.2, sail.half],
  [-3.5, sail.half],
  [-2.9, 1.485],
  [-2.4, 1.4],
  [-2.0, 1.22],
  [-1.68, 0.92],
  [-1.5, 0.55],
  [-1.42, 0.2],
  [-1.41, 0],
];
/** How many points there are round half of it. */
export const SAIL_POINTS = plan.length - 1;
/** A point of its wall: `level` metres over the deck, `inset` in from the outline. */
export function sailWall(i: number, y: number, inset = 0): Triple {
  const [x, z] = plan[i] ?? [0, 0];
  const rise = Math.max(0, (y - DECK - 0.4) / (sail.top - DECK));
  // It leans back as it goes up, and draws in a little.
  const lean = x > -3.4 ? 0.34 * rise * ((x + 3.4) / 2) : -0.02 * rise;
  const [cx, long, wide] = [-3.4, 2.0, sail.half];
  return [cx + (x - cx) * (1 - inset / long) - lean, y, z * (1 - 0.07 * rise) * (1 - inset / wide)];
}

function sailOutside(f: Slipway): void {
  const levels: readonly (readonly [number, number, number])[] = [
    [DECK - 0.05, -0.1, seal],
    [DECK + 0.05, -0.1, seal],
    [DECK + 0.1, -0.03, seal],
    [DECK + 0.22, 0, ivory],
    [DECK + 0.75, 0, ivory],
    [DECK + 1.3, 0, accent],
    [DECK + 1.42, 0, ivory],
    [DECK + 1.95, 0, seal],
    [DECK + 2.0, 0.045, 0x22404c],
    [DECK + 2.32, 0.045, seal],
    [DECK + 2.37, 0, pale],
    [DECK + 2.6, 0.02, pale],
    [DECK + 2.72, 0.08, pale],
    [DECK + 2.785, 0.2, pale],
    [DECK + 2.8, 0.36, pale],
  ];
  const last = plan.length - 1;
  f.sides((side) => {
    for (const [k, [y, inset, tint]] of levels.entries()) {
      const next = levels[k + 1];
      if (!next) continue;
      f.sheet(tint, last, 1, (u, v) =>
        sailWall(Math.round(u * last), v ? next[0] : y, v ? next[1] : inset),
      );
    }
    // Over the door the wall goes right across, and the roof closes it.
    for (const [k, [y, inset, tint]] of levels.entries()) {
      const next = levels[k + 1];
      if (!next || y < DECK + 1.94) continue;
      const edge = (at: number, by: number, z: number): Triple => [sailWall(0, at, by)[0], at, z];
      const [a, b] = [sailWall(0, y, inset)[2], sailWall(0, next[0], next[1])[2]];
      f.quad(
        edge(y, inset, 0),
        edge(y, inset, a),
        edge(next[0], next[1], b),
        edge(next[0], next[1], 0),
        [tint === 0x22404c ? seal : tint],
      );
    }
    const [top, inset] = [levels.at(-1)?.[0] ?? 0, levels.at(-1)?.[1] ?? 0];
    f.sheet(0xb9b7a4, last, 1, (u, v) => {
      const [x, y, z] = sailWall(Math.round(u * last), top, inset);
      return [x, y, v ? 0 : z];
    });
    // Mullions across the band of dark glass, rungs up the side, and its name in large letters.
    for (let i = 4; i < last; i++) {
      const [a, b] = [sailWall(i, DECK + 1.97, 0.03), sailWall(i, DECK + 2.35, 0.03)];
      f.beam(seal, a, b, 0.07, 0.06, [a[0] + 3.4, 0, a[2]]);
    }
    f.letters(
      'HORIZON',
      slate,
      0.4,
      { at: [-3.66, DECK + 1.02, sail.half + 0.004], ...(side < 0 && { scale: [-1, 1, 1] }) },
      0.17,
    );
    for (let i = 0; i < 6; i++)
      f.pipe(
        steel,
        [
          -5.0,
          DECK + 0.45 + i * 0.36,
          1.4,
          -5.0,
          DECK + 0.45 + i * 0.36,
          1.58,
          -4.66,
          DECK + 0.45 + i * 0.36,
          1.58,
          -4.66,
          DECK + 0.45 + i * 0.36,
          1.4,
        ],
        0.014,
        6,
        0.04,
      );
    // A lamp over the deck on each side, and a grab rail.
    f.block(seal, [0.2, 0.13, 0.1], { at: [-2.75, DECK + 1.72, sail.half + 0.03] }, 0.03);
    f.pipe(
      steel,
      [
        -4.4,
        DECK + 0.62,
        1.48,
        -4.4,
        DECK + 0.62,
        1.57,
        -2.9,
        DECK + 0.62,
        1.57,
        -2.9,
        DECK + 0.62,
        1.46,
      ],
      0.016,
      7,
      0.05,
    );
    // A vent on its flank.
    f.block(seal, [0.5, 0.3, 0.04], { at: [-4.83, DECK + 0.3, sail.half + 0.0] }, 0.02);
    for (let i = 0; i < 4; i++)
      f.block(
        slate,
        [0.42, 0.03, 0.05],
        { at: [-4.83, DECK + 0.2 + i * 0.065, sail.half + 0.022], turn: [0.5, 0, 0] },
        0.008,
      );
  });
  // The frame of the door, with a rubber lip.
  const jamb: Knot[] = [];
  const [w, h, r] = [sail.door, SAIL.door, 0.2];
  for (const [cz, cy, from] of [
    [w - r, DECK + 0.02, null],
    [w - r, DECK + h - r, 0],
    [r - w, DECK + h - r, 1],
  ] as const) {
    if (from === null) jamb.push({ at: [sail.aft, cy, w], up: [0, 0, 1] });
    else
      for (const t of evenly(0, 1, 5)) {
        const a = ((from + t) * Math.PI) / 2;
        jamb.push({
          at: [sail.aft, cy + Math.sin(a) * r, cz + Math.cos(a) * r],
          up: [0, Math.sin(a), Math.cos(a)],
        });
      }
  }
  jamb.push({ at: [sail.aft, DECK + 0.02, -w], up: [0, 0, -1] });
  f.sweep(accent, jamb, box(0.12, 0.09, 0.025));
  f.block(seal, [0.24, 0.05, 1.1], { at: [sail.aft + 0.06, DECK + 0.03, 0] }, 0.015);
  f.block(
    steel,
    [0.26, 0.03, 1.3],
    { at: [sail.aft - 0.06, DECK + 2.13, 0], turn: [0, 0, 0.14] },
    0.01,
  );
  // Up on the roof: a rail, the wells of the masts, two whips, a dome and a horn.
  const roof = SAIL.roof;
  const hoop = [
    [-5.15, 1.0],
    [-3.0, 1.12],
    [-2.35, 0.85],
  ] as const;
  f.pipe(
    steel,
    [
      ...hoop.flatMap(([x, z]) => [x, roof + 0.42, z]),
      ...[...hoop].reverse().flatMap(([x, z]) => [x, roof + 0.42, -z]),
    ],
    0.018,
    7,
    0.25,
  );
  f.pipe(steel, [-5.15, roof + 0.42, 1.0, -5.15, roof + 0.42, -1.0], 0.018, 7);
  f.sides(() => {
    for (const [x, z] of [
      [-5.15, 1.0],
      [-4.05, 1.06],
      [-3.0, 1.11],
      [-2.36, 0.85],
    ] as const)
      f.rod(steel, [x, roof - 0.08, z], [x, roof + 0.42, z], 0.014, 6);
  });
  f.turned(
    [slate, slate, seal, seal],
    [0.24, -0.02, 0.24, 0.12, 0.2, 0.17, 0.13, 0.17, 0.13, 0],
    18,
    { at: [-2.5, roof, 0] },
  );
  f.turned(
    [slate, slate, seal, seal],
    [0.17, -0.02, 0.17, 0.1, 0.14, 0.13, 0.085, 0.13, 0.085, 0],
    14,
    { at: [-3.15, roof, 0.5] },
  );
  f.turned(
    [seal, pale, pale, pale, pale],
    [0.2, 0, 0.3, 0.08, 0.32, 0.26, 0.27, 0.42, 0.15, 0.53, 0, 0.57],
    20,
    { at: [-4.1, roof, -0.5] },
  );
  f.turned([seal, steel, steel], [0.05, 0, 0.035, 0.1, 0.012, 0.16, 0.007, 1.9], 7, {
    at: [-4.95, roof, 0.8],
    turn: [0.1, 0, 0.12],
  });
  f.turned([seal, steel, steel], [0.05, 0, 0.035, 0.1, 0.012, 0.16, 0.007, 1.5], 7, {
    at: [-4.95, roof, -0.8],
    turn: [-0.1, 0, 0.16],
  });
  f.turned(
    [brass, brass, brass, seal],
    [0.03, 0, 0.035, 0.24, 0.1, 0.36, 0.085, 0.36, 0.02, 0.2],
    14,
    { at: [-3.5, roof + 0.16, -0.05], turn: [0, 0, -Math.PI / 2] },
  );
  f.block(seal, [0.1, 0.18, 0.08], { at: [-3.44, roof + 0.07, -0.05] });
  for (const [x, z] of [
    [-4.4, 0.35],
    [-4.15, 0.62],
  ] as const)
    f.block(slate, [0.3, 0.2, 0.22], { at: [x, roof + 0.08, z] }, 0.04);
  // The bracket of the searchlight, in front.
  f.block(slate, [0.36, 0.1, 0.34], { at: [-1.62, 3.86, 0] }, 0.04);
  f.block(slate, [0.2, 0.3, 0.2], { at: [-1.75, 3.74, 0], turn: [0, 0, 0.6] }, 0.04);
}

/** Inside the sail: bare, wet and bright, with the way down in its forward wall. */
function sailInside(f: Slipway): void {
  const [fore, aft, half, top] = [sail.fore - 1.1, sail.aft + 0.18, sail.half - 0.2, DECK + 2.16];
  f.sides(() => {
    f.sheet(
      (_u, v) => (v < 0.4 ? tints.cloth : v < 0.45 ? accent : tints.cream),
      6,
      9,
      (u, v) => [mixed(fore, aft, u), mixed(DECK, top, v), half],
    );
    for (const x of [-3.2, -4.1, -4.95])
      f.beam(slate, [x, DECK, half - 0.03], [x, top, half - 0.03], 0.07, 0.07, [0, 0, -1]);
    f.sheet(
      (_u, v) => (v < 0.4 ? tints.cloth : v < 0.45 ? accent : tints.cream),
      2,
      9,
      (u, v) => [aft, mixed(DECK, top, v), mixed(half, sail.door, u)],
    );
    f.pipe(
      steel,
      [fore - 0.1, DECK + 0.95, half - 0.09, aft + 0.3, DECK + 0.95, half - 0.09],
      0.018,
      7,
    );
  });
  f.sheet(tints.cream, 6, 4, (u, v) => [mixed(fore, aft, u), top, mixed(half, -half, v)]);
  f.sheet(
    (_u, v) => (v < 0.4 ? tints.cloth : v < 0.45 ? accent : tints.cream),
    6,
    9,
    (u, v) => [fore, mixed(DECK, top, v), mixed(-half, half, u)],
  );
  f.sheet(seal, 1, 1, (u, v) => [aft, mixed(DECK + SAIL.door, top, v), mixed(half, -half, u)]);
  f.block(pale, [0.5, 0.05, 0.2], { at: [-3.9, top - 0.03, 0] }, 0.02);
  // The way down: an oval door with a wheel in it, and dogs all round.
  const lid: readonly Pair[] = [
    [1, 0.03],
    [0.86, 0.07],
    [0.78, 0.055],
    [0, 0.055],
  ];
  const y = DECK + 0.86;
  const oval = (r: number, x: number): Knot[] =>
    evenly(0, 1, 28)
      .slice(0, -1)
      .map((t) => {
        const a = t * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        return { at: [x, y + 0.72 * r * s, 0.5 * r * c], up: [0, s / 0.72, c / 0.5] };
      });
  f.sweep(seal, oval(1.08, fore - 0.02), box(0.1, 0.1, 0.025), true);
  f.sheet(ivory, 28, 3, (u, v) => {
    const a = u * Math.PI * 2;
    const [r = 0, out = 0] = lid[Math.round(v * 3)] ?? [];
    return [fore - out, y + 0.72 * r * Math.sin(a), 0.5 * r * Math.cos(a)];
  });
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    f.block(
      steel,
      [0.05, 0.05, 0.16],
      {
        at: [fore - 0.1, y + 0.72 * 0.96 * Math.sin(a), 0.5 * 0.96 * Math.cos(a)],
        turn: [-Math.atan2(0.72 * Math.sin(a), 0.5 * Math.cos(a)), 0, 0],
      },
      0.015,
    );
  }
  f.within({ at: [fore - 0.17, y, 0], turn: [0, 0, Math.PI / 2] }, () => {
    f.hoop(accent, 0.2, 0.02, 22, { turn: [Math.PI / 2, 0, 0] });
    for (const a of [0, 1.05, 2.1])
      f.rod(
        accent,
        [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2],
        [-Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2],
        0.012,
        5,
      );
    f.rod(steel, [0, -0.1, 0], [0, 0.02, 0], 0.03);
  });
  f.within({ at: [fore - 0.062, y - 0.42, 0], turn: [0, -Math.PI / 2, 0] }, () =>
    f.letters('BELOW', slate, 0.1),
  );
}

// -------------------------------------------------------------------------- Under the water

/** Turns something made about Y so that it lies along her, with its top forward. */
const LYING: Placing = { turn: [0, 0, -Math.PI / 2] };

/** Keel, skids, bilge keels and the metal that is there to rust in place of the rest. */
function bottom(f: Slipway): void {
  const run = (from: number, to: number) => {
    const path = evenly(from, to, Math.ceil(Math.abs(to - from) / 0.9)).map((x): Knot => ({
      at: [x, skin(x, -Math.PI / 2)[1] - 0.06, 0],
      up: [0, 1, 0],
    }));
    f.sweep(deep, path, box(0.78, 0.34, 0.08));
    f.sweep(
      seal,
      path.map(({ at, up }) => ({ at: [at[0], at[1] - 0.17, 0], up })),
      box(0.5, 0.05, 0.015),
    );
  };
  run(15.6, WELL.fore + 0.12);
  run(WELL.aft - 0.12, -18.6);
  // A frame round the well under the bay, for its doors to close on.
  const across = (x: number) =>
    evenly(-WELL.half, WELL.half, 14).map((z): Knot => ({
      at: skin(x, z < 0 ? Math.PI - roundTo(x, -z, -1) : roundTo(x, z, -1), 0.02),
      up: [0, -1, 0],
    }));
  for (const x of [WELL.fore, WELL.aft]) f.sweep(seal, across(x), box(0.24, 0.14, 0.04));
  f.sides(() => {
    const edge = evenly(WELL.fore, WELL.aft, 10).map((x): Knot => {
      const turn = roundTo(x, WELL.half + 0.02, -1);
      return { at: skin(x, turn, 0.02), up: outward(x, turn) };
    });
    f.sweep(accent, edge, box(0.16, 0.12, 0.035));
    // Two skids to sit on the sea bed with, and long fins on the turn of the bilge against rolling.
    const skid = evenly(-1, 1, 16).map((t): Knot => ({
      at: [t * 5.4 + 1.6, -4.14 + 0.24 * t ** 8, 2.1],
      up: [0, 1, 0],
    }));
    f.sweep(seal, skid, box(0.26, 0.2, 0.05));
    for (const x of [-3, -1, 1, 3, 5, 6.2])
      f.block(slate, [0.36, 0.26, 0.16], { at: [x, -3.97, 2.1] }, 0.04);
    const fin = evenly(7.5, -7.4, 20);
    f.sheet(
      (u) => (u < 0.03 || u > 0.97 ? seal : slate),
      20,
      1,
      (u, v) => {
        const x = fin[Math.round(u * 20)] ?? 0;
        const tall = 0.36 * Math.min(1, (1 - Math.abs(x) / 7.6) * 6);
        return skin(x, girth(-2.95), v * tall + (v ? 0 : -0.05));
      },
    );
    f.sheet(deep, 20, 1, (u, v) => {
      const x = fin[Math.round((1 - u) * 20)] ?? 0;
      const tall = 0.36 * Math.min(1, (1 - Math.abs(x) / 7.6) * 6);
      return skin(x, girth(-2.95) - 0.012, v * tall + (v ? 0 : -0.05));
    });
    for (const x of [6.4, 2.2, -2, -6.2])
      f.on(mount(x, girth(-2.72), 0.03), () => f.block(0xaab4b4, [0.62, 0.09, 0.16], {}, 0.03));
    // Slots that let the sea into the tanks and out of them.
    for (const from of [7.4, 5.0, -0.2, -3.2])
      for (let i = 0; i < 4; i++)
        f.on(mount(from - i * 0.42, girth(-2.05), 0.004), () => {
          f.block(0x0b1216, [0.3, 0.02, 0.17], {}, 0.008);
          for (const z of [-0.045, 0.045])
            f.block(slate, [0.3, 0.04, 0.02], { at: [0, 0, z] }, 0.006);
        });
    // The rubbing strake, where she comes alongside.
    const strake = evenly(13.72, -19.9, 50).map((x): Knot => ({
      at: skin(x, girth(0.06), 0.02),
      up: outward(x, girth(0.06)),
    }));
    f.sweep(seal, strake, box(0.17, 0.13, 0.045));
    f.sweep(
      steel,
      strake.map(({ at, up }) => ({
        at: [at[0] + up[0] * 0.068, at[1] + up[1] * 0.068, at[2] + up[2] * 0.068],
        up,
      })),
      box(0.06, 0.025, 0.008),
    );
  });
}

/** Everything bolted to her sides. */
function fittings(f: Slipway): void {
  const panel = (x: number, y: number, wide: number, high: number, tint: number, handle = true) =>
    f.on(mount(x, roundAt(x, y), 0.004), () => {
      f.block(tint, [wide, 0.034, high], {}, 0.014);
      for (const [dx, dz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const)
        f.stud(steel, 0.014, { at: [dx * (wide / 2 - 0.05), 0.014, dz * (high / 2 - 0.05)] });
      if (handle) f.block(seal, [0.16, 0.05, 0.035], { at: [wide * 0.28, 0.018, 0] }, 0.01);
      for (const dz of [-0.3, 0.3])
        f.block(steel, [0.05, 0.05, high * 0.16], { at: [-wide / 2, 0.012, dz * high] }, 0.012);
    });
  f.sides((side) => {
    panel(10.6, 0.7, 0.9, 0.62, ivory);
    panel(-3.6, 0.72, 0.7, 0.52, 0xddd3b6);
    panel(-9.0, 0.72, 0.86, 0.6, ivory);
    panel(12.3, -1.75, 0.6, 0.44, 0x415a66);
    panel(-6.3, -1.1, 0.8, 0.5, 0x415a66);
    panel(1.2, -1.1, 0.8, 0.5, 0x415a66);
    // Figures that tell how deep she lies, at both ends.
    for (const x of [11.75, -16.0])
      for (const [i, y] of [-1, -2, -3].entries())
        f.on(mount(x, roundAt(x, y), 0.006), () => {
          f.within({ turn: [Math.PI / 2, 0, 0], ...(side < 0 && { scale: [-1, 1, 1] }) }, () =>
            f.letters(
              String(i + 1),
              pale,
              0.24,
              { scale: [1, 1, -1], turn: [Math.PI, 0, 0] },
              0.16,
            ),
          );
          f.block(pale, [0.5, 0.004, 0.02], { at: [0, 0, 0.2] }, 0.001);
        });
    // Outfalls, each with a streak under it, and an eye to tow or to be lifted by.
    for (const [x, y] of [
      [9.0, 0.3],
      [2.75, 0.3],
      [-5.1, 0.3],
      [-14.2, 0.36],
    ] as const)
      f.on(mount(x, roundAt(x, y), 0.01), () => {
        f.turned([steel, steel, 0x0b1216], [0.075, 0, 0.07, 0.035, 0.045, 0.035, 0, 0.01], 12);
      });
    for (const [x, y] of [
      [13.4, -2.6],
      [-16.9, -1.2],
    ] as const)
      f.on(mount(x, roundAt(x, y), 0.02), () => {
        f.block(slate, [0.5, 0.05, 0.3], {}, 0.02);
        f.hoop(steel, 0.1, 0.03, 14, { at: [0, 0.1, 0] });
      });
    // A step ladder up her side, under the gate.
    if (side > 0)
      for (let i = 0; i < 8; i++) {
        const y = 1.6 - i * 0.34;
        f.on(mount(-12.4, roundAt(-12.4, y)), () => {
          f.pipe(
            i < 5 ? steel : 0x6d7d86,
            [-0.2, -0.02, 0, -0.2, 0.13, 0, 0.2, 0.13, 0, 0.2, -0.02, 0],
            0.017,
            6,
            0.05,
          );
        });
      }
  });
}
/** Tunnels for the thrusters, right through her, with a ring round each mouth. */
function mouths(f: Slipway): void {
  for (const [x, y] of THRUSTERS.map(([, h, z]) => [-z, h] as const))
    f.sides(() => {
      const r = x > 0 ? 0.52 : 0.44;
      f.on(tunnel(x, y), () => {
        f.turned(
          [slate, accent, slate, seal],
          [r + 0.16, -0.08, r + 0.14, 0.05, r + 0.08, 0.085, r, 0.07, r, -0.5],
          26,
        );
        f.turned(0x0a1115, [r, -0.5, 0, -0.5], 26);
        for (let i = 0; i < 10; i++)
          f.stud(steel, 0.018, {
            at: [Math.cos(i * 0.628) * (r + 0.11), 0.06, Math.sin(i * 0.628) * (r + 0.11)],
          });
      });
    });
}
/** The mouth of a thruster, starboard side: +Y is out of her and +X forward. */
export const tunnel = (x: number, y: number) => mount(x, roundAt(x, y));

/** The cheeks: two great lamps, the dome of the sonar, and where the anchor sleeps. */
function chin(f: Slipway): void {
  for (const [z, y, along] of HEADLAMPS.slice(0, 2)) {
    const x = -along;
    f.within({ at: [x + 0.55, y, z] }, () => {
      f.turned(
        [slate, slate, slate, slate, accent, seal, 0xc8d0ca, 0xc8d0ca],
        [
          0.08, -1.5, 0.26, -1.1, 0.33, -0.5, 0.335, 0, 0.35, 0.02, 0.345, 0.12, 0.29, 0.12, 0.2,
          -0.08, 0, -0.12,
        ],
        24,
        LYING,
      );
      for (const a of [0, 1, 2])
        f.block(
          seal,
          [0.05, 0.6, 0.03],
          { at: [0.1, 0, 0], turn: [(a * Math.PI) / 3 + 0.5, 0, 0] },
          0.01,
        );
      f.block(
        slate,
        [1.2, 0.24, 0.42],
        { at: [-0.7, 0.16, -Math.sign(z) * 0.3], turn: [0, 0, 0.1] },
        0.08,
      );
    });
  }
  // A dome that listens, under a collar of bolts.
  f.within({ at: [13.4, -3.72, 0], turn: [Math.PI, 0, 0] }, () => {
    f.turned(
      [slate, seal, 0x2f4853, 0x2f4853, 0x2f4853, 0x2f4853],
      [0.92, -0.12, 0.86, 0.06, 0.78, 0.08, 0.72, 0.28, 0.52, 0.46, 0.26, 0.55, 0, 0.57],
      28,
    );
    for (let i = 0; i < 18; i++)
      f.stud(steel, 0.022, {
        at: [Math.cos((i / 18) * 6.283) * 0.845, 0.06, Math.sin((i / 18) * 6.283) * 0.845],
      });
  });
  // The pipe that the anchor is drawn up into.
  const [, hy, along] = HAWSE;
  const x = -along;
  f.on(mount(x, roundAt(x, hy)), () => {
    f.turned(
      [seal, steel, steel, seal],
      [0.36, -0.03, 0.34, 0.08, 0.27, 0.13, 0.2, 0.09, 0.17, -0.2],
      22,
    );
    f.turned(0x0a1115, [0.17, -0.2, 0, -0.2], 22);
  });
  f.on(mount(x - 0.15, roundAt(x - 0.15, hy - 0.72), 0.01), () =>
    f.block(0x6e7f86, [0.8, 0.03, 0.66], {}, 0.012),
  );
}

// ------------------------------------------------------------------------------------- Stern

export const SHROUD = 1.26;
/** One of her two screws without its blades: the shroud, its vanes and the arms it stands on. */
export function outrigger(f: Slipway, side: 1 | -1): void {
  const cy = SCREWS[1]?.[1] ?? 0;
  f.within({ scale: [1, 1, side] }, () => {
    f.within({ at: [-20.6, cy, 3] }, () => {
      const ring = [
        SHROUD - 0.02,
        0.62,
        SHROUD - 0.015,
        0.2,
        SHROUD,
        -0.3,
        SHROUD - 0.02,
        -0.72,
        SHROUD + 0.04,
        -0.76,
        SHROUD + 0.1,
        -0.68,
        SHROUD + 0.19,
        -0.3,
        SHROUD + 0.24,
        0.1,
        SHROUD + 0.235,
        0.42,
        SHROUD + 0.17,
        0.64,
        SHROUD + 0.07,
        0.7,
        SHROUD - 0.02,
        0.62,
      ];
      f.turned(
        [accent, accent, ivory, ivory, slate, slate, seal, seal, deep, deep, deep],
        ring,
        44,
        LYING,
      );
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        f.stud(steel, 0.024, {
          at: [0.12, Math.cos(a) * (SHROUD + 0.236), Math.sin(a) * (SHROUD + 0.236)],
          turn: [a, 0, 0],
        });
      }
      // The hub and five fixed vanes behind the blades, set against their turning.
      f.turned([slate, slate, slate, seal], [0.27, 0.42, 0.27, 0.55, 0.2, 1.1, 0.02, 1.5], 18, {
        turn: [0, 0, -Math.PI / 2],
      });
      f.turned(
        [seal, slate, slate, slate, brass, brass],
        [0.0, -1.12, 0.07, -1.02, 0.17, -0.8, 0.22, -0.5, 0.24, -0.36, 0.235, -0.28, 0, -0.28],
        18,
        LYING,
      );
      for (let i = 0; i < 7; i++)
        vane(
          f,
          slate,
          (i / 7) * Math.PI * 2 + 0.2,
          [0.17, SHROUD + 0.03],
          [-0.6, -0.55],
          [0.3, 0.34],
          [0.28, 0.16],
          0.055,
        );
      for (let i = 0; i < 3; i++)
        vane(
          f,
          slate,
          (i / 3) * Math.PI * 2 + 0.5,
          [0.2, SHROUD + 0.03],
          [0.52, 0.5],
          [0.22, 0.26],
          [0, 0],
          0.06,
        );
    });
    // The arm: a thick wing from her quarter out to the shroud, with the shaft inside it.
    f.sheet(
      (_u, v) => (v > 0.86 ? accent : slate),
      18,
      7,
      (u, v) => {
        const a = u * Math.PI * 2;
        const root = 1 - v;
        const [chord, thick] = [mixed(0.62, 1.7, root ** 1.6), mixed(0.11, 0.42, root ** 1.6)];
        const x = mixed(-20.42, -18.9, root) + Math.cos(a) * chord;
        return [
          x,
          mixed(cy, -0.75, root) + Math.sin(a) * thick * (0.55 + 0.45 * Math.cos(a / 1 + 0.4)),
          mixed(1.82, 1.2, root),
        ];
      },
    );
    f.sheet(
      (_u, v) => (v < 0.3 ? slate : 0x45606d),
      16,
      5,
      (u, v) => {
        const a = u * Math.PI * 2;
        const t = 1 - v;
        const r = mixed(0.28, 0.5, t);
        return [
          mixed(-19.4, -17.2, t),
          mixed(cy, -1.35, t) + Math.sin(a) * r,
          mixed(3.0, 2.3, t ** 0.8) + Math.cos(a) * r,
        ];
      },
    );
    // A guard over the top, so that a line cannot be drawn in.
    f.pipe(
      steel,
      [-18.6, 0.42, 3.05, -19.7, 0.62, 3.2, -21.2, 0.42, 3.2, -21.5, 0.16, 3.1],
      0.035,
      7,
      0.4,
    );
    f.rod(steel, [-20.5, 0.55, 3.2], [-20.5, cy + SHROUD + 0.2, 3.1], 0.028, 6);
  });
}

/** The skeg below and the fin above, with the post of the rudder between them. */
function tail(f: Slipway): void {
  f.sheet(
    (_u, v) => (v < 0.12 ? seal : slate),
    14,
    5,
    (u, v) => {
      const a = u * Math.PI * 2;
      const [chord, x] = [mixed(1.0, 1.7, v), mixed(-20.5, -19.0, v)];
      return [
        x + Math.cos(a) * chord * 0.6,
        mixed(-3.0, -1.3, v),
        Math.sin(a) * mixed(0.09, 0.2, v),
      ];
    },
  );
  f.block(slate, [2.3, 0.14, 0.22], { at: [-20.5, -3.0, 0] }, 0.06);
  f.sheet(
    (_u, v) => (v > 0.84 ? accent : v > 0.8 ? seal : ivory),
    16,
    8,
    (u, v) => {
      const a = u * Math.PI * 2;
      const chord = mixed(1.55, 0.55, v ** 0.8);
      const x = mixed(-18.7, -20.35, v) + Math.cos(a) * chord * 0.6;
      // Its foot follows her back, just under the plates.
      const foot = skin(x, Math.PI / 2)[1] - 0.05;
      return [x, mixed(foot, 4.1, v), Math.sin(a) * mixed(0.17, 0.06, v)];
    },
  );
  f.block(accent, [0.66, 0.07, 0.11], { at: [-20.35, 4.12, 0] }, 0.03);
  f.rod(steel, [-20.85, -3.0, 0], [-20.85, 1.3, 0], 0.06, 10);
  f.block(slate, [0.7, 0.3, 0.3], { at: [-20.72, 1.12, 0] }, 0.07);
  // A staff for her colours, leaning back over the wake.
  f.rod(timber, [-16.25, DECK, 0], [-16.95, DECK + 1.75, 0], 0.024, 7, 0.016);
  f.turned([steel, steel], [0.05, 0, 0.04, 0.16, 0, 0.17], 8, {
    at: [-16.25, TOPSIDE, 0],
    turn: [0, 0, 0.38],
  });
  f.rock(brass, 0.035, { at: [-16.96, DECK + 1.78, 0] }, 1);
}

/** A blade or a vane, from its root to its tip: where it sits along the shaft, how wide and how it is turned. */
export function vane(
  f: Slipway,
  tint: number,
  angle: number,
  [r0, r1]: Pair,
  along: Pair,
  chord: Pair,
  pitch: Pair,
  thick: number,
  skew = 0,
  tipTint = tint,
  [around, rows]: Pair = [10, 6],
): void {
  f.sheet(
    (_u, v) => (v > 0.84 ? tipTint : tint),
    around,
    rows,
    (u, v) => {
      const r = mixed(r0, r1, v);
      const a = u * Math.PI * 2;
      // Round at the leading edge and thin at the trailing one.
      const s =
        Math.cos(a) *
        0.5 *
        mixed(chord[0], chord[1], v) *
        (skew ? Math.sqrt(Math.max(0.05, 1 - (v * 0.94) ** 6)) : 1);
      const t =
        Math.sin(a) * 0.5 * thick * (0.65 + 0.35 * Math.cos(a)) * mixed(1, skew ? 0.35 : 0.8, v);
      const turn = mixed(pitch[0], pitch[1], v);
      const [axial, around_] = [
        s * Math.cos(turn) - t * Math.sin(turn),
        s * Math.sin(turn) + t * Math.cos(turn),
      ];
      const at = angle + around_ / r + skew * v * v;
      return [mixed(along[0], along[1], v) + axial, Math.sin(at) * r, Math.cos(at) * r];
    },
  );
}

// ------------------------------------------------------------------------- What moves outside

/** Fore and aft blades of one screw turn against each other. */
function screws(rig: Rigging): void {
  const y = SCREWS[1]?.[1] ?? 0;
  for (const [name, side] of [
    ['port', -1],
    ['starboard', 1],
  ] as const)
    for (const [which, x, count, turn] of [
      ['fore', -20.36, 5, 1],
      ['aft', -20.72, 7, -1],
    ] as const)
      rig.limb(`${name}-${which}`, which === 'fore' && side > 0 ? 1 : 3, [x, y, 3 * side], (f) => {
        for (let i = 0; i < count; i++)
          vane(
            f,
            0xc79a58,
            (i / count) * Math.PI * 2,
            [0.2, SHROUD - 0.05],
            [0, 0],
            [0.3, which === 'fore' ? 0.5 : 0.36],
            [turn * side * 0.6, turn * side * 1.12],
            0.075,
            -turn * side * 0.55,
            0xd9b271,
          );
        f.turned(
          [brass, brass, brass],
          [0.2, -0.15, 0.262, -0.1, 0.262, 0.1, 0.2, 0.15],
          18,
          LYING,
        );
        for (let i = 0; i < count; i++) {
          const a = ((i + 0.5) / count) * Math.PI * 2;
          f.stud(steel, 0.03, {
            at: [0, Math.cos(a) * 0.258, Math.sin(a) * 0.258],
            turn: [a, 0, 0],
          });
        }
      });
}

/** A flat fin with a round nose: its outline is given by chord and place at its root and its tip. */
function fin(
  f: Slipway,
  tone: (v: number) => number,
  reach: number,
  root: Pair,
  tip: Pair,
  thick: number,
): void {
  // Along +Z from the pivot. Pairs are the leading and the trailing edge.
  f.sheet(
    (_u, v) => tone(v),
    16,
    6,
    (u, v) => {
      const a = u * Math.PI * 2;
      const [lead, trail] = [mixed(root[0], tip[0], v ** 1.4), mixed(root[1], tip[1], v)];
      const c = (Math.cos(a) + 1) / 2;
      return [
        mixed(trail, lead, c),
        Math.sin(a) * thick * (0.35 + 0.65 * c) * (1 - 0.45 * v),
        v * reach,
      ];
    },
  );
  for (const v of [1] as const) {
    f.sheet(tone(1), 16, 1, (u, w) => {
      const a = u * Math.PI * 2;
      const c = (Math.cos(a) + 1) / 2;
      const x = mixed(tip[1], tip[0], c);
      return [x, w ? 0 : Math.sin(a) * thick * (0.35 + 0.65 * c) * 0.55, reach * v];
    });
  }
}

function steering(rig: Rigging): void {
  rig.limb('rudder', 3, [-20.85, -0.95, 0], (f) => {
    f.within({ turn: [-Math.PI / 2, 0, 0], at: [0, -1.9, 0] }, () => {
      fin(
        f,
        (v) => (v > 0.86 ? accent : v > 0.8 ? seal : v < 0.1 ? seal : slate),
        3.75,
        [0.34, -1.05],
        [0.26, -0.72],
        0.13,
      );
    });
    f.sheet(slate, 16, 1, (u, v) => {
      const c = (Math.cos(u * Math.PI * 2) + 1) / 2;
      return [
        mixed(-1.05, 0.34, c),
        -1.9,
        v ? Math.sin(u * Math.PI * 2) * -0.13 * (0.35 + 0.65 * c) : 0,
      ];
    });
    for (const y of [-1.2, 0, 1.2]) f.block(steel, [0.2, 0.12, 0.3], { at: [0, y, 0] }, 0.04);
  });
  for (const [name, side] of [
    ['port', -1],
    ['starboard', 1],
  ] as const) {
    rig.limb(`plane-${name}`, 3, [-20.15, 0.15, 0.9 * side], (f) => {
      f.within({ scale: [1, 1, side] }, () => {
        fin(f, (v) => (v > 0.84 ? accent : slate), 1.02, [0.3, -1.25], [0.05, -1.2], 0.1);
        f.turned([steel, steel], [0.13, -0.05, 0.13, 0.06, 0, 0.07], 12, {
          turn: [Math.PI / 2, 0, 0],
          at: [0, 0, 0.02],
        });
      });
    });
    // Forward planes lie up against her side until she dives.
    const [x, turn] = [10.35, girth(-1.3)];
    const at = skin(x, turn, 0.06);
    rig.limb(`fin-${name}`, 3, [at[0], at[1], at[2] * side], (f) => {
      f.within({ scale: [1, 1, side] }, () => {
        fin(
          f,
          (v) => (v > 0.86 ? accent : v > 0.8 ? seal : v > 0.12 ? 0x45606d : slate),
          1.75,
          [0.72, -0.62],
          [0.16, -0.6],
          0.11,
        );
        f.rod(steel, [-0.5, 0, 0.02], [0.5, 0, 0.02], 0.1, 12);
      });
    });
  }
}
/** The slats in the mouths of the thrusters, and the blades behind them. */
function thrusters(rig: Rigging): void {
  for (const [i, [, y, along]] of THRUSTERS.entries()) {
    const end = i ? 'stern' : 'bow';
    const x = -along;
    const r = end === 'bow' ? 0.5 : 0.42;
    for (const [name, side] of [
      ['port', -1],
      ['starboard', 1],
    ] as const) {
      const lie = tunnel(x, y);
      const hub = new Vector3(0, -0.3, 0).applyMatrix4(lie);
      const turned = lie.clone().setPosition(0, 0, 0);
      rig.limb(`${end}-blades-${name}`, 3, [hub.x, hub.y, hub.z * side], (f) => {
        f.within({ scale: [1, 1, side] }, () =>
          f.on(turned, () => {
            for (let i = 0; i < 6; i++)
              f.within({ turn: [0, 0, Math.PI / 2] }, () => {
                vane(
                  f,
                  brass,
                  (i / 6) * Math.PI * 2,
                  [0.08, r - 0.03],
                  [0, 0],
                  [0.12, 0.22],
                  [0.7, 1],
                  0.04,
                  0.2,
                );
              });
            f.turned([seal, seal], [0.1, -0.1, 0.1, 0.08, 0, 0.13], 12);
          }),
        );
      });
      for (let i = 0; i < 5; i++) {
        const across = ((i - 2) / 5) * 2 * r;
        const half = Math.sqrt(Math.max(0.01, r * r - across * across)) - 0.02;
        const at = new Vector3(0, 0.03, across).applyMatrix4(lie);
        rig.limb(`${end}-slat-${name}-${String(i)}`, 3, [at.x, at.y, at.z * side], (f) => {
          f.within({ scale: [1, 1, side] }, () =>
            f.on(turned, () => {
              f.block(i === 2 ? accent : 0x4b6673, [half * 2, 0.03, (2 * r) / 5 + 0.012], {}, 0.01);
              f.rod(steel, [-half - 0.02, 0, 0], [half + 0.02, 0, 0], 0.014, 6);
            }),
          );
        });
      }
    }
  }
}

/** Masts, lamps that turn, and eyes that look about. */
function lookouts(rig: Rigging): void {
  const roof = SAIL.roof;
  rig.limb('mast', 2, [-2.5, roof, 0], (f) => {
    f.turned(
      [ivory, ivory, ivory, seal, seal],
      [0.115, -0.6, 0.115, 0.95, 0.1, 1.0, 0.12, 1.0, 0.12, 1.08, 0, 1.08],
      16,
    );
    f.rod(steel, [0, -0.6, 0.13], [0, 0.9, 0.13], 0.014, 6);
    for (const y of [0.3, 0.62])
      f.turned(accent, [0.118, y, 0.12, y + 0.01, 0.12, y + 0.05, 0.118, y + 0.06], 16);
    f.block(slate, [0.34, 0.05, 0.62], { at: [0, 0.99, 0] }, 0.02);
    for (const z of [-0.25, 0.25])
      f.turned([seal, seal, pale], [0.04, 0, 0.04, 0.05, 0.035, 0.12, 0, 0.14], 10, {
        at: [0.02, 1.01, z],
      });
    f.block(seal, [0.12, 0.12, 0.12], { at: [0.16, 0.82, 0] }, 0.03);
  });
  rig.limb(
    'radar',
    2,
    [-2.5, roof + 1.2, 0],
    (f) => {
      f.turned([seal, slate, slate], [0.07, -0.13, 0.07, -0.05, 0.1, -0.03, 0, 0.05], 14);
      f.block(pale, [0.14, 0.13, 1.45], { at: [0.03, 0.11, 0] }, 0.05);
      f.block(accent, [0.015, 0.05, 1.3], { at: [0.105, 0.11, 0] }, 0.005);
      f.block(slate, [0.16, 0.15, 0.2], { at: [0.03, 0.11, 0] }, 0.04);
    },
    'mast',
  );
  rig.limb('periscope', 2, [-3.15, roof, 0.5], (f) => {
    f.turned(
      [seal, seal, steel, steel, seal, seal, seal],
      [0, -1.12, 0.07, -1.1, 0.07, -1.0, 0.07, 0.62, 0.085, 0.64, 0.085, 0.86, 0.06, 0.92, 0, 0.93],
      12,
    );
    // Its lower end comes down into the sail, for whoever stands there.
    f.block(seal, [0.14, 0.16, 0.13], { at: [-0.05, -1.04, 0] }, 0.03);
    for (const z of [-1, 1]) {
      f.rod(steel, [-0.03, -1.05, z * 0.05], [-0.03, -1.07, z * 0.22], 0.012, 6);
      f.rod(accent, [-0.03, -1.065, z * 0.16], [-0.03, -1.075, z * 0.26], 0.02, 7);
    }
    f.turned([seal, 0x7fd6dc], [0.05, 0, 0.05, 0.05, 0, 0.055], 12, {
      at: [0.06, 0.75, 0],
      turn: [0, 0, -Math.PI / 2],
    });
  });
  const beam = HEADLAMPS[2] ?? [0, 4.2, 1.2];
  rig.limb('searchlight', 3, [-beam[2] - 0.12, beam[1], beam[0]], (f) => {
    f.block(slate, [0.14, 0.05, 0.62], { at: [0, -0.29, 0] }, 0.02);
    f.turned([seal, seal], [0.1, -0.4, 0.1, -0.28, 0, -0.28], 12);
    for (const z of [-0.3, 0.3]) f.block(slate, [0.11, 0.36, 0.045], { at: [0, -0.12, z] }, 0.018);
  });
  rig.limb(
    'searchlight-drum',
    3,
    [-beam[2] - 0.12, beam[1], beam[0]],
    (f) => {
      f.turned(
        [seal, ivory, ivory, accent, seal, 0xc8d0ca, 0xc8d0ca],
        [
          0, -0.32, 0.16, -0.27, 0.24, -0.12, 0.25, 0.14, 0.27, 0.15, 0.27, 0.2, 0.23, 0.2, 0.15,
          0.06, 0, 0.0,
        ],
        22,
        LYING,
      );
      f.rod(steel, [0, 0, -0.32], [0, 0, 0.32], 0.03, 8);
      for (let i = 0; i < 5; i++)
        f.block(
          seal,
          [0.012, 0.06, 0.24],
          { at: [-0.2 + i * 0.045, 0.245 - Math.abs(i - 4) * 0.012, 0] },
          0.004,
        );
    },
    'searchlight',
  );
  // Cameras in gimbals: under the chin, high on the sail and over the wake.
  for (const [i, [x, y, z, up]] of eyes.entries()) {
    rig.limb(`camera-${String(i)}`, 3, [x, y, z], (f) => {
      f.turned(
        [seal, slate, slate],
        up > 0
          ? [0.13, -0.02, 0.13, 0.05, 0.09, 0.1, 0, 0.1]
          : [0, -0.1, 0.09, -0.1, 0.13, -0.05, 0.13, 0.02],
        14,
      );
      f.block(slate, [0.09, 0.2, 0.05], { at: [0, 0.18 * up, 0.135] }, 0.015);
      f.block(slate, [0.09, 0.2, 0.05], { at: [0, 0.18 * up, -0.135] }, 0.015);
    });
    rig.limb(
      `camera-${String(i)}-eye`,
      3,
      [x, y + 0.24 * up, z],
      (f) => {
        f.turned(
          [seal, seal, ivory, ivory, accent, seal, 0x2f8f9a],
          [
            0, -0.14, 0.06, -0.12, 0.1, -0.04, 0.105, 0.05, 0.1, 0.09, 0.085, 0.13, 0.06, 0.12, 0,
            0.135,
          ],
          14,
          LYING,
        );
      },
      `camera-${String(i)}`,
    );
  }
}
/** Where the cameras hang, and which way up they stand. */
const eyes = [
  [11.6, skin(11.6, -Math.PI / 2)[1] - 0.02, 1.4, -1],
  [-5.0, sail.top + 0.02, 0.35, 1],
  [-17.6, 2.0, 0, 1],
] as const;

/** The windlass and the anchor, the wheel on deck, and the door of the sail. */
function hands(rig: Rigging): void {
  rig.limb('windlass', 3, [10.55, TOPSIDE + 0.36, 0], (f) => {
    f.rod(steel, [0, 0, -0.7], [0, 0, 0.7], 0.045, 10);
    f.within({ at: [0, 0, 0.26], turn: [Math.PI / 2, 0, 0] }, () => {
      f.turned(
        [accent, accent, seal, seal, seal, accent, accent],
        [
          0, -0.12, 0.24, -0.12, 0.24, -0.08, 0.15, -0.05, 0.15, 0.05, 0.24, 0.08, 0.24, 0.12, 0,
          0.12,
        ],
        18,
      );
      for (let i = 0; i < 6; i++)
        f.block(
          steel,
          [0.05, 0.1, 0.1],
          {
            at: [Math.cos(i * 1.047) * 0.16, 0, Math.sin(i * 1.047) * 0.16],
            turn: [0, -i * 1.047, 0],
          },
          0.015,
        );
    });
    f.within({ at: [0, 0, -0.18], turn: [Math.PI / 2, 0, 0] }, () =>
      f.turned(
        [slate, slate, 0xcfc6a8, slate, slate],
        [0, -0.16, 0.21, -0.16, 0.2, -0.12, 0.17, 0.12, 0.21, 0.16, 0, 0.16],
        18,
      ),
    );
    for (const z of [-0.68, 0.68])
      f.within({ at: [0, 0, z], turn: [Math.PI / 2, 0, 0] }, () =>
        f.turned(steel, [0, -0.09, 0.12, -0.09, 0.08, 0, 0.12, 0.09, 0, 0.09], 14),
      );
  });
  const [hz, hy, along] = HAWSE;
  // Hangs from its ring, with the flukes drawn up against her side.
  rig.limb('anchor', 3, [-along, hy, hz], anchor);
  rig.limb('wheel', 1, [-0.1, TOPSIDE + 1.0, 0], (f) => {
    wheel(f, 0.4);
  });
  rig.limb('door', 2, [sail.aft - 0.02, DECK, sail.door - 0.02], (f) => {
    const [w, h] = [2 * sail.door - 0.06, SAIL.door - 0.05];
    f.block(ivory, [0.07, h, w], { at: [0, h / 2 + 0.03, -w / 2] }, 0.03);
    f.block(accent, [0.075, 0.12, w - 0.02], { at: [0, 1.36, -w / 2] }, 0.02);
    f.within({ at: [0, 1.52, -w / 2], turn: [0, 0, Math.PI / 2] }, () =>
      f.turned([steel, steel, 0x2d6470], [0.19, -0.06, 0.2, 0.05, 0.14, 0.06, 0, 0.03], 20),
    );
    f.within({ at: [0, 1.52, -w / 2], turn: [0, 0, -Math.PI / 2] }, () =>
      f.turned([steel, steel, 0x6fb4bb], [0.19, -0.06, 0.2, 0.05, 0.14, 0.06, 0, 0.03], 20),
    );
    for (const out of [1, -1]) {
      f.pipe(
        steel,
        [
          -0.03 * out,
          1.02,
          -w + 0.12,
          -0.11 * out,
          1.02,
          -w + 0.12,
          -0.11 * out,
          1.02,
          -w + 0.4,
          -0.03 * out,
          1.02,
          -w + 0.4,
        ],
        0.017,
        7,
        0.04,
      );
      f.block(seal, [0.03, 0.5, w * 0.62], { at: [-0.035 * out, 0.42, -w / 2] }, 0.01);
    }
    for (const y of [0.35, 1.75])
      f.rod(steel, [-0.03, y - 0.09, 0.02], [-0.03, y + 0.09, 0.02], 0.035, 8);
  });
}
/** A ship's wheel in the plane across her, with a hub, spokes and a rim to hold. */
export function wheel(f: Slipway, r: number, spokes = 6): void {
  const rim = evenly(0, 1, 36)
    .slice(0, -1)
    .map((t): Knot => ({
      at: [0, Math.sin(t * Math.PI * 2) * r, Math.cos(t * Math.PI * 2) * r],
      up: [1, 0, 0],
    }));
  f.sweep((v) => (v < 0.03 || v > 0.97 ? accent : 0x8a5d38), rim, round(0.021, 8), true);
  f.sweep(
    brass,
    rim.map(({ at, up }) => ({ at: [at[0] + 0.02, at[1], at[2]], up })),
    box(0.014, 0.006),
    true,
  );
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2 + Math.PI / 2;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    f.rod(0x8a5d38, [0, s * 0.05, c * 0.05], [0, s * (r - 0.01), c * (r - 0.01)], 0.014, 6);
    f.rod(
      i ? 0x8a5d38 : accent,
      [0, s * (r + 0.01), c * (r + 0.01)],
      [0, s * (r + 0.12), c * (r + 0.12)],
      0.011,
      6,
      0.016,
    );
  }
  f.turned(
    [brass, brass, brass, brass],
    [0, -0.05, 0.07, -0.045, 0.075, 0.02, 0.04, 0.045, 0, 0.05],
    14,
    LYING,
  );
}
function anchor(f: Slipway): void {
  // Hung close under its pipe: +Y is out from her side here, and +Z is down along it.
  const [, y, along] = HAWSE;
  const iron = 0x5b6a72;
  f.on(mount(-along, roundAt(-along, y)).setPosition(0, 0, 0), () => {
    f.hoop(steel, 0.09, 0.026, 14, { at: [0, 0.12, -0.02], turn: [0, Math.PI / 2, 0] });
    f.beam(iron, [0, 0.12, 0.04], [0, 0.13, 0.78], 0.13, 0.1, [0, 1, 0]);
    f.block(iron, [0.66, 0.2, 0.2], { at: [0, 0.13, 0.84] }, 0.06);
    f.block(iron, [0.3, 0.26, 0.26], { at: [0, 0.13, 0.84] }, 0.07);
    for (const s of [-1, 1]) {
      f.beam(iron, [s * 0.27, 0.13, 0.84], [s * 0.3, 0.17, 0.42], 0.13, 0.11, [0, 1, 0]);
      f.sheet(accent, 6, 2, (u, v) => {
        // A spade with a point, thicker down its middle.
        const wide = [0.13, 0.15, 0][Math.round(v * 2)] ?? 0;
        const a = u * Math.PI * 2;
        return [
          s * (0.3 + 0.02 * v) + Math.cos(a) * wide,
          0.17 + Math.sin(a) * 0.045 * (1 - v * 0.7),
          0.46 - v * 0.46,
        ];
      });
    }
  });
}

/** Four leaves close the bottom of the bay. Each pair folds down and back against her. */
function bayDoors(rig: Rigging): void {
  const middle = (pool.fore + pool.aft) / 2;
  const long = pool.fore - pool.aft + 0.1;
  const y = -3.86;
  for (const [name, side] of [
    ['port', -1],
    ['starboard', 1],
  ] as const) {
    const w = pool.half / 2;
    rig.limb(`leaf-${name}`, 3, [middle, y, pool.half * side], (f) => {
      f.within({ scale: [1, 1, side] }, () => {
        leaf(f, long, w);
        f.block(seal, [long, 0.03, 0.16], { at: [0, 0.075, -w] }, 0.012);
      });
    });
    rig.limb(
      `fold-${name}`,
      3,
      [middle, y - 0.02, w * side],
      (f) => {
        f.within({ scale: [1, 1, side] }, () => {
          leaf(f, long, w);
          // It closes on a lip of rubber along the middle.
          f.block(seal, [long, 0.03, 0.12], { at: [0, 0.075, -w] }, 0.012);
          for (let i = 0; i < 18; i++)
            f.block(
              i % 2 ? accent : seal,
              [long / 18, 0.05, 0.1],
              { at: [-long / 2 + ((i + 0.5) * long) / 18, 0.03, 0.06 - w] },
              0.01,
            );
        });
      },
      `leaf-${name}`,
    );
  }
}
/** From its hinge, inward. */
function leaf(f: Slipway, long: number, w: number): void {
  f.block(slate, [long - 0.03, 0.09, w - 0.02], { at: [0, 0, -w / 2] }, 0.025);
  for (const x of [-0.42, -0.21, 0, 0.21, 0.42]) {
    f.block(deep, [0.13, 0.1, w - 0.12], { at: [x * long, 0.07, -w / 2] }, 0.03);
    f.block(0x45606d, [long * 0.18, 0.03, w - 0.3], { at: [x * long * 1.0, -0.05, -w / 2] }, 0.012);
  }
  for (const x of [-0.45, -0.15, 0.15, 0.45])
    f.rod(steel, [x * long - 0.16, 0.03, 0], [x * long + 0.16, 0.03, 0], 0.05, 9);
}

/** Lids over the tanks, which jump when the air goes out of them, and her colours aft. */
function lids(rig: Rigging): void {
  for (const [i, [x, y, z]] of VENTS.entries())
    rig.limb(`vent-${String(i)}`, 2, [x, y, z], (f) => {
      // They stand square to her side, wherever that is.
      const lie = mount(x, roundTo(x, Math.abs(z), 1)).setPosition(0, 0, 0);
      f.within({ scale: [1, 1, Math.sign(z)] }, () => {
        f.on(lie, () => {
          f.turned(
            [seal, accent, ivory, ivory, ivory],
            [0.1, -0.02, 0.1, 0.02, 0.15, 0.03, 0.16, 0.055, 0.12, 0.085, 0, 0.1],
            14,
          );
        });
      });
    });
  for (let i = 0; i < 5; i++) {
    const at: Triple = [-16.62 - i * 0.3, DECK + 1.36 - i * 0.02, 0];
    rig.limb(
      `colours-${String(i)}`,
      2,
      at,
      (f) => {
        for (const flip of [1, -1])
          f.within({ scale: [1, 1, flip] }, () =>
            f.sheet(
              (u, v) => (i === 4 && u > 0.5 ? tints.cloth : v > 0.33 && v < 0.67 ? pale : accent),
              2,
              3,
              (u, v) => [-0.3 * u, (v - 0.5) * (0.56 - (i + u) * 0.035), 0.004],
            ),
          );
      },
      i ? `colours-${String(i - 1)}` : null,
    );
  }
}
/** Along the foot of the deck: where the air goes out and the spray goes up. */
export const VENTS: readonly Triple[] = [7.0, 2.1, -6.1, -11.9].flatMap((x) =>
  [1, -1].map((side): Triple => {
    const z = CASING.half + 0.42;
    return [x, skin(x, roundTo(x, z, 1))[1] + 0.03, z * side];
  }),
);

export function riggingOutside(): Rigging {
  const rig = new Rigging();
  screws(rig);
  steering(rig);
  thrusters(rig);
  lookouts(rig);
  hands(rig);
  bayDoors(rig);
  lids(rig);
  return rig;
}

export function shellOutside(): Slipway {
  const f = new Slipway();
  plating(f);
  hoops(f);
  greatWindow(f);
  decking(f);
  rails(f);
  bayCover(f);
  deckGear(f);
  sailOutside(f);
  sailInside(f);
  bottom(f);
  fittings(f);
  tail(f);
  return f;
}

/** What drives her and what she sees with, bolted on when the shell is tight. */
export function worksOutside(): Slipway {
  const f = new Slipway();
  mouths(f);
  chin(f);
  outrigger(f, 1);
  outrigger(f, -1);
  return f;
}

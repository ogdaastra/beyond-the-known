import type { Quaternion } from 'three';
import { Matrix4, Vector3 } from 'three';
import type { SuitLook } from '../contracts';
import { bump, type Drawn, type Hold, type Skin, type Surface } from './skin';
import { clamp } from './springs';

/**
 * The hand in its glove, as one skin without joins. It is written down as flesh round bones: how
 * far any point is from the skin of the palm, of each finger and of the thumb, and those run into
 * one another as they do in a hand. The skin is then drawn where that distance is nothing.
 *
 * Millimetres from the middle of the palm of a left hand: fingers along -Z, thumb up along +Y, and
 * the palm faces +X.
 */
export interface Ray {
  /** Where its first joint is. */
  readonly at: readonly [number, number, number];
  /** Its three bones. */
  readonly long: readonly [number, number, number];
  /** Its frame while the skin is drawn: along -z, and bending towards +x. */
  readonly turn: Quaternion;
  readonly first: number;
  /** How stout it is beside an index finger. */
  readonly stout: number;
}
export interface Bones {
  /** What carries the wrist and the sleeve at that height. */
  readonly behind: (z: number) => Hold;
  readonly rays: readonly Ray[];
  /** The glove ends here, inside the cuff. */
  readonly cuff: number;
}

/** Half the width of a finger, and its depth on the back and on the inside. */
type Section = readonly [at: number, wide: number, back: number, inside: number];
/** Along an index finger. The first figure counts bones, so that 1 is the middle joint. */
const finger: readonly Section[] = [
  [-0.4, 8.6, 9, 8.4],
  [0, 9.4, 10, 9.4],
  [0.32, 8.8, 8.9, 9.2],
  [0.62, 8, 7.9, 8.4],
  [0.84, 8.05, 8, 7.5],
  [1, 8.55, 9.2, 7],
  [1.18, 7.95, 7.9, 7.4],
  [1.5, 7.4, 7.1, 7.7],
  [1.82, 7.1, 6.8, 6.5],
  [2, 7.25, 7.4, 6.1],
  [2.25, 6.9, 6.3, 6.9],
  [2.55, 6.6, 5.6, 7],
  [3, 6.1, 5, 6.2],
];
/** The thumb: the ball of it, its two joints, and the broad pad at the end. */
const thumb: readonly Section[] = [
  [-0.2, 12, 11, 12],
  [0.15, 14.5, 12, 15],
  [0.5, 13.2, 11, 14],
  [0.82, 10.6, 9.8, 10.8],
  [1, 10.4, 10.2, 9.8],
  [1.25, 9.3, 9, 9.2],
  [1.55, 8.9, 8.4, 9],
  [1.85, 9.1, 8.2, 8],
  [2, 9.4, 8.4, 7.8],
  [2.35, 9.2, 7, 8.3],
  [2.65, 8.4, 6, 7.9],
  [3, 7.2, 5.2, 6.6],
];
/** The rest of the hand: half its thickness and width, and where its middle lies. */
const sections: readonly (readonly [z: number, rx: number, ry: number, x: number, y: number])[] = [
  [130, 27.8, 33.4, 0, 0],
  [107, 27.2, 33, 0, 0],
  [91, 25.8, 32, 0, 0],
  [75, 24.2, 30.8, 0, 0],
  [62, 23, 30.2, 0, 0],
  [50, 22, 31, -0.2, 0],
  [36, 21.2, 34, -0.8, 0],
  [20, 20, 37.4, -1.6, 0.5],
  [3, 18.4, 39.4, -2.4, 1],
  [-13, 16.8, 40, -3, 1.6],
  [-27, 15, 40, -3.6, 2],
  [-39, 13.2, 39.4, -3.4, 2],
  [-52, 11, 38.4, -2.6, 2],
  [-66, 9.4, 37, -1.6, 2],
];
/** How far the flesh between the fingers goes past their first joints. */
const WEB = 19;

/** Two shapes that run into each other, over about that many millimetres. */
function joined(a: number, b: number, soft: number): number {
  const h = Math.max(soft - Math.abs(a - b), 0) / soft;
  return Math.min(a, b) - h * h * h * soft * (1 / 6);
}
const ease = (from: number, to: number, x: number) => {
  const t = clamp((x - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Rows of figures, and whatever lies between them without a corner at any. Worked out beforehand. */
class Rows {
  private readonly wide: number;
  private readonly low: number;
  private readonly step: number;
  private readonly values: Float64Array;
  /** The first figure in each row says where it is. They go up or down. */
  constructor(rows: readonly (readonly number[])[], many = 240) {
    const up = [...rows].sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0));
    const at = (i: number) => up[i]?.[0] ?? 0;
    this.wide = (rows[0]?.length ?? 1) - 1;
    this.low = at(0);
    this.step = (at(up.length - 1) - this.low) / many;
    this.values = new Float64Array((many + 1) * this.wide);
    for (let n = 0, i = 1; n <= many; n++) {
      const x = this.low + n * this.step;
      while (i < up.length - 1 && x > at(i)) i++;
      const long = at(i) - at(i - 1);
      const t = clamp((x - at(i - 1)) / long, 0, 1);
      const [t2, t3] = [t * t, t * t * t];
      for (let k = 1; k <= this.wide; k++) {
        const y = (row: number) => up[row]?.[k] ?? 0;
        const slope = (a: number, b: number) =>
          a < 0 || b >= up.length ? 0 : ((y(b) - y(a)) / (at(b) - at(a))) * long;
        this.values[n * this.wide + k - 1] =
          (2 * t3 - 3 * t2 + 1) * y(i - 1) +
          (t3 - 2 * t2 + t) * slope(i - 2, i) +
          (3 * t2 - 2 * t3) * y(i) +
          (t3 - t2) * slope(i - 1, i + 1);
      }
    }
  }
  read(at: number, out: number[]): void {
    const { wide, values } = this;
    const x = clamp((at - this.low) / this.step, 0, values.length / wide - 1.001);
    const n = Math.floor(x);
    for (let k = 0; k < wide; k++) {
      const a = values[n * wide + k] ?? 0;
      out[k] = a + ((values[(n + 1) * wide + k] ?? 0) - a) * (x - n);
    }
  }
}
const [palm, fingerRows, thumbRows] = [new Rows(sections), new Rows(finger), new Rows(thumb)];
/** About how far a point is from an ellipsoid round the middle. */
function ellipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number): number {
  const near = Math.hypot(x / rx, y / ry, z / rz);
  if (near < 1e-6) return -Math.min(rx, ry);
  return (near * (near - 1)) / Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
}

interface Made {
  readonly ray: Ray;
  readonly from: Matrix4;
  readonly into: Matrix4;
  /** Where its joints and its tip are, along it. */
  readonly ends: readonly [number, number, number];
  readonly rows: Rows;
  readonly soft: number;
}

/** The flesh of one hand. */
class Flesh {
  readonly parts: readonly Made[];
  private readonly out = [0, 0, 0, 0];
  private readonly p = new Vector3();
  private readonly fronts: Rows;

  constructor(readonly bones: Bones) {
    this.parts = bones.rays.map((ray, i) => {
      const [a, b, c] = ray.long;
      const from = new Matrix4().compose(new Vector3(...ray.at), ray.turn, new Vector3(1, 1, 1));
      const isThumb = i === bones.rays.length - 1;
      return {
        ...{ ray, from, into: from.clone().invert(), ends: [a, a + b, a + b + c] as const },
        ...{ rows: isThumb ? thumbRows : fingerRows, soft: isThumb ? 15 : 5 },
      };
    });
    const fronts = bones.rays.slice(0, -1).map(({ at }) => [at[1], at[2] - WEB]);
    const [first, last] = [fronts[0] ?? [0, 0], fronts.at(-1) ?? [0, 0]];
    this.fronts = new Rows([
      [(first[0] ?? 0) + 14, (first[1] ?? 0) + 8],
      ...fronts,
      [(last[0] ?? 0) - 14, (last[1] ?? 0) + 8],
    ]);
  }

  /** How many bones along a finger that is. */
  private bone({ ends }: Made, s: number): number {
    const [a, b, c] = ends;
    return s < a ? s / a : s < b ? 1 + (s - a) / (b - a) : 2 + (s - b) / (c - b);
  }

  /** How far a point in the frame of a finger is from its skin. */
  digit(part: Made, x: number, y: number, z: number): number {
    const s = -z;
    const { ends, rows, ray } = part;
    // The end is round, and longer than it is wide.
    const cap = 8.5 * ray.stout;
    const top = ends[2] - cap;
    const low = -0.2 * ends[0];
    const { out } = this;
    rows.read(this.bone(part, clamp(s, low, top)), out);
    const [wide = 1, back = 1, inside = 1] = out;
    const deep = (x < 0 ? back : inside) * ray.stout;
    const along = s > top ? s - top : s < low ? low - s : 0;
    return ellipsoid(x, y, along, deep, wide * ray.stout, s > top ? cap : 10);
  }

  hand(x: number, y: number, z: number): number {
    const { out, fronts } = this;
    palm.read(z, out);
    const [rx = 1, ry = 1, cx = 0, cy = 0] = out;
    const [px, py] = [x - cx, y - cy];
    let d = ellipsoid(px, py, 0, rx, ry, 1);
    const a = Math.atan2(py / ry, px / rx);
    const round = (to: number, wide: number) =>
      bump(Math.atan2(Math.sin(a - to), Math.cos(a - to)), wide);
    /** Something under the skin there, or a hollow in it. */
    const lump = (high: number, at: number, long: number, to: number, wide: number) => {
      if (Math.abs(z - at) < 2.5 * long) d -= high * bump(z - at, long) * round(to, wide);
    };
    // The two bones of the wrist.
    lump(1.8, 68, 13, -2.45, 0.55);
    lump(1.4, 62, 15, 1.9, 0.55);
    // The edge of the hand, and the hollow of the palm.
    lump(4.5, 14, 30, -0.8, 0.55);
    lump(-3, -6, 22, 0.1, 0.42);
    // The flesh in front of the first joints, on the inside.
    lump(1.6, -42, 10, 0, 0.8);
    fronts.read(y, out);
    // It ends in a round edge between the fingers.
    return -joined(-d, z - (out[0] ?? 0), 14);
  }

  /** How far a point is from the skin, below nothing inside it. */
  at(x: number, y: number, z: number): number {
    const body = z < -90 ? 99 : this.hand(x, y, z);
    let d = body;
    if (z > 45) return d;
    for (const part of this.parts) {
      const { p } = this;
      p.set(x, y, z).applyMatrix4(part.into);
      if (-p.z < -26 || -p.z > part.ends[2] + 14) continue;
      // Most of them are too far away to matter.
      if (Math.hypot(p.x, p.y) - 17 > d + part.soft) continue;
      d = Math.min(d, joined(body, this.digit(part, p.x, p.y, p.z), part.soft));
    }
    return d;
  }

  /** How much of a point belongs to each finger, and the rest of it to the hand. */
  shares(at: Vector3, out: number[]): void {
    const { p, parts } = this;
    let sum = 0;
    const near = parts.map((part) => {
      p.copy(at).applyMatrix4(part.into);
      const one = Math.exp(-Math.max(0, this.digit(part, p.x, p.y, p.z)) / 3);
      sum += one;
      return one;
    });
    for (const [i, part] of parts.entries()) {
      p.copy(at).applyMatrix4(part.into);
      const isThumb = i === parts.length - 1;
      const along = isThumb ? ease(-8, 34, -p.z) : ease(-11, 13, -p.z);
      out[i] = sum > 1e-9 ? ((near[i] ?? 0) / Math.max(sum, 0.25)) * along : 0;
    }
  }

  /** The bones that carry a point of the skin. */
  hold(at: Vector3): Hold {
    const shares: number[] = [];
    this.shares(at, shares);
    const all = new Map<number, number>();
    const add = (bone: number, share: number) => {
      if (share > 0) all.set(bone, (all.get(bone) ?? 0) + share);
    };
    let left = 1;
    for (const [i, { into, ray, ends }] of this.parts.entries()) {
      const share = shares[i] ?? 0;
      if (share < 0.004) continue;
      left -= share;
      const s = -this.p.copy(at).applyMatrix4(into).z;
      const second = ease(ends[0] - 8, ends[0] + 8, s);
      const third = ease(ends[1] - 6.5, ends[1] + 6.5, s);
      add(ray.first, share * (1 - second));
      add(ray.first + 1, share * second * (1 - third));
      add(ray.first + 2, share * third);
    }
    for (const [bone, share] of this.bones.behind(at.z)) add(bone, share * Math.max(0, left));
    const most = [...all].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = most.reduce((n, [, share]) => n + share, 0);
    return most.map(([bone, share]) => [bone, share / sum] as const);
  }

  /** How far a point is on the inside of the hand: below nothing it is on the back of it. */
  inside(at: Vector3): number {
    const shares: number[] = [];
    this.shares(at, shares);
    palm.read(at.z, this.out);
    let sum = 0;
    let left = 1;
    // It runs out to a point on the inside of the wrist.
    const bare = at.x - (this.out[2] ?? 0) - 1.5 - 30 * ease(14, 92, at.z) ** 1.4;
    for (const [i, { into, ends, ray }] of this.parts.entries()) {
      const share = shares[i] ?? 0;
      left -= share;
      const { p } = this;
      p.copy(at).applyMatrix4(into);
      // The rubber comes up over the end of each finger.
      const end = ease(ends[2] - 13 * ray.stout, ends[2], -p.z);
      sum += share * (p.x - 1.2 + 6.5 * end);
    }
    return sum + left * bare;
  }
}

/** The panel on the back of the hand: its middle, and half its width there, in radians. */
export const PANEL = { middle: -Math.PI + 0.06, end: -25, round: 22 } as const;
const reach = (z: number) => 0.44 + 0.42 * ease(92, 8, z);
const panelHalf = (z: number) => {
  const t = clamp((z - PANEL.end) / PANEL.round, 0, 1);
  return reach(z) * Math.sqrt(1 - (1 - t) ** 2);
};

/** How far apart the corners of the skin are, for whoever looks at their own hand. */
const CLOSE = 3.5;
/** Along the hand: close together in the fingers, and wider towards the wrist, which is smooth. */
function* rows(from: number, to: number, cell: number): Generator<number> {
  const wide = cell / CLOSE;
  for (let z = from; z < to; z += z < -45 ? cell : (z < 20 ? 4.6 : 8) * wide) yield z;
  yield to;
}

/** Draw the skin where the flesh ends: one corner in every cube that it goes through. */
function draw(flesh: Flesh, cell: number): Drawn {
  const low = [-34, -58, -160] as const;
  const along = [...rows(low[2], flesh.bones.cuff, cell)];
  const size = [
    Math.ceil((66 - low[0]) / cell),
    Math.ceil((98 - low[1]) / cell),
    along.length - 1,
  ] as const;
  const [nx, ny, nz] = [size[0] + 1, size[1] + 1, size[2] + 1];
  const index = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const place = (axis: 0 | 1 | 2, n: number) =>
    axis === 2 ? (along[n] ?? 0) : low[axis] + n * cell;
  const field = new Float32Array(nx * ny * nz).fill(99);
  // First in large blocks, to leave out whatever is far from the skin.
  const block = 4;
  for (let k = 0; k < nz; k += block)
    for (let j = 0; j < ny; j += block)
      for (let i = 0; i < nx; i += block) {
        const half = ((block - 1) / 2) * cell;
        const [z0, z1] = [place(2, k), place(2, Math.min(size[2], k + block - 1))];
        const far = flesh.at(place(0, i) + half, place(1, j) + half, (z0 + z1) / 2);
        const skip = Math.abs(far) > (half + cell + (z1 - z0) / 2) * 1.2;
        for (let c = k; c < Math.min(nz, k + block); c++)
          for (let b = j; b < Math.min(ny, j + block); b++)
            for (let a = i; a < Math.min(nx, i + block); a++)
              field[index(a, b, c)] = skip ? far : flesh.at(place(0, a), place(1, b), place(2, c));
      }

  const points: Vector3[] = [];
  const cells = new Int32Array(nx * ny * nz).fill(-1);
  const value = (i: number, j: number, k: number) => field[index(i, j, k)] ?? 99;
  for (let k = 0; k < size[2]; k++)
    for (let j = 0; j < size[1]; j++)
      for (let i = 0; i < size[0]; i++) {
        let many = 0;
        const at = new Vector3();
        for (let e = 0; e < 12; e++) {
          const axis = (e >> 2) as 0 | 1 | 2;
          const [u, v] = [e & 1, (e >> 1) & 1];
          const from: [number, number, number] =
            axis === 0 ? [0, u, v] : axis === 1 ? [u, 0, v] : [u, v, 0];
          const to: [number, number, number] = [...from];
          to[axis] = 1;
          const a = value(i + from[0], j + from[1], k + from[2]);
          const b = value(i + to[0], j + to[1], k + to[2]);
          if (a < 0 === b < 0) continue;
          const t = a / (a - b);
          at.x += from[0] + (to[0] - from[0]) * t;
          at.y += from[1] + (to[1] - from[1]) * t;
          at.z += from[2] + (to[2] - from[2]) * t;
          many++;
        }
        if (!many) continue;
        at.divideScalar(many);
        cells[index(i, j, k)] = points.length;
        points.push(
          new Vector3(
            place(0, i) + at.x * cell,
            place(1, j) + at.y * cell,
            place(2, k) + at.z * (place(2, k + 1) - place(2, k)),
          ),
        );
      }
  const triangles: [number, number, number][] = [];
  const quad = (a: number, b: number, c: number, d: number, turned: boolean) => {
    if (Math.min(a, b, c, d) < 0) return;
    const [p, q, r, s] = [points[a], points[b], points[c], points[d]];
    if (!p || !q || !r || !s) return;
    const across = p.distanceTo(r) <= q.distanceTo(s);
    const two: [number, number, number][] = across
      ? [
          [a, b, c],
          [a, c, d],
        ]
      : [
          [a, b, d],
          [b, c, d],
        ];
    for (const [x, y, z] of two) triangles.push(turned ? [x, z, y] : [x, y, z]);
  };
  const at = (i: number, j: number, k: number) => cells[index(i, j, k)] ?? -1;
  for (let k = 1; k < size[2]; k++)
    for (let j = 1; j < size[1]; j++)
      for (let i = 1; i < size[0]; i++) {
        const a = value(i, j, k) < 0;
        if (a !== value(i + 1, j, k) < 0)
          quad(at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k), !a);
        if (a !== value(i, j + 1, k) < 0)
          quad(at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1), !a);
        if (a !== value(i, j, k + 1) < 0)
          quad(at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k), !a);
      }

  // Even out the squares a little, and put every corner exactly on the skin.
  const slope = (p: Vector3, out: Vector3) => {
    const e = 0.4;
    return out
      .set(
        flesh.at(p.x + e, p.y, p.z) - flesh.at(p.x - e, p.y, p.z),
        flesh.at(p.x, p.y + e, p.z) - flesh.at(p.x, p.y - e, p.z),
        flesh.at(p.x, p.y, p.z + e) - flesh.at(p.x, p.y, p.z - e),
      )
      .divideScalar(2 * e);
  };
  const way = new Vector3();
  const settle = (p: Vector3) => {
    const e = 0.4;
    const here = flesh.at(p.x, p.y, p.z);
    way
      .set(flesh.at(p.x + e, p.y, p.z), flesh.at(p.x, p.y + e, p.z), flesh.at(p.x, p.y, p.z + e))
      .addScalar(-here)
      .divideScalar(e);
    p.addScaledVector(way, -clamp(here / Math.max(0.2, way.lengthSq()), -2, 2));
  };
  const beside = points.map(() => new Vector3());
  const count = new Uint16Array(points.length);
  const edge = new Map<number, number>();
  for (const t of triangles)
    for (let e = 0; e < 3; e++) {
      const [a, b] = [t[e] ?? 0, t[(e + 1) % 3] ?? 0];
      const key = Math.min(a, b) * points.length + Math.max(a, b);
      edge.set(key, (edge.get(key) ?? 0) + 1);
    }
  const rim = new Set<number>();
  for (const [key, n] of edge)
    if (n === 1) rim.add(Math.floor(key / points.length)).add(key % points.length);
  for (let turn = 0; turn < 2; turn++) {
    for (const one of beside) one.set(0, 0, 0);
    count.fill(0);
    for (const t of triangles)
      for (let e = 0; e < 3; e++) {
        const [a, b] = [t[e] ?? 0, t[(e + 1) % 3] ?? 0];
        const [p, q] = [points[a], points[b]];
        if (!p || !q) continue;
        beside[a]?.add(q);
        count[a] = (count[a] ?? 0) + 1;
      }
    for (const [i, p] of points.entries()) {
      const many = count[i] ?? 0;
      if (many && !rim.has(i)) p.lerp(beside[i]?.divideScalar(many) ?? p, 0.5);
      settle(p);
    }
  }

  // Cut it cleanly along the lines where the glove changes colour.
  const lines = [
    (p: Vector3) => {
      palm.read(p.z, out);
      const [, , cx = 0, cy = 0] = out;
      const a = Math.atan2(p.y - cy, p.x - cx) - PANEL.middle;
      const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      return p.z < PANEL.end ? -1 : (panelHalf(p.z) - off) * 30;
    },
    (p: Vector3) => flesh.inside(p),
  ];
  const out: number[] = [];
  let faces: (readonly [number, number, number, number])[] = triangles.map((t) => [...t, 0]);
  for (const [n, line] of lines.entries()) {
    const side = points.map(line);
    const cuts = new Map<number, number>();
    const cut = (a: number, b: number): number => {
      const key = Math.min(a, b) * 1e6 + Math.max(a, b);
      const old = cuts.get(key);
      if (old !== undefined) return old;
      const [p, q] = [points[a], points[b]];
      const [f, g] = [side[a] ?? 0, side[b] ?? 0];
      if (!p || !q) return a;
      let t = f / (f - g);
      const made = p.clone().lerp(q, t);
      // The line can bend on its way across.
      for (let [i, from, to] = [0, 0, 1]; i < 5; i++) {
        if (line(made) > 0 === f > 0) from = t;
        else to = t;
        t = (from + to) / 2;
        made.lerpVectors(p, q, t);
      }
      // Not a sliver, where a corner is as good as on the line.
      if (t < 0.1) return a;
      if (t > 0.9) return b;
      settle(made);
      cuts.set(key, points.push(made) - 1);
      side.push(0);
      return points.length - 1;
    };
    faces = faces.flatMap((face) => {
      const [a, b, c, colour] = face;
      const over = [a, b, c].map((i) => (side[i] ?? 0) > 0);
      const many = over.filter(Boolean).length;
      if (!many || colour) return [face];
      if (many === 3) return [[a, b, c, n + 1] as const];
      // One corner is by itself on its side of the line.
      const alone = over.findIndex((one) => one === (many === 1));
      const [p = 0, q = 0, r = 0] = [0, 1, 2].map((i) => [a, b, c][(alone + i) % 3] ?? 0);
      const [near, far] = [cut(p, q), cut(p, r)];
      const [own, other] = many === 1 ? [n + 1, colour] : [colour, n + 1];
      return (
        [
          [p, near, far, own],
          [near, q, r, other],
          [near, r, far, other],
        ] as const
      ).filter(([x, y, z]) => x !== y && y !== z && z !== x);
    });
  }
  return {
    ...{ points, faces },
    normals: points.map((p) => slope(p, new Vector3()).normalize()),
    holds: points.map((p) => flesh.hold(p)),
  };
}

export interface Glove {
  /** The skin of the hand and wrist, and of each finger along its own bones, for what lies on it. */
  readonly hand: Surface;
  readonly fingers: readonly Surface[];
}

const made = new Map<number, { readonly flesh: Flesh; readonly mesh: Drawn }>();

/**
 * Every hand has one shape, whatever the colours are, so it is only worked out once. `cell` is how
 * far apart its corners are, in millimetres: more for a hand that is only seen from some way off.
 */
export function glove(skin: Skin, bones: Bones, look: SuitLook, cell = CLOSE): Glove {
  let one = made.get(cell);
  if (!one) {
    const flesh = new Flesh(bones);
    made.set(cell, (one = { flesh, mesh: draw(flesh, cell) }));
  }
  const { flesh, mesh } = one;
  skin.mesh(mesh, [look.neoprene, look.panel, look.rubber]);

  /** The point of the skin at that angle round a line. */
  const cast = (
    far: (x: number, y: number, z: number) => number,
    middle: (z: number) => readonly [number, number],
    /** Outside of it, and not yet at the next finger. */
    start: number,
  ): Surface['at'] => {
    return (z, angle, up, point) => {
      const [cx, cy] = middle(z);
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      let out = start;
      for (let i = 0; i < 40; i++) {
        const left = far(cx + c * out, cy + s * out, z);
        out -= left * 0.8;
        if (Math.abs(left) < 0.02) break;
      }
      return point.set(cx + c * (out + up), cy + s * (out + up), z);
    };
  };
  const row: number[] = [];
  const spot = new Vector3();
  const hand: Surface = {
    place: new Matrix4(),
    at: cast(
      (x, y, z) => flesh.hand(x, y, z),
      (z) => {
        palm.read(z, row);
        return [row[2] ?? 0, row[3] ?? 0];
      },
      60,
    ),
    hold: (z) => flesh.hold(spot.set(-20, 2, z)),
  };
  const fingers = flesh.parts.map((part): Surface => {
    const { from, ray } = part;
    const [x, y, z] = ray.at;
    return {
      place: new Matrix4().compose(
        new Vector3(x, y, z).divideScalar(1000),
        ray.turn,
        new Vector3(1, 1, 1),
      ),
      at: cast(
        (px, py, pz) => {
          spot.set(px, py, pz).applyMatrix4(from);
          return flesh.at(spot.x, spot.y, spot.z);
        },
        () => [0, 0],
        24,
      ),
      hold: (s) => flesh.hold(spot.set(-8, 0, s).applyMatrix4(from)),
    };
  });
  // The seam round the panel on the back of the hand.
  const top = bones.cuff;
  const bend = PANEL.end + PANEL.round;
  skin.cord(hand, {
    path: (t) => {
      const way = 2 * t - 1;
      const [far, end] = [Math.abs(way), 0.34];
      const z =
        far > end
          ? bend + ((far - end) / (1 - end)) * (top - bend)
          : bend - PANEL.round * Math.cos((far / end) * (Math.PI / 2));
      const half = far > end ? reach(z) : reach(z) * Math.sin((far / end) * (Math.PI / 2));
      return [z, PANEL.middle + Math.sign(way) * half];
    },
    ...{ steps: cell > CLOSE ? 22 : 60, wide: 1.5, high: 1.3, tint: look.pipe },
  });
  return { hand, fingers };
}

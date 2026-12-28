import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';

export type Triple = readonly [number, number, number];
/** Colour, how far this point gives in the wind (0 to 1), and how much light it makes. */
export type Paint = readonly [tint: number, give?: number, glow?: number];

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (n: number, low = 0, high = 1) => Math.min(high, Math.max(low, n));
export function smooth(n: number, from: number, to: number): number {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** Two packed colours, blended in the space they were picked in. */
export function blend(a: number, b: number, t: number): number {
  const k = clamp(t);
  const part = (shift: number) =>
    Math.round(mix((a >> shift) & 255, (b >> shift) & 255, k)) << shift;
  return part(16) | part(8) | part(0);
}

/** The same numbers every time for the same seed. */
export function dice(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Turned {
  readonly at?: Triple;
  readonly lobes?: number;
  readonly depth?: number;
  readonly turn?: number;
  /** Leans the whole piece: how far x and z travel for every unit of height. */
  readonly lean?: readonly [number, number];
  /** Bends it: how far x and z are out of line at this height, on top of the lean. */
  readonly bend?: (y: number) => readonly [number, number];
}

/** Builds one plant or stone in a single geometry, with its foot at the origin and +Y up. */
export class Growth {
  private readonly points: number[] = [];
  private readonly tints: number[] = [];
  private readonly living: number[] = [];
  private readonly faces: number[] = [];
  private readonly colour = new Color();

  point(x: number, y: number, z: number, [tint, give = 0, glow = 0]: Paint): number {
    this.points.push(x, y, z);
    this.colour.setHex(tint);
    this.tints.push(this.colour.r, this.colour.g, this.colour.b);
    this.living.push(give, glow);
    return this.points.length / 3 - 1;
  }

  face(a: number, b: number, c: number): void {
    this.faces.push(a, b, c);
  }

  /**
   * A leaf along a line of points. `side` is the way across it. `fold` lifts the middle of it, as
   * a share of its width, so that it catches light on one half and not on the other.
   */
  leaf(
    spine: readonly Triple[],
    [sx, sy, sz]: Triple,
    width: (along: number) => number,
    skin: (along: number, edge: number) => Paint,
    fold = 0.3,
  ): this {
    const last = spine.length - 1;
    let before = -1;
    spine.forEach(([x, y, z], n) => {
      const t = n / last;
      const half = width(t) / 2;
      if (n === last && half < 1e-3) {
        const tip = this.point(x, y, z, skin(1, 0));
        this.face(before, before + 1, tip);
        this.face(before + 1, before + 2, tip);
        return;
      }
      const a = spine[Math.max(0, n - 1)] ?? [x, y, z];
      const b = spine[Math.min(last, n + 1)] ?? [x, y, z];
      // Up from the leaf is square to both its run and its width.
      const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const [ux, uy, uz] = [sy * dz - sz * dy, sz * dx - sx * dz, sx * dy - sy * dx];
      const long = Math.max(1e-6, Math.hypot(ux, uy, uz));
      const lift = (fold * half) / long;
      const first = this.points.length / 3;
      for (const edge of [-1, 0, 1]) {
        const up = edge === 0 ? lift : 0;
        this.point(
          x + sx * half * edge + ux * up,
          y + sy * half * edge + uy * up,
          z + sz * half * edge + uz * up,
          skin(t, edge),
        );
      }
      if (before >= 0)
        for (const k of [0, 1]) {
          this.face(before + k, before + k + 1, first + k);
          this.face(first + k, before + k + 1, first + k + 1);
        }
      before = first;
    });
    return this;
  }

  /** A flat strip two points wide, for what is only seen from far off. */
  strip(
    spine: readonly Triple[],
    [sx, sy, sz]: Triple,
    width: (along: number) => number,
    skin: (along: number) => Paint,
  ): this {
    const last = spine.length - 1;
    let before = -1;
    spine.forEach(([x, y, z], n) => {
      const t = n / last;
      const half = width(t) / 2;
      if (n === last && half < 1e-3) {
        this.face(before, before + 1, this.point(x, y, z, skin(1)));
        return;
      }
      const first = this.points.length / 3;
      for (const edge of [-1, 1])
        this.point(x + sx * half * edge, y + sy * half * edge, z + sz * half * edge, skin(t));
      if (before >= 0) {
        this.face(before, before + 1, first);
        this.face(first, before + 1, first + 1);
      }
      before = first;
    });
    return this;
  }

  /** A round stem along a line of points. A `closed` one comes together in the last of them. */
  stem(
    spine: readonly Triple[],
    half: (along: number) => number,
    sides: number,
    skin: (along: number, around: number) => Paint,
    closed = false,
  ): this {
    const last = spine.length - 1;
    let before = -1;
    spine.forEach((at, n) => {
      const t = n / last;
      if (closed && n === last) {
        const tip = this.point(at[0], at[1], at[2], skin(1, 0.5));
        for (let i = 0; i < sides; i++) this.face(before + i, before + ((i + 1) % sides), tip);
        return;
      }
      const a = spine[Math.max(0, n - 1)] ?? at;
      const b = spine[Math.min(last, n + 1)] ?? at;
      const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const long = Math.max(1e-6, Math.hypot(dx, dy, dz));
      const [wx, wy, wz] = [dx / long, dy / long, dz / long];
      const upright = Math.abs(wx) < 0.8;
      const [ax, ay, az] = upright ? [0, wz, -wy] : [-wz, 0, wx];
      const wide = Math.max(1e-6, Math.hypot(ax, ay, az));
      const [ux, uy, uz] = [ax / wide, ay / wide, az / wide];
      const [vx, vy, vz] = [wy * uz - wz * uy, wz * ux - wx * uz, wx * uy - wy * ux];
      const first = this.points.length / 3;
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2;
        const [c, d] = [Math.cos(angle) * half(t), Math.sin(angle) * half(t)];
        this.point(
          at[0] + ux * c + vx * d,
          at[1] + uy * c + vy * d,
          at[2] + uz * c + vz * d,
          skin(t, i / sides),
        );
      }
      if (before >= 0)
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          this.faces.push(before + i, first + j, first + i);
          this.faces.push(before + i, before + j, first + j);
        }
      before = first;
    });
    return this;
  }

  /** A body turned about an upright axis, from its top down. */
  turned(
    profile: readonly (readonly [y: number, half: number])[],
    sides: number,
    skin: (step: number, around: number) => Paint,
    { at = [0, 0, 0], lobes = 0, depth = 0, turn = 0, lean = [0, 0], bend }: Turned = {},
  ): this {
    let before = -1;
    profile.forEach(([y, half], n) => {
      const first = this.points.length / 3;
      const [ox, oz] = bend?.(y) ?? [0, 0];
      for (let i = 0; i < sides; i++) {
        const angle = turn + (i / sides) * Math.PI * 2;
        const wide = Math.max(
          1e-4,
          half * (1 + depth * Math.cos(lobes * angle) + 0.4 * depth * Math.sin(2 * angle + 1)),
        );
        this.point(
          at[0] + Math.cos(angle) * wide + lean[0] * y + ox,
          at[1] + y,
          at[2] + Math.sin(angle) * wide + lean[1] * y + oz,
          skin(n / (profile.length - 1), i / sides),
        );
      }
      if (before >= 0)
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          this.faces.push(before + i, first + j, first + i, before + i, before + j, first + j);
        }
      before = first;
    });
    return this;
  }

  /** A small round thing on the ground, with nothing under it. Thousands of these can be seen at once. */
  bead(
    [x, y, z]: Triple,
    half: number,
    high: number,
    sides: number,
    skin: (down: number, around: number) => Paint,
    waist = true,
  ): this {
    const top = this.point(x, y + high, z, skin(0, 0));
    let before = -1;
    const rings = waist
      ? [
          [0.62, 0.84],
          [-0.12, 1],
        ]
      : [[-0.12, 1]];
    rings.forEach(([up = 0, wide = 0], n) => {
      const first = this.points.length / 3;
      for (let i = 0; i < sides; i++) {
        const angle = ((i + 0.5 * n) / sides) * Math.PI * 2 + x * 9;
        this.point(
          x + Math.cos(angle) * half * wide,
          y + up * high,
          z + Math.sin(angle) * half * wide,
          skin((n + 1) / rings.length, i / sides),
        );
      }
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        if (before < 0) this.face(top, first + j, first + i);
        else {
          this.face(before + i, before + j, first + i);
          this.face(before + j, first + j, first + i);
        }
      }
      before = first;
    });
    return this;
  }

  /** Give every face its own corners, so that stone breaks along flat planes. */
  chipped(): BufferGeometry {
    const smoothly = this.build();
    const flat = smoothly.toNonIndexed();
    smoothly.dispose();
    flat.computeVertexNormals();
    return flat;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.points, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.tints, 3));
    geometry.setAttribute('living', new Float32BufferAttribute(this.living, 2));
    geometry.setIndex(this.faces);
    geometry.computeVertexNormals();
    return geometry;
  }
}

const golden = (1 + Math.sqrt(5)) / 2;
const corners: readonly Triple[] = [
  [-1, golden, 0],
  [1, golden, 0],
  [-1, -golden, 0],
  [1, -golden, 0],
  [0, -1, golden],
  [0, 1, golden],
  [0, -1, -golden],
  [0, 1, -golden],
  [golden, 0, -1],
  [golden, 0, 1],
  [-golden, 0, -1],
  [-golden, 0, 1],
];
const sides = [
  [0, 11, 5],
  [0, 5, 1],
  [0, 1, 7],
  [0, 7, 10],
  [0, 10, 11],
  [1, 5, 9],
  [5, 11, 4],
  [11, 10, 2],
  [10, 7, 6],
  [7, 1, 8],
  [3, 9, 4],
  [3, 4, 2],
  [3, 2, 6],
  [3, 6, 8],
  [3, 8, 9],
  [4, 9, 5],
  [2, 4, 11],
  [6, 2, 10],
  [8, 6, 7],
  [9, 8, 1],
] as const;

/** Evenly spread points on a ball, and the triangles between them. */
export function ball(splits: number): { points: Vector3[]; faces: [number, number, number][] } {
  const points = corners.map(([x, y, z]) => new Vector3(x, y, z).normalize());
  let faces = sides.map(([a, b, c]): [number, number, number] => [a, b, c]);
  for (let n = 0; n < splits; n++) {
    const middles = new Map<number, number>();
    const middle = (a: number, b: number) => {
      const key = Math.min(a, b) * 65536 + Math.max(a, b);
      const known = middles.get(key);
      if (known !== undefined) return known;
      const [p, q] = [points[a], points[b]];
      if (!p || !q) throw new Error('Broken ball');
      points.push(p.clone().add(q).normalize());
      middles.set(key, points.length - 1);
      return points.length - 1;
    };
    faces = faces.flatMap(([a, b, c]): [number, number, number][] => {
      const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)];
      return [
        [a, ab, ca],
        [b, bc, ab],
        [c, ca, bc],
        [ab, bc, ca],
      ];
    });
  }
  return { points, faces };
}

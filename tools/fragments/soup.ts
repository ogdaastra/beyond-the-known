import { MeshoptSimplifier } from 'meshoptimizer';
import {
  BufferGeometry,
  Color,
  Euler,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

export type Triple = readonly [number, number, number];
/** Loose triangles with a colour at every corner. What is done to them here is done once, offline. */
interface Soup {
  readonly at: number[];
  readonly tint: number[];
}

/** Repeatable noise between -1 and 1 that changes over about a metre at `scale` 1. */
export function noise([x, y, z]: Triple, scale = 1, seed = 0): number {
  const wave = (a: number, b: number, c: number) =>
    Math.sin(x * a * scale + seed * 1.7) *
    Math.sin(y * b * scale + seed * 2.3 + 1) *
    Math.sin(z * c * scale + seed * 3.1 + 2);
  const near = Math.sin((x * 2.1 + z * 1.3 - y * 1.7) * scale + seed) * 0.5;
  return near + wave(3.3, 2.7, 3.9) * 0.6 + wave(9.7, 11.3, 8.1) * 0.35;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (t: number) => Math.min(1, Math.max(0, t));

/** A model being broken. Every step returns the same one. */
export class Wreckage {
  private soup: Soup = { at: [], tint: [] };

  constructor(shape?: BufferGeometry) {
    if (shape) this.add(shape);
  }

  /** Puts in another shape, moved to where it belongs. */
  add(shape: BufferGeometry, at: Triple = [0, 0, 0], turn: Triple = [0, 0, 0], scale = 1): this {
    const flat = shape.index ? shape.toNonIndexed() : shape;
    const [position, colour] = [flat.getAttribute('position'), flat.getAttribute('color')];
    const matrix = new Matrix4().compose(
      new Vector3(...at),
      new Quaternion().setFromEuler(new Euler(...turn)),
      new Vector3(scale, scale, scale),
    );
    const p = new Vector3();
    for (let i = 0; i < position.count; i++) {
      this.soup.at.push(...p.fromBufferAttribute(position, i).applyMatrix4(matrix).toArray());
      this.soup.tint.push(colour.getX(i), colour.getY(i), colour.getZ(i));
    }
    return this;
  }
  join(other: Wreckage, at?: Triple, turn?: Triple, scale?: number): this {
    return this.add(other.plain(), at, turn, scale);
  }

  private plain(): BufferGeometry {
    const shape = new BufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute(this.soup.at, 3));
    shape.setAttribute('color', new Float32BufferAttribute(this.soup.tint, 3));
    return shape;
  }

  /** Moves every corner. */
  bend(move: (at: Triple) => Triple): this {
    const { at } = this.soup;
    for (let i = 0; i < at.length; i += 3) {
      const [x, y, z] = move([at[i] ?? 0, at[i + 1] ?? 0, at[i + 2] ?? 0]);
      [at[i], at[i + 1], at[i + 2]] = [x, y, z];
    }
    return this;
  }
  turn(turn: Triple): this {
    const q = new Quaternion().setFromEuler(new Euler(...turn));
    const p = new Vector3();
    return this.bend((at) =>
      p
        .set(...at)
        .applyQuaternion(q)
        .toArray(),
    );
  }
  shift([x, y, z]: Triple): this {
    return this.bend((at) => [at[0] + x, at[1] + y, at[2] + z]);
  }
  /** Knocks in what is within `radius` of a place, along `push`. */
  dent([cx, cy, cz]: Triple, radius: number, [px, py, pz]: Triple): this {
    return this.bend(([x, y, z]) => {
      const far = Math.hypot(x - cx, y - cy, z - cz) / radius;
      const t = clamp(1 - far) ** 1.5;
      return [x + px * t, y + py * t, z + pz * t];
    });
  }

  /** Cuts long triangles until no side is longer than `most`, wherever `where` says so. */
  refine(most: number, where: (at: Triple) => boolean = () => true): this {
    const from = this.soup;
    const into: Soup = { at: [], tint: [] };
    const split = (points: readonly number[][], left: number): void => {
      let [longest, edge] = [0, 0];
      const mid = [0, 1, 2].map((axis) => points.reduce((s, p) => s + (p[axis] ?? 0) / 3, 0));
      for (let i = 0; i < 3; i++) {
        const [a = [], b = []] = [points[i], points[(i + 1) % 3]];
        const length = Math.hypot(
          (a[0] ?? 0) - (b[0] ?? 0),
          (a[1] ?? 0) - (b[1] ?? 0),
          (a[2] ?? 0) - (b[2] ?? 0),
        );
        if (length > longest) [longest, edge] = [length, i];
      }
      const near = points.some((p) => where([p[0] ?? 0, p[1] ?? 0, p[2] ?? 0]));
      if (
        longest <= most ||
        left === 0 ||
        !(near || where([mid[0] ?? 0, mid[1] ?? 0, mid[2] ?? 0]))
      ) {
        for (const p of points) {
          into.at.push(...p.slice(0, 3));
          into.tint.push(...p.slice(3));
        }
        return;
      }
      const [a = [], b = [], c = []] = [
        points[edge],
        points[(edge + 1) % 3],
        points[(edge + 2) % 3],
      ];
      const half = a.map((value, i) => (value + (b[i] ?? 0)) / 2);
      split([a, half, c], left - 1);
      split([half, b, c], left - 1);
    };
    for (let i = 0; i < from.at.length; i += 9)
      split(
        [0, 3, 6].map((o) => [
          ...from.at.slice(i + o, i + o + 3),
          ...from.tint.slice(i + o, i + o + 3),
        ]),
        9,
      );
    this.soup = into;
    return this;
  }

  /**
   * Tears it along a rough plane. What lies on the side that `normal` points to is gone. The
   * edge that is left is bare, dark metal, and pulled out towards where the rest of it went.
   */
  tear(point: Triple, normal: Triple, rough = 0.12, seed = 1, scale = 2.4): this {
    const [nx, ny, nz] = new Vector3(...normal).normalize().toArray();
    const over = (p: Triple) =>
      (p[0] - point[0]) * nx +
      (p[1] - point[1]) * ny +
      (p[2] - point[2]) * nz +
      rough * noise(p, scale / Math.max(0.4, rough * 6), seed);
    this.refine(Math.max(0.05, rough * 0.9), (p) => Math.abs(over(p)) < rough * 1.3);
    const from = this.soup;
    const into: Soup = { at: [], tint: [] };
    for (let i = 0; i < from.at.length; i += 9) {
      const points = [0, 3, 6].map((o) => {
        const at = from.at.slice(i + o, i + o + 3) as unknown as Triple;
        return { at, tint: from.tint.slice(i + o, i + o + 3), over: over(at) };
      });
      const kept: typeof points = [];
      for (const [k, a] of points.entries()) {
        const b = points[(k + 1) % 3];
        if (!b) continue;
        if (a.over <= 0) kept.push(a);
        if (a.over <= 0 !== b.over <= 0) {
          const t = a.over / (a.over - b.over);
          kept.push({
            at: [mix(a.at[0], b.at[0], t), mix(a.at[1], b.at[1], t), mix(a.at[2], b.at[2], t)],
            tint: a.tint.map((value, c) => mix(value, b.tint[c] ?? 0, t)),
            over: 0,
          });
        }
      }
      for (let k = 1; k + 1 < kept.length; k++)
        for (const one of [kept[0], kept[k], kept[k + 1]]) {
          if (!one) continue;
          const bare = clamp(1 + one.over / (rough * 0.55));
          const curl = bare ** 2 * rough * 0.45;
          const lean = noise(one.at, 5, seed + 4);
          into.at.push(
            one.at[0] + nx * curl * 0.5 + ny * curl * lean,
            one.at[1] + ny * curl * 0.5 - nx * curl * lean,
            one.at[2] + nz * curl * 0.5 + nx * curl * lean * 0.6,
          );
          into.tint.push(...one.tint.map((value, c) => mix(value, torn[c] ?? 0, bare * 0.85)));
        }
    }
    this.soup = into;
    return this;
  }

  /** Keeps only the triangles whose middle passes. */
  keep(test: (at: Triple) => boolean): this {
    const { at, tint } = this.soup;
    const into: Soup = { at: [], tint: [] };
    for (let i = 0; i < at.length; i += 9) {
      const mid = [0, 1, 2].map(
        (c) => ((at[i + c] ?? 0) + (at[i + 3 + c] ?? 0) + (at[i + 6 + c] ?? 0)) / 3,
      ) as unknown as Triple;
      if (!test(mid)) continue;
      into.at.push(...at.slice(i, i + 9));
      into.tint.push(...tint.slice(i, i + 9));
    }
    this.soup = into;
    return this;
  }

  /** Lets go of everything that is more than about `gap` metres away from the largest part of it. */
  largest(gap = 0.12): this {
    this.refine(gap * 1.6);
    const { at, tint } = this.soup;
    const cellOf = (i: number) =>
      [0, 1, 2].map((c) => Math.floor((at[i + c] ?? 0) / gap)) as unknown as Triple;
    const held = new Map<string, number[]>();
    for (let i = 0; i < at.length; i += 3) {
      const key = cellOf(i).join();
      const list = held.get(key);
      if (list) list.push(Math.floor(i / 9));
      else held.set(key, [Math.floor(i / 9)]);
    }
    let best = new Set<number>();
    const seen = new Set<string>();
    for (const first of held.keys()) {
      if (seen.has(first)) continue;
      seen.add(first);
      const [queue, faces] = [[first], new Set<number>()];
      for (let key = queue.pop(); key !== undefined; key = queue.pop()) {
        for (const face of held.get(key) ?? []) faces.add(face);
        const [x = 0, y = 0, z = 0] = key.split(',').map(Number);
        for (let i = 0; i < 27; i++) {
          const next = [
            x + (i % 3) - 1,
            y + (Math.floor(i / 3) % 3) - 1,
            z + Math.floor(i / 9) - 1,
          ].join();
          if (!held.has(next) || seen.has(next)) continue;
          seen.add(next);
          queue.push(next);
        }
      }
      if (faces.size > best.size) best = faces;
    }
    const into: Soup = { at: [], tint: [] };
    for (const face of best) {
      into.at.push(...at.slice(face * 9, face * 9 + 9));
      into.tint.push(...tint.slice(face * 9, face * 9 + 9));
    }
    this.soup = into;
    return this;
  }

  /** Gives a skin the thickness of plate, dark on the inside. */
  line(thick = 0.03, shade = 0.3): this {
    const { at, tint } = this.soup;
    const shape = mergeVertices(this.smooth(0.9), 1e-4);
    const [position, normal, index] = [
      shape.getAttribute('position'),
      shape.getAttribute('normal'),
      shape.index,
    ];
    const count = index?.count ?? 0;
    const colour = shape.getAttribute('color');
    for (let i = 0; i < count; i += 3)
      for (const corner of [2, 1, 0]) {
        const k = index?.getX(i + corner) ?? 0;
        at.push(
          position.getX(k) - normal.getX(k) * thick,
          position.getY(k) - normal.getY(k) * thick,
          position.getZ(k) - normal.getZ(k) * thick,
        );
        const grey = (colour.getX(k) + colour.getY(k) + colour.getZ(k)) / 3;
        for (const c of [0.9, 1, 1.08]) tint.push(grey * shade * c);
      }
    return this;
  }

  /**
   * Years in the sea: paint gone chalky, stained along the bottom, scratched through here and
   * there, and silt on everything that faces up.
   */
  age(seed = 1, silt = 0.6): this {
    const { at, tint } = this.soup;
    const normal = this.smooth(0.6).getAttribute('normal');
    const [low, high] = this.reach(1);
    for (let i = 0; i < at.length; i += 9) {
      for (let k = i; k < i + 9; k += 3) {
        const up = normal.getY(k / 3);
        const p = [at[k] ?? 0, at[k + 1] ?? 0, at[k + 2] ?? 0] as const;
        const patch = noise(p, 1.8, seed);
        const scratch = clamp((noise(p, 6, seed + 9) - 0.72) * 5);
        const foot = clamp(1 - (p[1] - low) / Math.max(0.15, (high - low) * 0.45));
        const lie = clamp((up - 0.35) * 2) * silt * clamp(0.65 + patch * 0.5);
        const grey = ((tint[k] ?? 0) + (tint[k + 1] ?? 0) + (tint[k + 2] ?? 0)) / 3;
        for (let axis = 0; axis < 3; axis++) {
          let value = tint[k + axis] ?? 0;
          value = mix(value, grey * (chalk[axis] ?? 1), 0.22);
          value *= 1 - 0.14 * clamp(patch);
          value = mix(value, torn[axis] ?? 0, scratch * 0.55);
          value = mix(value, (stain[axis] ?? 0) * (0.6 + grey), foot * 0.5);
          value = mix(value, dust[axis] ?? 0, lie * 0.8);
          tint[k + axis] = value;
        }
      }
    }
    return this;
  }

  private smooth(crease: number): BufferGeometry {
    return toCreasedNormals(this.plain(), crease);
  }

  /** Indexed, with crisp edges, and with no more than about `most` triangles. */
  build(most = 3200, crease = 0.6): BufferGeometry {
    const { at, tint } = this.soup;
    // Slivers have no direction to face.
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    const into: Soup = { at: [], tint: [] };
    for (let i = 0; i < at.length; i += 9) {
      a.fromArray(at, i);
      b.fromArray(at, i + 3).sub(a);
      c.fromArray(at, i + 6).sub(a);
      if (b.cross(c).lengthSq() < 1e-13) continue;
      into.at.push(...at.slice(i, i + 9));
      into.tint.push(...tint.slice(i, i + 9));
    }
    this.soup = into;
    let shape = this.plain();
    if (into.at.length / 9 > most) shape = simplify(shape, most);
    return mergeVertices(toCreasedNormals(shape, crease), 1e-4);
  }
  /** How far it goes along one axis. */
  reach(axis: 0 | 1 | 2): readonly [low: number, high: number] {
    let [low, high] = [Infinity, -Infinity];
    for (let i = axis; i < this.soup.at.length; i += 3) {
      low = Math.min(low, this.soup.at[i] ?? 0);
      high = Math.max(high, this.soup.at[i] ?? 0);
    }
    return [low, high];
  }
  get triangles(): number {
    return this.soup.at.length / 9;
  }
}

const linear = (hex: number) => new Color(hex).toArray();
const torn = linear(0x4b4a48);
const chalk = linear(0xf2fbff).map((value) => value * 1.04);
const stain = linear(0x6f7d62);
const dust = linear(0x8f8a72);

/** Fewer triangles for a model that was drawn to be stood in front of. */
function simplify(shape: BufferGeometry, most: number): BufferGeometry {
  const whole = mergeVertices(shape, 1e-4);
  const position = whole.getAttribute('position');
  const colour = whole.getAttribute('color');
  const [reduced] = MeshoptSimplifier.simplifyWithAttributes(
    new Uint32Array(whole.index?.array ?? []),
    new Float32Array(position.array),
    3,
    new Float32Array(colour.array),
    3,
    [0.4, 0.4, 0.4],
    null,
    most * 3,
    0.05,
    ['Permissive', 'Prune'],
  );
  whole.setIndex([...reduced]);
  const flat = whole.toNonIndexed();
  flat.deleteAttribute('normal');
  return flat;
}
export const ready = MeshoptSimplifier.ready;

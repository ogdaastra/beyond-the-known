import type { Matrix4 } from 'three';
import { Box3, BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import type { Part, Run } from '../contracts';

/** What a corner is made of, and how many numbers each of those takes. */
const layout = { position: 3, normal: 3, color: 3, skin: 4 } as const;
const names = Object.keys(layout) as (keyof typeof layout)[];

/**
 * Metres by which corners may move to where one next to them is, from one simpler copy to the next.
 * Rounded edges close up first, and then screws, handles and cups.
 */
const CELLS = [0.008, 0.025, 0.08] as const;
/** A copy is worth having if it is no larger than this much of the one before it. */
const LESS = 0.8;
/** Triangles in a shape from which on it is worth cutting into four, because it goes all round. */
const MANY = 5000;

interface Slice {
  readonly sphere: Sphere;
  /** Where its corners are among those of the shape, and those of its copies among the copies. */
  readonly finest: Run;
  readonly simpler: readonly (Run & { readonly error: number })[];
}
/** A shape with its shared corners joined, and simpler copies of each slice of it. */
interface Joined {
  /** Which corner of the shape each point is taken from. */
  readonly points: Uint32Array;
  readonly corners: Uint32Array;
  readonly copies: Uint32Array;
  readonly slices: readonly Slice[];
}
const known = new WeakMap<BufferGeometry, Joined>();

const list = (shape: BufferGeometry, name: string) =>
  shape.hasAttribute(name) ? shape.getAttribute(name).array : null;

/** Finds the corners that are alike in everything, which the graphics card then works out once. */
function alike(shape: BufferGeometry): { points: number[]; whose: Uint32Array } {
  const total = shape.getAttribute('position').count;
  const wide = names.reduce((sum, name) => sum + layout[name], 0);
  const all = new Float32Array(total * wide);
  let from = 0;
  for (const name of names) {
    const values = list(shape, name);
    const each = layout[name];
    if (values)
      for (let i = 0; i < total; i++)
        // Adding nothing turns -0 into 0, which would look different below.
        for (let k = 0; k < each; k++) all[i * wide + from + k] = (values[i * each + k] ?? 0) + 0;
    from += each;
  }
  const bits = new Uint32Array(all.buffer);
  const slots = new Int32Array(2 ** Math.ceil(Math.log2(total * 2 + 2))).fill(-1);
  const points: number[] = [];
  const whose = new Uint32Array(total);
  for (let i = 0; i < total; i++) {
    let hash = 0;
    for (let k = 0; k < wide; k++)
      hash = Math.imul(hash ^ (bits[i * wide + k] ?? 0), 0x5bd1e995) ^ (hash >>> 13);
    for (let slot = (hash >>> 0) % slots.length; ; slot = (slot + 1) % slots.length) {
      const there = slots[slot] ?? -1;
      if (there < 0) {
        slots[slot] = whose[i] = points.length;
        points.push(i);
        break;
      }
      const other = points[there] ?? 0;
      let k = 0;
      while (k < wide && bits[i * wide + k] === bits[other * wide + k]) k++;
      if (k < wide) continue;
      whose[i] = there;
      break;
    }
  }
  return { points, whose };
}

/**
 * The same triangles with every corner moved to the first one that is in the same small cube, faces
 * the same way and is made of the same. Those that this closes are left out.
 */
function closed(shape: BufferGeometry, points: readonly number[], corners: number[], cell: number) {
  const at = shape.getAttribute('position').array;
  const ways = shape.getAttribute('normal').array;
  const skins = list(shape, 'skin');
  const side = (value = 0) => (value > 0.4 ? 2 : value < -0.4 ? 0 : 1);
  const firsts = new Map<number, number>();
  const moved = new Map<number, number>();
  const cube = (p: number, k: number) => Math.floor((at[p * 3 + k] ?? 0) / cell) + 1024;
  const move = (corner: number) => {
    const known = moved.get(corner);
    if (known !== undefined) return known;
    const p = points[corner] ?? 0;
    const face = side(ways[p * 3]) + 3 * side(ways[p * 3 + 1]) + 9 * side(ways[p * 3 + 2]);
    const kind = face + 27 * Math.round(skins?.[p * 4] ?? 0);
    const key = ((cube(p, 0) * 2048 + cube(p, 1)) * 2048 + cube(p, 2)) * 512 + kind;
    const first = firsts.get(key) ?? corner;
    firsts.set(key, first);
    moved.set(corner, first);
    return first;
  };
  const place = (corner: number) => {
    const p = points[corner] ?? 0;
    return (cube(p, 0) * 2048 + cube(p, 1)) * 2048 + cube(p, 2);
  };
  const left: number[] = [];
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = [move(corners[i] ?? 0), move(corners[i + 1] ?? 0), move(corners[i + 2] ?? 0)];
    const [p, q, r] = [place(a), place(b), place(c)];
    if (p !== q && q !== r && r !== p) left.push(a, b, c);
  }
  return left;
}

function join(shape: BufferGeometry): Joined {
  const before = known.get(shape);
  if (before) return before;
  const at = shape.getAttribute('position').array;
  const { points, whose } = alike(shape);
  const total = at.length / 9;
  const bins = Array.from({ length: 4 }, (): number[] => []);
  for (let t = 0; t < total; t++) {
    const middle = (k: number) =>
      (at[t * 9 + k] ?? 0) + (at[t * 9 + 3 + k] ?? 0) + (at[t * 9 + 6 + k] ?? 0);
    const quarter = total < MANY ? 0 : (middle(0) > 0 ? 1 : 0) + (middle(2) > 0 ? 2 : 0);
    bins[quarter]?.push(whose[t * 3] ?? 0, whose[t * 3 + 1] ?? 0, whose[t * 3 + 2] ?? 0);
  }
  const [corners, copies]: [number[], number[]] = [[], []];
  const run = (to: number[], more: readonly number[]): Run => {
    const start = to.length;
    for (const corner of more) to.push(corner);
    return { start, count: more.length };
  };
  const point = new Vector3();
  const slices = bins
    .filter((bin) => bin.length)
    .map((bin): Slice => {
      const box = new Box3();
      for (const corner of bin) box.expandByPoint(point.fromArray(at, (points[corner] ?? 0) * 3));
      const center = box.getCenter(new Vector3());
      let radius = 0;
      for (const corner of bin)
        radius = Math.max(
          radius,
          point.fromArray(at, (points[corner] ?? 0) * 3).distanceTo(center),
        );
      const finest = run(corners, bin);
      const simpler: (Run & { error: number })[] = [];
      let last = bin;
      for (const error of CELLS) {
        const fewer = closed(shape, points, last, error);
        if (fewer.length > last.length * LESS) continue;
        simpler.push({ ...run(copies, fewer), error });
        last = fewer;
      }
      return { sphere: new Sphere(center, radius), finest, simpler };
    });
  const [a, b, c] = [points, corners, copies].map((one) => Uint32Array.from(one));
  if (!a || !b || !c) throw new Error('No corners');
  const joined = { points: a, corners: b, copies: c, slices };
  known.set(shape, joined);
  return joined;
}

/**
 * The inside of a home as one object whose rooms and furniture are each left out where nobody sees
 * them (`Part`). Its corners are only as many as there are different ones.
 */
export class RoomBatch<Of> {
  private readonly placed: { shape: BufferGeometry; matrix: Matrix4; of: Of }[] = [];

  add(shape: BufferGeometry | undefined, matrix: Matrix4, of: Of): void {
    if (shape) this.placed.push({ shape, matrix, of });
  }
  get empty(): boolean {
    return !this.placed.length;
  }

  /** The shape, and what each of its parts belongs to. */
  build(): { readonly geometry: BufferGeometry; readonly owners: readonly Of[] } {
    const all = this.placed.map((one) => ({ ...one, ...join(one.shape) }));
    const total = all.reduce((sum, { points }) => sum + points.length, 0);
    const index = new Uint32Array(
      all.reduce((sum, { corners, copies }) => sum + corners.length + copies.length, 0),
    );
    const skinned = all.some(({ shape }) => shape.hasAttribute('skin'));
    const geometry = new BufferGeometry();
    for (const name of names) {
      if (name === 'skin' && !skinned) continue;
      const each = layout[name];
      const values = new Float32Array(total * each);
      let to = 0;
      for (const { shape, matrix, points } of all) {
        const from = list(shape, name);
        const e = matrix.elements;
        const moved = name === 'position' ? 1 : 0;
        if (from && (moved || name === 'normal'))
          for (const p of points) {
            const [x = 0, y = 0, z = 0] = [from[p * 3], from[p * 3 + 1], from[p * 3 + 2]];
            for (let k = 0; k < 3; k++)
              values[to++] =
                (e[k] ?? 0) * x +
                (e[4 + k] ?? 0) * y +
                (e[8 + k] ?? 0) * z +
                moved * (e[12 + k] ?? 0);
          }
        else if (from)
          for (const p of points)
            for (let k = 0; k < each; k++) values[to++] = from[p * each + k] ?? 0;
        else to += points.length * each;
      }
      geometry.setAttribute(name, new BufferAttribute(values, each));
    }
    const parts: Part[] = [];
    const owners: Of[] = [];
    // All of the finest come first, so that whoever does not know of the parts draws just those.
    const whole = all.reduce((sum, { corners }) => sum + corners.length, 0);
    let [first, start, rest] = [0, 0, whole];
    for (const { points, corners, copies, slices, matrix, of } of all) {
      const [fine, coarse] = [start, rest];
      for (const corner of corners) index[start++] = first + corner;
      for (const corner of copies) index[rest++] = first + corner;
      for (const { sphere, finest, simpler } of slices) {
        parts.push({
          center: sphere.center.clone().applyMatrix4(matrix).toArray(),
          radius: sphere.radius,
          finest: { start: fine + finest.start, count: finest.count },
          simpler: simpler.map((one) => ({ ...one, start: coarse + one.start })),
        });
        owners.push(of);
      }
      first += points.length;
    }
    geometry.setIndex(new BufferAttribute(index, 1));
    geometry.setDrawRange(0, whole);
    geometry.userData['parts'] = parts;
    geometry.computeBoundingSphere();
    return { geometry, owners };
  }
}

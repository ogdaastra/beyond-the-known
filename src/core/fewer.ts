import { BufferAttribute, BufferGeometry } from 'three';

/** Some of the corners of a shape, and how far a surface drawn from these alone may stray from it. */
export interface Fewer {
  readonly index: Uint16Array | Uint32Array;
  /** In the units of the shape. */
  readonly error: number;
}

/** The numbers of a shape that say what may be left out, as they can be sent to a worker. */
export interface Drawn {
  readonly index: ArrayLike<number>;
  /** Three numbers for each corner. */
  readonly places: ArrayLike<number>;
  /** All that changes over the surface and would be missed, such as its colour. */
  readonly paint: Float32Array;
  /** How many of those there are for each corner. */
  readonly tones: number;
  /** How many of the last of them are places as well, where the shape goes as it opens. */
  readonly moves: number;
}

/** No piece may shrink by more than this, or a stand of thin leaves would look thinner. */
const KEPT = 0.8;
/** A face may not turn further than this, as a cosine. */
const TURNED = 0.3;
/** What a border weighs next to a face. Leaves are nearly all border. */
const BORDER = 4;
/** Numbers kept for each corner: the planes that it lies in, and what they weigh. */
const EACH = 11;
/** One that saves less than this is not worth having. */
const WORTH = 0.75;
/** Rounds of joining for each error. Most end long before, when nothing more can be joined. */
const TURNS = 40;

/**
 * The same shape from fewer triangles, once for each of these errors that saves enough. Corners are
 * joined along their edges, the least missed first, for as long as the surface strays by less.
 * Unlike joining all that lie in a cell, this keeps every thin leaf as wide as it is. The corners
 * that stay are where and as they were, so all of the shapes can be drawn from one list of them.
 */
export function fewer(
  { index, places: at, paint, tones, moves }: Drawn,
  errors: readonly number[],
) {
  const count = at.length / 3;
  const faces = Uint32Array.from(index);
  const total = faces.length / 3;
  const gone = new Uint8Array(total);
  /** The faces round each corner. */
  const round: number[][] = Array.from({ length: count }, () => []);
  const planes = new Float64Array(count * EACH);
  /** Which other corner each belongs with, until it is the one that stands for a whole piece. */
  const pieceOf = Uint32Array.from({ length: count }, (_, i) => i);
  const area = new Float64Array(count);
  let left = total;

  const piece = (i: number): number => {
    let own = i;
    while (pieceOf[own] !== own) {
      pieceOf[own] = pieceOf[pieceOf[own] ?? 0] ?? 0;
      own = pieceOf[own] ?? 0;
    }
    return own;
  };

  /** Which way the triangle that was last asked about faces, and twice its area. */
  let [nx, ny, nz, twice] = [0, 0, 0, 0];
  const look = (a: number, b: number, c: number) => {
    const x = at[3 * a] ?? 0,
      y = at[3 * a + 1] ?? 0,
      z = at[3 * a + 2] ?? 0;
    const ax = (at[3 * b] ?? 0) - x,
      ay = (at[3 * b + 1] ?? 0) - y,
      az = (at[3 * b + 2] ?? 0) - z;
    const bx = (at[3 * c] ?? 0) - x,
      by = (at[3 * c + 1] ?? 0) - y,
      bz = (at[3 * c + 2] ?? 0) - z;
    nx = ay * bz - az * by;
    ny = az * bx - ax * bz;
    nz = ax * by - ay * bx;
    twice = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (twice > 1e-12) {
      nx /= twice;
      ny /= twice;
      nz /= twice;
    } else nx = ny = nz = twice = 0;
  };

  const plane = (i: number, x: number, y: number, z: number, on: number, weight: number) => {
    const w = -(x * (at[3 * on] ?? 0) + y * (at[3 * on + 1] ?? 0) + z * (at[3 * on + 2] ?? 0));
    const own = [x * x, x * y, x * z, x * w, y * y, y * z, y * w, z * z, z * w, w * w, 1];
    for (let k = 0; k < EACH; k++)
      planes[EACH * i + k] = (planes[EACH * i + k] ?? 0) + weight * (own[k] ?? 0);
  };

  {
    const sides = new Map<number, number>();
    const side = (a: number, b: number) => (a < b ? a * count + b : b * count + a);
    for (let f = 0; f < total; f++)
      for (let k = 0; k < 3; k++) {
        const a = faces[3 * f + k] ?? 0,
          b = faces[3 * f + ((k + 1) % 3)] ?? 0;
        round[a]?.push(f);
        const key = side(a, b);
        sides.set(key, (sides.get(key) ?? 0) + 1);
        const p = piece(a),
          q = piece(b);
        if (p !== q) pieceOf[p] = q;
      }
    for (let i = 0; i < count; i++) pieceOf[i] = piece(i);
    for (let f = 0; f < total; f++) {
      look(faces[3 * f] ?? 0, faces[3 * f + 1] ?? 0, faces[3 * f + 2] ?? 0);
      if (!twice) continue;
      const [x, y, z, wide] = [nx, ny, nz, twice / 2];
      for (let k = 0; k < 3; k++) {
        const i = faces[3 * f + k] ?? 0,
          j = faces[3 * f + ((k + 1) % 3)] ?? 0;
        if (!k) area[pieceOf[i] ?? 0] = (area[pieceOf[i] ?? 0] ?? 0) + wide;
        plane(i, x, y, z, i, wide);
        if (sides.get(side(i, j)) !== 1) continue;
        // Upright on the face, along its border.
        const dx = (at[3 * j] ?? 0) - (at[3 * i] ?? 0),
          dy = (at[3 * j + 1] ?? 0) - (at[3 * i + 1] ?? 0),
          dz = (at[3 * j + 2] ?? 0) - (at[3 * i + 2] ?? 0);
        const long = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const [ux, uy, uz] = [
          (dy * z - dz * y) / long,
          (dz * x - dx * z) / long,
          (dx * y - dy * x) / long,
        ];
        plane(i, ux, uy, uz, i, BORDER * wide);
        plane(j, ux, uy, uz, i, BORDER * wide);
      }
    }
  }
  const least = area.map((own) => own * KEPT);

  /** The square of how far the surface round `from` strays if that corner is moved to `to`. */
  const strays = (from: number, to: number): number => {
    const x = at[3 * to] ?? 0,
      y = at[3 * to + 1] ?? 0,
      z = at[3 * to + 2] ?? 0;
    const o = EACH * from;
    const off =
      (planes[o] ?? 0) * x * x +
      (planes[o + 4] ?? 0) * y * y +
      (planes[o + 7] ?? 0) * z * z +
      2 *
        ((planes[o + 1] ?? 0) * x * y +
          (planes[o + 2] ?? 0) * x * z +
          (planes[o + 3] ?? 0) * x +
          (planes[o + 5] ?? 0) * y * z +
          (planes[o + 6] ?? 0) * y +
          (planes[o + 8] ?? 0) * z) +
      (planes[o + 9] ?? 0);
    const shape = Math.max(0, off) / Math.max(1e-12, planes[o + 10] ?? 0);
    if (!tones) return shape;
    // Its colour is then the one between `to` and whatever lies across from that.
    const px = at[3 * from] ?? 0,
      py = at[3 * from + 1] ?? 0,
      pz = at[3 * from + 2] ?? 0;
    const dx = x - px,
      dy = y - py,
      dz = z - pz;
    const long = Math.max(1e-9, Math.sqrt(dx * dx + dy * dy + dz * dz));
    let across = -1,
      most = 0.2,
      far = 0;
    const own = round[from] ?? [];
    for (let n = 0; n < own.length; n++)
      for (let k = 0; k < 3; k++) {
        const j = faces[3 * (own[n] ?? 0) + k] ?? 0;
        if (j === from || j === to) continue;
        const ex = (at[3 * j] ?? 0) - px,
          ey = (at[3 * j + 1] ?? 0) - py,
          ez = (at[3 * j + 2] ?? 0) - pz;
        const wide = Math.max(1e-9, Math.sqrt(ex * ex + ey * ey + ez * ez));
        const against = -(ex * dx + ey * dy + ez * dz) / (long * wide);
        if (against <= most) continue;
        across = j;
        most = against;
        far = wide;
      }
    const share = across < 0 ? 0 : long / (long + far);
    let [change, moved] = [0, 0];
    for (let k = 0; k < tones; k++) {
      const there = paint[tones * to + k] ?? 0;
      const beyond = across < 0 ? there : (paint[tones * across + k] ?? 0);
      const missed = (paint[tones * from + k] ?? 0) - there * (1 - share) - beyond * share;
      if (k < tones - moves) change += missed * missed;
      else moved += missed * missed;
    }
    return shape + change * long * long + moved;
  };

  const join = (from: number, to: number): boolean => {
    const own = round[from] ?? [];
    let change = 0;
    for (const f of own) {
      const a = faces[3 * f] ?? 0,
        b = faces[3 * f + 1] ?? 0,
        c = faces[3 * f + 2] ?? 0;
      look(a, b, c);
      const [x, y, z, was] = [nx, ny, nz, twice];
      change -= was / 2;
      if (a === to || b === to || c === to) continue;
      look(a === from ? to : a, b === from ? to : b, c === from ? to : c);
      if (was && x * nx + y * ny + z * nz < TURNED) return false;
      change += twice / 2;
    }
    const home = pieceOf[from] ?? 0;
    if ((area[home] ?? 0) + change < (least[home] ?? 0)) return false;
    area[home] = (area[home] ?? 0) + change;
    for (const f of own) {
      const corners = faces.subarray(3 * f, 3 * f + 3);
      if (corners.includes(to)) {
        gone[f] = 1;
        left--;
        for (const i of corners)
          if (i !== from) round[i] = (round[i] ?? []).filter((other) => other !== f);
      } else {
        corners[corners.indexOf(from)] = to;
        round[to]?.push(f);
      }
    }
    round[from] = [];
    for (let k = 0; k < EACH; k++)
      planes[EACH * to + k] = (planes[EACH * to + k] ?? 0) + (planes[EACH * from + k] ?? 0);
    return true;
  };

  /** Where each corner would best go, what that costs, and whether that has to be asked again. */
  const goal = new Int32Array(count).fill(-1);
  const cost = new Float64Array(count);
  const stale = new Uint8Array(count).fill(1);
  const asked = new Int32Array(count).fill(-1);
  const touched = new Uint8Array(count);
  /** Where a corner cannot go, for as long as nothing round it has changed. */
  const barred: (number[] | undefined)[] = [];

  const choose = (from: number) => {
    stale[from] = 0;
    goal[from] = -1;
    cost[from] = Infinity;
    for (const f of round[from] ?? [])
      for (let k = 0; k < 3; k++) {
        const to = faces[3 * f + k] ?? 0;
        if (to === from || asked[to] === from || barred[from]?.includes(to)) continue;
        asked[to] = from;
        const own = strays(from, to);
        if (own >= (cost[from] ?? 0)) continue;
        cost[from] = own;
        goal[from] = to;
      }
    for (const f of round[from] ?? [])
      for (let k = 0; k < 3; k++) asked[faces[3 * f + k] ?? 0] = -1;
  };

  const made: Fewer[] = [];
  let last = total;
  for (const error of errors) {
    for (let turn = 0; turn < TURNS; turn++) {
      const ways: number[] = [];
      for (let i = 0; i < count; i++) {
        if (!round[i]?.length) continue;
        if (stale[i]) choose(i);
        if ((goal[i] ?? -1) >= 0 && (cost[i] ?? 0) <= error * error) ways.push(i);
      }
      ways.sort((a, b) => (cost[a] ?? 0) - (cost[b] ?? 0));
      touched.fill(0);
      let changed = 0;
      for (const from of ways) {
        const to = goal[from] ?? 0;
        if (touched[from] || touched[to]) continue;
        const own = round[from] ?? [];
        if (!join(from, to)) {
          (barred[from] ??= []).push(to);
          stale[from] = 1;
          changed++;
          continue;
        }
        changed++;
        touched[from] = 1;
        for (const f of [...own, ...(round[to] ?? [])])
          for (let k = 0; k < 3; k++) {
            const i = faces[3 * f + k] ?? 0;
            touched[i] = stale[i] = 1;
            barred[i] = undefined;
          }
      }
      if (!changed) break;
    }
    if (left > last * WORTH) continue;
    last = left;
    const list = count > 65_535 ? new Uint32Array(left * 3) : new Uint16Array(left * 3);
    let n = 0;
    for (let f = 0; f < total; f++)
      if (!gone[f]) for (let k = 0; k < 3; k++) list[n++] = faces[3 * f + k] ?? 0;
    made.push({ index: list, error });
  }
  return made;
}

/**
 * What counts in how a shape looks, or in how it moves, and how much. One that is off by 1 over some
 * part of the surface is missed as much as if so much of the surface had moved by its own length.
 */
const COUNTS: Readonly<Record<string, number>> = {
  color: 1.2,
  normal: 0.4,
  living: 1.2,
  glow: 2,
  limb: 2,
};

/** Where every corner goes as a shape opens. The fourth number is not a place. */
const POSE = /^pose\d$/;

/** What a shape is known by to `fewer`, or null if it has no list of its triangles. */
export function drawn(shape: BufferGeometry): Drawn | null {
  const { index, attributes } = shape;
  const { position } = attributes;
  if (!index || !position) return null;
  const poses = Object.keys(attributes).filter((name) => POSE.test(name));
  const lists = [...Object.keys(COUNTS), ...poses].flatMap((name) => {
    const list = attributes[name];
    return list ? [{ name, list, each: Math.min(3, list.itemSize) }] : [];
  });
  const tones = lists.reduce((sum, { each }) => sum + each, 0);
  const paint = new Float32Array(position.count * tones);
  let from = 0;
  for (const { name, list, each } of lists) {
    for (let i = 0; i < position.count; i++)
      for (let k = 0; k < each; k++) {
        const value = list.getComponent(i, k) * (COUNTS[name] ?? 1);
        // Colours are told apart by eye, and in the dark better than their numbers say.
        paint[tones * i + from + k] = name === 'color' ? Math.sqrt(Math.max(0, value)) : value;
      }
    from += each;
  }
  return { index: index.array, places: position.array, paint, tones, moves: 3 * poses.length };
}

/** A shape with only some of the triangles, drawn from the same lists of corners. */
export function drawnFrom(shape: BufferGeometry, index: Fewer['index']): BufferGeometry {
  const made = new BufferGeometry();
  for (const [name, attribute] of Object.entries(shape.attributes))
    made.setAttribute(name, attribute);
  made.setIndex(new BufferAttribute(index, 1));
  made.boundingSphere = shape.boundingSphere?.clone() ?? null;
  made.boundingBox = shape.boundingBox?.clone() ?? null;
  return made;
}

/** The same with lists of its own, which hold no more than it needs. */
export function apart(shape: BufferGeometry, index: Fewer['index']): BufferGeometry {
  const slots = new Map<number, number>();
  const own = index.map((i) => {
    const slot = slots.get(i) ?? slots.size;
    slots.set(i, slot);
    return slot;
  });
  const made = drawnFrom(shape, own);
  for (const [name, attribute] of Object.entries(shape.attributes)) {
    const { itemSize, normalized, array } = attribute;
    const list = new (array.constructor as Float32ArrayConstructor)(slots.size * itemSize);
    for (const [i, slot] of slots)
      for (let k = 0; k < itemSize; k++) list[slot * itemSize + k] = array[i * itemSize + k] ?? 0;
    made.setAttribute(name, new BufferAttribute(list, itemSize, normalized));
  }
  return made;
}

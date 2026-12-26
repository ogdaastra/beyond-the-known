import { BufferAttribute, BufferGeometry, type InterleavedBufferAttribute } from 'three';

/** One simpler copy of a shape, and how far any of its surface may have moved, in local units. */
export interface SimplerShape {
  readonly geometry: BufferGeometry;
  readonly error: number;
}

/** Where a shape keeps its simpler copies, if whoever made it has made them too. */
export const SIMPLER = 'simpler';

/** Cells across the radius of a shape, from the finest copy to the coarsest. */
const CELLS = [56, 22, 9, 4] as const;
/** Shapes this small cost less to draw than to choose between. */
export const WORTHWHILE = 240;
const ORDINARY = new Set(['position', 'normal', 'color', 'uv', 'uv1', 'uv2']);
/**
 * Where every point goes as the shape opens, with the way it faces folded into the fourth number.
 * Such a number means nothing once it is averaged. See src/expedition/opening.ts.
 */
const POSE = /^pose\d$/;

export function triangles(geometry: BufferGeometry): number {
  return (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
}

/** Only a still, ordinary shape can be redrawn from fewer points without anybody knowing. */
export function canSimplify(geometry: BufferGeometry): boolean {
  if (!('position' in geometry.attributes) || 'isInstancedBufferGeometry' in geometry) return false;
  if (Object.keys(geometry.morphAttributes).length) return false;
  if (geometry.drawRange.start !== 0 || geometry.drawRange.count !== Infinity) return false;
  if (!Object.keys(geometry.attributes).every((name) => ORDINARY.has(name) || POSE.test(name)))
    return false;
  return triangles(geometry) >= WORTHWHILE;
}

/** The plain numbers of an attribute. Asking for them one by one takes most of the time here. */
function numbers(attribute: BufferAttribute | InterleavedBufferAttribute): ArrayLike<number> {
  if (attribute instanceof BufferAttribute && !attribute.normalized) return attribute.array;
  const { count, itemSize } = attribute;
  const values = new Float32Array(count * itemSize);
  for (let i = 0; i < count; i++)
    for (let k = 0; k < itemSize; k++) values[i * itemSize + k] = attribute.getComponent(i, k);
  return values;
}

const posesOf = ({ attributes }: BufferGeometry) =>
  Object.keys(attributes)
    .filter((name) => POSE.test(name))
    .map((name) => numbers(attributes[name] as BufferAttribute));

/** Says in which small cube each point of a list lies, as a whole number. */
function cells(points: ArrayLike<number>, each: number, cell: number): (i: number) => number {
  const low: [number, number, number] = [Infinity, Infinity, Infinity];
  const high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < points.length; i += each)
    for (const k of [0, 1, 2] as const) {
      low[k] = Math.min(low[k], points[i + k] ?? 0);
      high[k] = Math.max(high[k], points[i + k] ?? 0);
    }
  const wide = Math.floor((high[0] - low[0]) / cell) + 2;
  const tall = Math.floor((high[1] - low[1]) / cell) + 2;
  return (i) =>
    Math.floor(((points[each * i] ?? 0) - low[0]) / cell) +
    wide *
      (Math.floor(((points[each * i + 1] ?? 0) - low[1]) / cell) +
        tall * Math.floor(((points[each * i + 2] ?? 0) - low[2]) / cell));
}

/**
 * Join every point in the same small cube into one, and drop the triangles that this closes. Hard
 * edges and texture seams keep separate points, but in the same place, so nothing comes apart.
 */
function cluster(source: BufferGeometry, cell: number): BufferGeometry | null {
  const position = source.getAttribute('position');
  const points = numbers(position);
  const normals = source.hasAttribute('normal') ? numbers(source.getAttribute('normal')) : null;
  const uvs = source.hasAttribute('uv') ? numbers(source.getAttribute('uv')) : null;
  // Points that lie together when it is shut may be far apart once it is open.
  const poses = posesOf(source);
  const cellIn = cells(points, 3, cell);
  const apart = poses.map((pose) => ({
    cellIn: cells(pose, 4, cell),
    known: new Map<number, number>(),
  }));
  const places = new Map<number, number>();
  const corners = new Map<number, number>();
  const placeOf: number[] = [];
  const sums: number[] = [];
  const members: number[] = [];
  const remap = new Uint32Array(position.count);
  const side = (value: number) => (value > 0.4 ? 2 : value < -0.4 ? 0 : 1);
  for (let i = 0; i < position.count; i++) {
    const x = points[3 * i] ?? 0,
      y = points[3 * i + 1] ?? 0,
      z = points[3 * i + 2] ?? 0;
    let key = cellIn(i);
    for (const { cellIn, known } of apart) {
      const both = key * 2 ** 26 + cellIn(i);
      key = known.get(both) ?? known.size;
      known.set(both, key);
    }
    let place = places.get(key);
    if (place === undefined) {
      place = members.length;
      places.set(key, place);
      members.push(0);
      sums.push(0, 0, 0);
    }
    members[place] = (members[place] ?? 0) + 1;
    sums[3 * place] = (sums[3 * place] ?? 0) + x;
    sums[3 * place + 1] = (sums[3 * place + 1] ?? 0) + y;
    sums[3 * place + 2] = (sums[3 * place + 2] ?? 0) + z;
    let edge = normals
      ? side(normals[3 * i] ?? 0) +
        3 * side(normals[3 * i + 1] ?? 0) +
        9 * side(normals[3 * i + 2] ?? 0)
      : 0;
    if (uvs)
      edge +=
        27 *
        ((Math.floor((uvs[2 * i] ?? 0) * 2) & 15) +
          16 * (Math.floor((uvs[2 * i + 1] ?? 0) * 2) & 15));
    const own = place * 6912 + edge;
    let corner = corners.get(own);
    if (corner === undefined) {
      corner = placeOf.length;
      corners.set(own, corner);
      placeOf.push(place);
    }
    remap[i] = corner;
  }

  const faces: number[] = [];
  const known = new Set<number>();
  const index = source.index?.array;
  const count = index?.length ?? position.count;
  const total = placeOf.length;
  for (let i = 0; i < count; i += 3) {
    const a = remap[index ? (index[i] ?? 0) : i] ?? 0;
    const b = remap[index ? (index[i + 1] ?? 0) : i + 1] ?? 0;
    const c = remap[index ? (index[i + 2] ?? 0) : i + 2] ?? 0;
    const p = placeOf[a],
      q = placeOf[b],
      r = placeOf[c];
    if (p === q || q === r || p === r) continue;
    // The same triangle twice is only drawn twice. Turn each to start at its lowest corner.
    const [u, v, w] = a < b && a < c ? [a, b, c] : b < c ? [b, c, a] : [c, a, b];
    if (total < 200_000) {
      const face = (u * total + v) * total + w;
      if (known.has(face)) continue;
      known.add(face);
    }
    faces.push(a, b, c);
  }
  if (!faces.length) return null;

  const result = new BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const size = attribute.itemSize;
    const values = new Float32Array(total * size);
    if (name === 'position') {
      placeOf.forEach((place, i) => {
        for (let k = 0; k < 3; k++)
          values[3 * i + k] = (sums[3 * place + k] ?? 0) / (members[place] ?? 1);
      });
    } else if (POSE.test(name)) together(numbers(attribute), remap, placeOf, values);
    else average(attribute, remap, values, name === 'normal');
    // Paint may be brighter than one, so bytes are only right where the source used them.
    const bytes = attribute.normalized && attribute.array instanceof Uint8Array;
    result.setAttribute(
      name,
      bytes
        ? new BufferAttribute(
            Uint8Array.from(values, (value) => Math.round(value * 255)),
            size,
            true,
          )
        : new BufferAttribute(values, size),
    );
  }
  result.setIndex(faces);
  return result;
}

/** Where joined points go: to the middle of where they went apart, facing as the first of them. */
function together(
  given: ArrayLike<number>,
  remap: Uint32Array,
  placeOf: readonly number[],
  values: Float32Array,
) {
  const sums = new Float64Array(placeOf.length * 4);
  const seen = new Uint8Array(placeOf.length);
  for (let i = 0; i < remap.length; i++) {
    const corner = remap[i] ?? 0;
    const place = placeOf[corner] ?? 0;
    for (let k = 0; k < 3; k++)
      sums[4 * place + k] = (sums[4 * place + k] ?? 0) + (given[4 * i + k] ?? 0);
    sums[4 * place + 3] = (sums[4 * place + 3] ?? 0) + 1;
    if (seen[corner]) continue;
    seen[corner] = 1;
    values[4 * corner + 3] = given[4 * i + 3] ?? 0;
  }
  placeOf.forEach((place, i) => {
    for (let k = 0; k < 3; k++)
      values[4 * i + k] = (sums[4 * place + k] ?? 0) / (sums[4 * place + 3] ?? 1);
  });
}

function average(
  attribute: BufferAttribute | InterleavedBufferAttribute,
  remap: Uint32Array,
  values: Float32Array,
  unit: boolean,
) {
  const size = attribute.itemSize;
  const given = numbers(attribute);
  const weight = new Uint32Array(values.length / size);
  for (let i = 0; i < attribute.count; i++) {
    const at = remap[i] ?? 0;
    weight[at] = (weight[at] ?? 0) + 1;
    for (let k = 0; k < size; k++)
      values[at * size + k] = (values[at * size + k] ?? 0) + (given[i * size + k] ?? 0);
  }
  for (let i = 0; i < weight.length; i++) {
    let length = weight[i] ?? 1;
    if (unit) {
      length = 0;
      for (let k = 0; k < size; k++) length += (values[i * size + k] ?? 0) ** 2;
      length = Math.sqrt(length) || 1;
    }
    for (let k = 0; k < size; k++) values[i * size + k] = (values[i * size + k] ?? 0) / length;
  }
}

/** Ever simpler copies, each with well under half the triangles of the one before it. */
export function simplerShapes(source: BufferGeometry): SimplerShape[] {
  if (!canSimplify(source)) return [];
  if (!source.boundingSphere) source.computeBoundingSphere();
  const radius = source.boundingSphere?.radius ?? 0;
  if (!(radius > 0)) return [];
  const shapes: SimplerShape[] = [];
  let last = source;
  let error = 0;
  for (const cells of CELLS) {
    const cell = radius / cells;
    const geometry = cluster(last, cell);
    if (!geometry) break;
    if (triangles(geometry) > triangles(last) * 0.6) {
      geometry.dispose();
      continue;
    }
    // Points move at most to the far corner of a cell, and on average well under half of that.
    error += cell * 0.7;
    // What is chosen by its size has to keep the size of the real thing.
    geometry.boundingSphere = source.boundingSphere?.clone() ?? null;
    shapes.push({ geometry, error });
    last = geometry;
  }
  return shapes;
}

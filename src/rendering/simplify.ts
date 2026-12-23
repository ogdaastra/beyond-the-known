import { BufferAttribute, BufferGeometry, type InterleavedBufferAttribute } from 'three';

/** One simpler copy of a shape, and how far any of its surface may have moved, in local units. */
export interface SimplerShape {
  readonly geometry: BufferGeometry;
  readonly error: number;
}

/** Cells across the radius of a shape, from the finest copy to the coarsest. */
const CELLS = [56, 22, 9, 4] as const;
/** Shapes this small cost less to draw than to choose between. */
export const WORTHWHILE = 240;
const ORDINARY = new Set(['position', 'normal', 'color', 'uv', 'uv1', 'uv2']);

export function triangles(geometry: BufferGeometry): number {
  return (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
}

/** Only a still, ordinary shape can be redrawn from fewer points without anybody knowing. */
export function canSimplify(geometry: BufferGeometry): boolean {
  if (!('position' in geometry.attributes) || 'isInstancedBufferGeometry' in geometry) return false;
  if (Object.keys(geometry.morphAttributes).length) return false;
  if (geometry.drawRange.start !== 0 || geometry.drawRange.count !== Infinity) return false;
  if (!Object.keys(geometry.attributes).every((name) => ORDINARY.has(name))) return false;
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

/**
 * Join every point in the same small cube into one, and drop the triangles that this closes. Hard
 * edges and texture seams keep separate points, but in the same place, so nothing comes apart.
 */
function cluster(source: BufferGeometry, cell: number): BufferGeometry | null {
  const position = source.getAttribute('position');
  const points = numbers(position);
  const normals = source.hasAttribute('normal') ? numbers(source.getAttribute('normal')) : null;
  const uvs = source.hasAttribute('uv') ? numbers(source.getAttribute('uv')) : null;
  const box = source.boundingBox;
  if (!box) return null;
  const wide = Math.floor((box.max.x - box.min.x) / cell) + 2;
  const tall = Math.floor((box.max.y - box.min.y) / cell) + 2;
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
    const key =
      Math.floor((x - box.min.x) / cell) +
      wide * (Math.floor((y - box.min.y) / cell) + tall * Math.floor((z - box.min.z) / cell));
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
    } else average(attribute, remap, values, name === 'normal');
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
    last.computeBoundingBox();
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

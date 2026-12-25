import type { TerrainTile } from './tile-file';

/** Triangles that are made solid at once. More of them take longer than one frame can spare. */
const AT_ONCE = 1000;

/** The finest faces of a tile in short lists. Each square of it has lists of its own. */
export function facesOf({ levels }: Pick<TerrainTile, 'levels'>): Uint16Array[] {
  const all: Uint16Array[] = [];
  for (const list of levels[0]?.squares ?? [])
    for (let i = 0; i < list.length; i += 3 * AT_ONCE) all.push(list.subarray(i, i + 3 * AT_ONCE));
  return all;
}

/** Those faces by themselves, with no more corners than they need. */
export function patchOf(positions: Float32Array, faces: Uint16Array) {
  const known = new Map<number, number>();
  const indices = Uint32Array.from(faces, (corner) => {
    let at = known.get(corner);
    if (at === undefined) known.set(corner, (at = known.size));
    return at;
  });
  const vertices = new Float32Array(known.size * 3);
  for (const [corner, at] of known)
    vertices.set(positions.subarray(3 * corner, 3 * corner + 3), 3 * at);
  return { vertices, indices };
}

import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import type { Part, TerrainTile, Vec3 } from '../../contracts';

/** Broken ground hides a change of shape well, so it may stray further than most things. */
const LENIENT = 0.6;

/**
 * One tile as a single shape. Every square of it, at every level of detail, is a run of the same
 * list of indices, so that the whole tile is one object however much of it is in view.
 */
export function shapeOf(tile: TerrainTile): BufferGeometry {
  const { levels, spheres } = tile;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(tile.positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(tile.normals, 4, true));
  geometry.setAttribute('color', new BufferAttribute(tile.colours, 4, true));
  geometry.setAttribute('floorOf', new BufferAttribute(tile.floors, 4, true));

  let total = 0;
  const runs = levels.map(({ squares }) =>
    squares.map(({ length }) => {
      const run = { start: total, count: length };
      total += length;
      return run;
    }),
  );
  const faces = new Uint16Array(total);
  levels.forEach(({ squares }, level) => {
    squares.forEach((list, n) => {
      faces.set(list, runs[level]?.[n]?.start);
    });
  });
  geometry.setIndex(new BufferAttribute(faces, 1));

  const parts: Part[] = [];
  const around = new Sphere().makeEmpty();
  runs[0]?.forEach((finest, n) => {
    if (!finest.count) return;
    const [x = 0, y = 0, z = 0, radius = 0] = spheres.subarray(4 * n, 4 * n + 4);
    const center: Vec3 = [x, y, z];
    around.union(new Sphere(new Vector3(x, y, z), radius));
    let tall = 0;
    for (const corner of levels[0]?.squares[n] ?? [])
      tall = Math.max(tall, Math.abs((tile.positions[3 * corner + 1] ?? 0) - y));
    parts.push({
      center,
      radius,
      tall,
      finest,
      simpler: levels.slice(1).flatMap(({ stray }, i) => {
        const run = runs[i + 1]?.[n];
        return run?.count ? [{ ...run, error: stray * LENIENT }] : [];
      }),
    });
  });
  geometry.boundingSphere = around;
  geometry.userData['parts'] = parts;
  const last = runs[0]?.at(-1);
  geometry.setDrawRange(0, last ? last.start + last.count : 0);
  return geometry;
}

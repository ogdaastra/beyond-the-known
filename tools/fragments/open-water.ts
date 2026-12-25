import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chunkIndex } from '../../src/world/chunk-grid';
import { pylons } from '../../src/world/expanse/plan';

const layout = JSON.parse(
  readFileSync(join(import.meta.dirname, '../../public/streamed/world.json'), 'utf8'),
) as { tiles: { x: number; z: number }[] };
const tiles = new Set(layout.tiles.map(({ x, z }) => `${x},${z}`));

/** The same as in src/world/world.ts: from here on the sea carries everybody back. */
const BACKWATER = 52;

/** Close to the end of the chart, where nobody can swim against the water to reach anything. */
export const carriedBack = (x: number, z: number): boolean =>
  [-BACKWATER, BACKWATER].some(
    (far) =>
      !tiles.has(`${chunkIndex(x + far)},${chunkIndex(z)}`) ||
      !tiles.has(`${chunkIndex(x)},${chunkIndex(z + far)}`),
  );

/** Inside one of the pylons, which are not part of the land. They are widest at the foot. */
export const inPylon = (x: number, y: number, z: number, clear: number): boolean =>
  pylons.some((p) => y < p.head + 3 && Math.hypot(x - p.x, z - p.z) < 1.62 * p.r + clear);

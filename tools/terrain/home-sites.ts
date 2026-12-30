/**
 * Finds the places on the bottom of the sea where a whole home can come down, and writes
 * src/expedition/sinking/sites.ts: `npx tsx tools/terrain/home-sites.ts`. Run it again after the
 * shape of the sea bed has changed, or after something was put there that nobody may build on.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Vec3 } from '../../src/contracts';
import { parseContent } from '../../src/core';
import { Habitats, type HomeSave, type KeepOut } from '../../src/expedition/habitats';
import { land, type Site } from '../../src/expedition/sinking/landing';
import { keptOpen } from '../../src/kept-open';
import type { Ground as Bed } from '../../src/world/terrain/ground';
import { readLand, roll } from './scatter/survey';

const root = join(import.meta.dirname, '../..');

/** Metres from the middle in which nothing may stand up into the water that a home comes down in. */
const SHAFT = [6, 12, 18] as const;
/** The most that anything may stand up in there. */
const STANDS = 7;
/** Metres between two of them, and how many there are at one depth. */
const APART = 46;
const EACH = 9;
/** How many of those are flat enough for a home with a room on every side, and how flat that is. */
const [WIDE, FLAT, ACROSS] = [4, 3.6, 21];
/** Metres from one depth to the next, in which as many are picked. */
const LAYER = 14;
const SHALLOWEST = -16;
/** The least water over a home that comes down under a roof. */
const COLUMN = 34;

/** Everything on record, as the game reads it. */
export function everything() {
  const files = readdirSync(join(root, 'content'), { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.json'))
    .map((path) => ({
      path: `content/${path}`,
      data: JSON.parse(readFileSync(join(root, 'content', path), 'utf8')) as unknown,
    }));
  return parseContent(files, 'main').bundle;
}

/** Where a home may come down here, at every level that the land has. */
export function* levelsAt(bed: Bed, x: number, z: number): Generator<Site> {
  let y = bed.heightAt(x, z);
  let over = Infinity;
  for (let n = 0; y !== null && n < 9; n++) {
    const up = bed.groundAt(x, z, y + 0.01)?.up ?? 0;
    const column = over === Infinity ? -y : over - y;
    if (up > 0.8 && y < SHALLOWEST && (over === Infinity || column > COLUMN)) {
      const from = y;
      const ceiling = over === Infinity ? Infinity : from + column - 14;
      const clear = SHAFT.every((r) =>
        Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8).every((a) => {
          const high = bed.heightAt(x + r * Math.cos(a), z + r * Math.sin(a), ceiling);
          return high !== null && high < from + STANDS && (r > 12 || high > from - STANDS);
        }),
      );
      if (clear) yield { at: [x, y, z], over: Math.round(column) };
    }
    over = y;
    y = bed.heightAt(x, z, y - 0.5);
  }
}

/** A home of the usual size, with a yard. */
export function plain(habitats: Habitats, deep: boolean): HomeSave {
  const [room, lock, passage] = deep
    ? ['hab_deep_room', 'hab_deep_airlock', 'hab_deep_passage']
    : ['hab_room', 'hab_airlock', 'hab_corridor'];
  const half = habitats.shape({ module: room }).ports[0]?.x ?? 0;
  const long = habitats.shape({ module: passage }).ports[0]?.x ?? 0;
  const lane = half + long * 2;
  const piece = (id: number, module: string, x: number, z: number, turn = 0) =>
    ({ id, module, x, y: 0, z, turn, host: null, bay: null, depth: 1 }) as const;
  return {
    id: 1,
    origin: [0, 0, 0],
    heading: 0,
    charge: 0,
    storage: [],
    pieces: [
      piece(1, room, 0, 0),
      piece(2, passage, half + long, 0),
      piece(3, room, lane + half, 0),
      piece(4, lock, 0, half + (habitats.shape({ module: lock }).ports[0]?.x ?? 0) * -1, 3),
      piece(5, 'hab_turbine', -9, -6),
      piece(6, 'hab_floodlight', -6, 8),
    ],
  };
}

/** One with six rooms in two rows, for somebody who has built for days. */
export function large(habitats: Habitats, deep: boolean): HomeSave {
  const home = plain(habitats, deep);
  const [room, , passage] = home.pieces;
  if (!room || !passage) return home;
  const step = passage.x * 2;
  let id = 100;
  const grid = [0, 1, 2].flatMap((i) => [0, 1].map((j) => [i, j] as const));
  const rooms = grid.map(([i, j]) => ({ ...room, id: ++id, x: i * step, z: j * step }));
  const ways = [
    ...grid.filter(([i]) => i < 2).map(([i, j]) => [i + 0.5, j, 0] as const),
    ...grid.filter(([, j]) => j < 1).map(([i, j]) => [i, j + 0.5, 1] as const),
  ].map(([i, j, turn]) => ({ ...passage, id: ++id, x: i * step, z: j * step, turn }));
  const [lock] = home.pieces.filter(({ module }) => module.includes('airlock'));
  return { ...home, pieces: [...rooms, ...ways, ...(lock ? [{ ...lock, id: ++id }] : [])] };
}

async function main() {
  const bundle = everything();
  const bed = await readLand();
  const keepOuts: readonly KeepOut[] = keptOpen(bundle, [0, 0]);
  const habitats = new Habitats(
    bundle.modules ?? [],
    () => 1,
    () => 0,
    keepOuts,
  );
  const ground = {
    heightAt: bed.heightAt.bind(bed),
    depthAt: ([, y]: Vec3) => Math.max(0, -y),
    blocked: () => false,
    sites: () => [],
  };
  const finds = bundle.discoveries.flatMap(({ location, deprecated }) =>
    location && !deprecated ? [location.position] : [],
  );
  const found: { site: Site; worth: number; flat: boolean }[] = [];
  const relief = ({ at: [x, y, z] }: Site) => {
    let [low, high] = [y, y];
    for (const r of [7, 14, ACROSS])
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const here = bed.heightAt(x + r * Math.cos(a), z + r * Math.sin(a), y + 9) ?? Infinity;
        [low, high] = [Math.min(low, here), Math.max(high, here)];
      }
    return high - low;
  };
  for (let x = -716; x <= 716; x += 9)
    for (let z = -716; z <= 716; z += 9)
      for (const site of levelsAt(bed, x + 4 * roll(x, z, 1), z + 4 * roll(x, z, 2))) {
        const near = finds.filter(([fx, fy, fz]) => {
          const far = Math.hypot(fx - site.at[0], fz - site.at[2]);
          return far > 14 && far < 95 && Math.abs(fy - site.at[1]) < 45;
        }).length;
        found.push({
          site,
          worth: Math.min(4, near) + roll(x, z, 3) * 1.4,
          flat: relief(site) < FLAT,
        });
      }
  found.sort((a, b) => b.worth - a.worth);
  const picked: Site[] = [];
  const layers = new Map<number, number>();
  const pick = (site: Site, most: number, home: typeof plain) => {
    const layer = Math.floor(-site.at[1] / LAYER);
    if ((layers.get(layer) ?? 0) >= most) return;
    const close = picked.some(
      ({ at }) =>
        Math.hypot(at[0] - site.at[0], at[2] - site.at[2]) < APART &&
        Math.abs(at[1] - site.at[1]) < 20,
    );
    if (close) return;
    const landing = land(habitats, home(habitats, site.at[1] < -85), site, ground);
    if (!landing || landing.lost.length) return;
    layers.set(layer, (layers.get(layer) ?? 0) + 1);
    picked.push(site);
  };
  for (const { site, flat } of found) if (flat) pick(site, WIDE, large);
  const wide = picked.length;
  for (const { site } of found) pick(site, EACH, plain);
  picked.sort((a, b) => b.at[1] - a.at[1]);
  const rows = picked.map(
    ({ at: [x, y, z], over }) =>
      `  [${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}, ${String(over)}],`,
  );
  writeFileSync(
    join(root, 'src/expedition/sinking/sites.ts'),
    `/** Made by tools/terrain/home-sites.ts. Do not edit it by hand. */
/** Places on the bottom of the sea that a home can come down on: x, y, z and metres of water. */
export const sites: readonly (readonly [x: number, y: number, z: number, over: number])[] = [
${rows.map((row) => row.replaceAll('.0,', ',').replace('.0]', ']')).join('\n')}
];
`,
  );
  console.log(
    found.length,
    'places,',
    picked.length,
    'picked,',
    wide,
    'wide',
    [...layers]
      .sort((a, b) => a[0] - b[0])
      .map(([n, count]) => `${String(n * LAYER)} m: ${String(count)}`)
      .join(', '),
  );
}
if (process.argv[1]?.endsWith('home-sites.ts')) await main();

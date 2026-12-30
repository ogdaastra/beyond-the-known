/**
 * Makes the land that the game streams from what is written in `land/`.
 *
 *   npx tsx tools/terrain/bake.ts            everything
 *   npx tsx tools/terrain/bake.ts 0,0 -1,0   only carve these tiles again, then join and finish all
 *                                            (0,0,under is the tile that lies below 0,0)
 *   … --rough                                stop before the finish, to look at the shapes alone
 *   … --quick                                finish only the tiles named, and leave the light as it is
 *                                            (the list of tiles is written anew all the same)
 *   … --carved                               carve only what has never been carved, for a change in what
 *                                            comes after that
 *   … --joined                               take the rock as the last run left it, and only finish
 *   … --quick --light                        the same, and then the light of everything
 */
import { fork } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { dampness } from './damp';
import { joinUp, readColumns, solidAt, topOf, type Columns } from './join';
import { keep, knit, untangle } from './knit';
import { land } from './land';
import { touches } from './land/hollow';
import { openAir } from './light';
import { finish, type Report } from './skin';
import { cache, carve, rawFile, save } from './voxels';
import { nameOf, TILE, type Tile } from './world';

const out = join(import.meta.dirname, '../../public/streamed');
const fileOf = ({ x, z, under }: Tile) =>
  `${under ? 'under' : 'land'}_${x < 0 ? 'w' : 'e'}${Math.abs(x)}_${z < 0 ? 'n' : 's'}${Math.abs(z)}.bin`;
/** Metres between the points of the coarse chart of open air. */
const AIR = 4;
/** The charts: the open land, and the hollow that lies under it. */
const CHARTS = {
  over: { file: 'air.bin', low: -64, high: 128 },
  under: { file: 'air_under.bin', low: -272, high: 8 },
} as const;
type Chart = keyof typeof CHARTS;

/** How open the air is here, up to 255. Below zero is rock, which takes after the air beside it. */
function airAt(columns: Columns, x: number, y: number, z: number): number {
  if (solidAt(columns, x, y, z)) return -1;
  const top = topOf(columns, x, z);
  // High over everything there is nothing to work out.
  if (top === null || y > top + 48) return 255;
  return Math.round(255 * openAir(columns, x, y, z));
}

interface Job {
  readonly step: 'carve' | 'untangle' | 'finish' | 'air';
  /** By name. */
  readonly tiles: readonly string[];
  readonly chart?: Chart;
}
const named = (names: readonly string[]) =>
  names.flatMap((name) => land.tiles.filter((tile) => nameOf(tile) === name));

/** Gives the points inside rock the light of the air next to them, so that no wall draws it down. */
function spread(chart: Int16Array, wide: number, deep: number): Uint8Array {
  let from = chart;
  for (let pass = 0; pass < 2; pass++) {
    const to = from.slice();
    for (let n = 0; n < from.length; n++) {
      if ((from[n] ?? 0) >= 0) continue;
      let [sum, count] = [0, 0];
      for (const step of [1, wide, wide * deep])
        for (const next of [n - step, n + step]) {
          const value = from[next] ?? -1;
          if (value < 0) continue;
          sum += value;
          count++;
        }
      if (count) to[n] = Math.round(sum / count);
    }
    from = to;
  }
  return Uint8Array.from(from, (value) => (value < 0 ? 0 : value));
}

async function work({ step, tiles, chart = 'over' }: Job): Promise<unknown> {
  if (step === 'carve') {
    for (const tile of named(tiles)) save(tile, carve(land, tile), rawFile(tile));
    return null;
  }
  if (step === 'untangle') {
    for (const tile of named(tiles)) keep(tile, untangle(land, tile));
    return null;
  }
  const columns = readColumns();
  if (step === 'air') {
    const { low, high } = CHARTS[chart];
    const parts: Record<string, number[]> = {};
    for (const tile of named(tiles)) {
      const { x, z } = tile;
      const values: number[] = [];
      for (let y = low; y < high; y += AIR)
        for (let k = 0; k < TILE; k += AIR)
          for (let i = 0; i < TILE; i += AIR)
            values.push(
              airAt(columns, x * TILE + i + AIR / 2, y + AIR / 2, z * TILE + k + AIR / 2),
            );
      parts[nameOf(tile)] = values;
    }
    return parts;
  }
  const damp = dampness(columns);
  const reports: Record<string, Report> = {};
  for (const tile of named(tiles))
    reports[nameOf(tile)] = await finish(land, columns, damp, tile, join(out, fileOf(tile)));
  return reports;
}

async function share(
  step: Job['step'],
  tiles: Job['tiles'],
  chart: Chart = 'over',
): Promise<Record<string, unknown>> {
  const all: Record<string, unknown> = {};
  const waiting = [...tiles];
  await Promise.all(
    Array.from({ length: Math.min(availableParallelism(), tiles.length) }, async () => {
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        const job: Job = { step, tiles: [next], chart };
        const result = await new Promise((resolve, reject) => {
          const child = fork(fileURLToPath(import.meta.url), [], {
            env: { ...process.env, BAKE: JSON.stringify(job) },
          });
          child.on('message', resolve);
          child.on('exit', (code) => {
            if (code) reject(new Error(`${step} failed on ${next}`));
            else resolve(null);
          });
        });
        Object.assign(all, result);
      }
    }),
  );
  return all;
}

const given = process.env['BAKE'];
if (given) {
  const result = await work(JSON.parse(given) as Job);
  process.send?.(result, () => process.exit(0));
} else {
  const begun = performance.now();
  const log = (text: string) => {
    console.log(`${((performance.now() - begun) / 1000).toFixed(1)} s  ${text}`);
  };
  mkdirSync(cache, { recursive: true });
  const every = land.tiles.map(nameOf);
  const asked = process.argv.slice(2).filter((arg) => /^-?\d+,-?\d+(,under)?$/.test(arg));
  const exists = (tile: Tile) => {
    try {
      return statSync(rawFile(tile)).size > 0;
    } catch {
      return false;
    }
  };
  const again = asked.length
    ? land.tiles.filter((tile) => asked.includes(nameOf(tile)) || !exists(tile)).map(nameOf)
    : every;
  if (!process.argv.includes('--joined')) {
    const uncarved = process.argv.includes('--carved')
      ? land.tiles.filter((tile) => !exists(tile)).map(nameOf)
      : again;
    await share('carve', uncarved);
    log(`carved ${uncarved.length} tiles`);
    // A string may run on into the next tile, so those round it are looked at again too.
    const beside = land.tiles.filter((tile) =>
      named(again).some(({ x, z }) => Math.abs(x - tile.x) < 2 && Math.abs(z - tile.z) < 2),
    );
    await share('untangle', beside.map(nameOf));
    log(`mended ${knit(land)} points`);
    joinUp(land);
    log('joined up');
  }
  if (!process.argv.includes('--rough')) {
    mkdirSync(out, { recursive: true });
    const wanted = new Set(land.tiles.map(fileOf));
    const charts = new Set<string>([...Object.values(CHARTS).map(({ file }) => file), 'waves.bin']);
    for (const file of readdirSync(out))
      if (file.endsWith('.bin') && !wanted.has(file) && !charts.has(file)) rmSync(join(out, file));
    const quick = process.argv.includes('--quick');
    const reports = (await share('finish', quick ? again : every)) as Record<string, Report>;
    for (const [key, { corners }] of Object.entries(reports))
      if (corners > 65535) throw new Error(`Too many corners in ${key}: ${corners}`);
    let bytes = 0;
    const totals = [0, 0, 0, 0];
    for (const [key, { bytes: size, corners, triangles }] of Object.entries(reports)) {
      bytes += size;
      triangles.forEach((n, i) => (totals[i] = (totals[i] ?? 0) + n));
      console.log(
        `  ${key}: ${corners} corners, ${triangles.join(' / ')} triangles, ${(size / 1024).toFixed(0)} kB`,
      );
    }
    log(`finished: ${totals.join(' / ')} triangles, ${(bytes / 1024).toFixed(0)} kB`);
    /** Nothing of it shows from far off. */
    const sunk = ({ high }: Tile) => high < -8;
    const layout = (air: unknown, airUnder: unknown) => {
      writeFileSync(
        join(out, 'world.json'),
        JSON.stringify(
          {
            start: 'arrival_basin',
            tiles: land.tiles.map((tile) => ({
              x: tile.x,
              z: tile.z,
              file: fileOf(tile),
              ...(tile.under && { under: true }),
              ...(!tile.under && sunk(tile) && { deep: true }),
            })),
            air,
            airUnder,
            water: land.water,
          },
          null,
          2,
        ) + '\n',
      );
    };
    if (quick && !process.argv.includes('--light')) {
      const old = JSON.parse(readFileSync(join(out, 'world.json'), 'utf8')) as Record<
        'air' | 'airUnder',
        unknown
      >;
      layout(old.air, old.airUnder);
      process.exit(0);
    }
    /** Puts the charts of some tiles together into one box, and gives where that is. */
    async function sketch(tiles: readonly Tile[], kind: Chart) {
      const { file, low, high } = CHARTS[kind];
      const parts = (await share('air', tiles.map(nameOf), kind)) as Record<string, number[]>;
      const xs = tiles.map(({ x }) => x),
        zs = tiles.map(({ z }) => z);
      const x0 = Math.min(...xs),
        z0 = Math.min(...zs);
      const n = TILE / AIR;
      const wide = (Math.max(...xs) + 1 - x0) * n,
        deep = (Math.max(...zs) + 1 - z0) * n,
        tall = (high - low) / AIR;
      // Off the chart it is open above the ground, and solid under it.
      const chart = new Int16Array(wide * deep * tall).fill(kind === 'over' ? 255 : -1);
      for (const tile of tiles) {
        const { x, z } = tile;
        const part = parts[nameOf(tile)] ?? [];
        for (let j = 0; j < tall; j++)
          for (let k = 0; k < n; k++)
            for (let i = 0; i < n; i++)
              chart[(j * deep + (z - z0) * n + k) * wide + (x - x0) * n + i] =
                part[(j * n + k) * n + i] ?? 255;
      }
      const packed = gzipSync(spread(chart, wide, deep), { level: 9 });
      writeFileSync(join(out, file), packed);
      log(`charted the air ${kind} the ground: ${(packed.byteLength / 1024).toFixed(0)} kB`);
      return {
        file,
        min: [x0 * TILE, low, z0 * TILE],
        size: [wide, tall, deep],
        pitch: AIR,
      };
    }
    const top = land.tiles.filter(({ under }) => !under);
    const beneath = land.tiles.filter(({ x, z }) =>
      touches(x * TILE, z * TILE, (x + 1) * TILE, (z + 1) * TILE),
    );
    const inHall = beneath.filter(
      (tile, i) =>
        tile.x >= -4 &&
        tile.z >= -2 &&
        beneath.findIndex(({ x, z }) => x === tile.x && z === tile.z) === i,
    );
    const air = await sketch(top, 'over'),
      airUnder = await sketch(inHall, 'under');
    layout(air, airUnder);
  }
}

/**
 * Makes the land that the game streams from what is written in `land/`.
 *
 *   npx tsx tools/terrain/bake.ts            everything
 *   npx tsx tools/terrain/bake.ts 0,0 -1,0   only carve these tiles again, then join and finish all
 *   … --rough                                stop before the finish, to look at the shapes alone
 *   … --quick                                finish only the tiles named, and leave the light as it is
 */
import { fork } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { dampness } from './damp';
import { joinUp, readColumns, solidAt, topOf, type Columns } from './join';
import { land } from './land';
import { openAir } from './light';
import { finish, type Report } from './skin';
import { cache, carve, save, voxelFile } from './voxels';
import { TILE } from './world';

const out = join(import.meta.dirname, '../../public/streamed');
const nameOf = (x: number, z: number) =>
  `land_${x < 0 ? 'w' : 'e'}${Math.abs(x)}_${z < 0 ? 'n' : 's'}${Math.abs(z)}.bin`;
/** Metres between the points of the coarse chart of open air. */
const AIR = 4;
const AIR_LOW = -64,
  AIR_HIGH = 128;

/** How open the air is here, up to 255. Below zero is rock, which takes after the air beside it. */
function airAt(columns: Columns, x: number, y: number, z: number): number {
  if (solidAt(columns, x, y, z)) return -1;
  const top = topOf(columns, x, z);
  // High over everything there is nothing to work out.
  if (top === null || y > top + 48) return 255;
  return Math.round(255 * openAir(columns, x, y, z));
}

interface Job {
  readonly step: 'carve' | 'finish' | 'air';
  readonly tiles: readonly (readonly [number, number])[];
}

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

async function work({ step, tiles }: Job): Promise<unknown> {
  if (step === 'carve') {
    for (const [x, z] of tiles) {
      const tile = land.tiles.find((t) => t.x === x && t.z === z);
      if (tile) save(x, z, carve(land, tile));
    }
    return null;
  }
  const columns = readColumns();
  if (step === 'air') {
    const parts: Record<string, number[]> = {};
    for (const [x, z] of tiles) {
      const values: number[] = [];
      for (let y = AIR_LOW; y < AIR_HIGH; y += AIR)
        for (let k = 0; k < TILE; k += AIR)
          for (let i = 0; i < TILE; i += AIR)
            values.push(
              airAt(columns, x * TILE + i + AIR / 2, y + AIR / 2, z * TILE + k + AIR / 2),
            );
      parts[`${x},${z}`] = values;
    }
    return parts;
  }
  const damp = dampness(columns);
  const reports: Record<string, Report> = {};
  for (const [x, z] of tiles)
    reports[`${x},${z}`] = await finish(land, columns, damp, x, z, join(out, nameOf(x, z)));
  return reports;
}

async function share(step: Job['step'], tiles: Job['tiles']): Promise<Record<string, unknown>> {
  const all: Record<string, unknown> = {};
  const waiting = [...tiles];
  await Promise.all(
    Array.from({ length: Math.min(availableParallelism(), tiles.length) }, async () => {
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        const job: Job = { step, tiles: [next] };
        const result = await new Promise((resolve, reject) => {
          const child = fork(fileURLToPath(import.meta.url), [], {
            env: { ...process.env, BAKE: JSON.stringify(job) },
          });
          child.on('message', resolve);
          child.on('exit', (code) => {
            if (code) reject(new Error(`${step} failed on ${next?.join() ?? ''}`));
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
  const every = land.tiles.map(({ x, z }) => [x, z] as const);
  const asked = process.argv.slice(2).filter((arg) => /^-?\d+,-?\d+$/.test(arg));
  const exists = (x: number, z: number) => {
    try {
      return statSync(voxelFile(x, z)).size > 0;
    } catch {
      return false;
    }
  };
  const again = asked.length
    ? every.filter(([x, z]) => asked.includes(`${x},${z}`) || !exists(x, z))
    : every;
  await share('carve', again);
  log(`carved ${again.length} tiles`);
  joinUp(land);
  log('joined up');
  if (!process.argv.includes('--rough')) {
    mkdirSync(out, { recursive: true });
    const wanted = new Set(every.map(([x, z]) => nameOf(x, z)));
    for (const file of readdirSync(out))
      if (file.endsWith('.bin') && !wanted.has(file) && file !== 'air.bin') rmSync(join(out, file));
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
    if (quick) process.exit(0);
    const parts = (await share('air', every)) as Record<string, number[]>;
    const xs = every.map(([x]) => x),
      zs = every.map(([, z]) => z);
    const x0 = Math.min(...xs),
      z0 = Math.min(...zs);
    const n = TILE / AIR;
    const wide = (Math.max(...xs) + 1 - x0) * n,
      deep = (Math.max(...zs) + 1 - z0) * n,
      tall = (AIR_HIGH - AIR_LOW) / AIR;
    const chart = new Int16Array(wide * deep * tall).fill(255);
    for (const [x, z] of every) {
      const part = parts[`${x},${z}`] ?? [];
      for (let j = 0; j < tall; j++)
        for (let k = 0; k < n; k++)
          for (let i = 0; i < n; i++)
            chart[(j * deep + (z - z0) * n + k) * wide + (x - x0) * n + i] =
              part[(j * n + k) * n + i] ?? 255;
    }
    const packed = gzipSync(spread(chart, wide, deep), { level: 9 });
    writeFileSync(join(out, 'air.bin'), packed);
    log(`charted the open air: ${(packed.byteLength / 1024).toFixed(0)} kB`);
    writeFileSync(
      join(out, 'world.json'),
      JSON.stringify(
        {
          start: 'arrival_basin',
          tiles: every.map(([x, z]) => ({ x, z, file: nameOf(x, z) })),
          air: {
            file: 'air.bin',
            min: [x0 * TILE, AIR_LOW, z0 * TILE],
            size: [wide, tall, deep],
            pitch: AIR,
          },
          water: land.water,
        },
        null,
        2,
      ) + '\n',
    );
  }
}

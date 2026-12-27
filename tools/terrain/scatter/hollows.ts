/**
 * Lays something in the caves between the shelf and the deep, and at their mouths. Some of them hold
 * a lot and some hold nothing, so that it is worth a look and never certain.
 *
 *   npx tsx tools/terrain/scatter/hollows.ts           rewrites the ends of content/deposits
 *   npx tsx tools/terrain/scatter/hollows.ts --look    only says what it would do
 *   npx prettier --write content/deposits              afterwards
 *
 * It only ever writes the sites after those in `outside`, so nothing older gets a new number. To add
 * more once players have been there, raise those numbers first.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Vec3 } from '../../../src/contracts';
import { farPlaces } from '../../../src/world/far-places';
import { streams } from '../../../src/world/passages/plan';
import { waysides } from '../../../src/world/wayside/plan';
import { carriedBack, inPylon } from '../../fragments/open-water';
import { survey } from '../reach';
import { dens, inside } from './dens';
import { seats, type Lie } from './lie';
import { materials } from './materials';
import { outside } from './settled';
import { readLand, roll, spotAt, type Spot } from './survey';

type Site = [x: number, z: number, size: number, below?: number];
interface Deposit {
  readonly id: string;
  sites: Site[];
}
interface Cave {
  readonly near: readonly [x: number, z: number, r: number];
  /** A level under its roof, for what lies inside. Left out, it is the open bed at a mouth. */
  readonly below?: number;
  /** Metres under the surface, from and to. */
  readonly depth: readonly [number, number];
  readonly holds: readonly (readonly [kind: string, lie: Lie, count: number])[];
}

const caves: readonly Cave[] = [
  // Along the old river, away from where the water runs.
  {
    ...{ near: [-14, 44, 24], below: -34, depth: [38, 50] },
    holds: [
      ['abyss_floss', 'stand', 5],
      ['sponge_glass', 'stand', 3],
      ['weightstone', 'stand', 3],
    ],
  },
  {
    ...{ near: [-2, 196, 26], below: -34, depth: [38, 50] },
    holds: [
      ['black_nodule', 'bed', 5],
      ['ring_stone', 'bed', 3],
    ],
  },
  {
    ...{ near: [8, 344, 25], below: -34, depth: [38, 50] },
    holds: [
      ['lamp_tallow', 'bed', 6],
      ['abyss_floss', 'stand', 4],
    ],
  },
  // From one place near the shore to the next.
  { near: [-232, -178, 10], below: -30, depth: [30, 42], holds: [['sponge_glass', 'stand', 4]] },
  {
    ...{ near: [-354, -142, 18], below: -36, depth: [34, 44] },
    holds: [
      ['tide_pearl', 'bed', 4],
      ['ring_stone', 'bed', 2],
    ],
  },
  { near: [530, 80, 28], below: -33, depth: [33, 44], holds: [['abyss_floss', 'stand', 4]] },
  { near: [530, 34, 16], below: -31, depth: [31, 44], holds: [['weightstone', 'stand', 3]] },
  // Through the edge of the shelf.
  {
    ...{ near: [-164, -204, 14], below: -40, depth: [40, 58] },
    holds: [
      ['weightstone', 'stand', 3],
      ['ring_stone', 'bed', 2],
    ],
  },
  { near: [44, -268, 22], below: -33, depth: [32, 42], holds: [['sponge_glass', 'stand', 4]] },
  {
    ...{ near: [-340, -236, 20], below: -36, depth: [38, 50] },
    holds: [
      ['abyss_floss', 'stand', 5],
      ['black_nodule', 'bed', 3],
    ],
  },
  {
    ...{ near: [-324, -294, 20], below: -57, depth: [58, 69.5] },
    holds: [
      ['citron_spar', 'vein', 5],
      ['trench_iron', 'vein', 4],
    ],
  },
  { near: [544, -118, 19], below: -40, depth: [40, 54], holds: [['lamp_tallow', 'bed', 4]] },
  // One or two at a mouth, where somebody who swims by can see them.
  { near: [-74, -116, 14], depth: [28, 48], holds: [['weightstone', 'stand', 2]] },
  { near: [-164, -204, 26], depth: [36, 50], holds: [['black_nodule', 'bed', 2]] },
  { near: [-348, -128, 20], depth: [30, 44], holds: [['tide_pearl', 'bed', 2]] },
  { near: [520, -14, 20], depth: [28, 44], holds: [['weightstone', 'stand', 2]] },
  { near: [-340, -252, 16], depth: [32, 50], holds: [['abyss_floss', 'stand', 2]] },
  { near: [-148, -216, 20], depth: [45, 69], holds: [['abyss_floss', 'stand', 3]] },
];

/** Metres from the middle of running water at which somebody can stay to take something. */
const STILL = 10.5;

const content = join(import.meta.dirname, '../../../content');
const read = (path: string): unknown => JSON.parse(readFileSync(join(content, path), 'utf8'));
const list = (folder: string) =>
  readdirSync(join(content, folder)).filter((file) => file.endsWith('.json'));
const all = <T>(folder: string): T[] =>
  list(folder).flatMap((file) => read(`${folder}/${file}`) as T[]);
const round = (v: number, by = 10) => Math.round(v * by) / by;

const land = await readLand();
const reach = await survey([16, 8, 80]);
const files = list('deposits').map((file) => ({
  file,
  deposits: read(`deposits/${file}`) as Deposit[],
}));
const everything = new Map(files.flatMap(({ deposits }) => deposits).map((d) => [d.id, d]));

/** What has to stay clear, and how wide it is. */
const taken: (readonly [...Vec3, clear: number])[] = [];
const floor = (x: number, z: number, below?: number) => land.heightAt(x, z, below) ?? 0;
for (const { id, sites } of everything.values()) {
  sites.length = outside[id] ?? sites.length;
  for (const [x, z, , below] of sites) taken.push([x, floor(x, z, below), z, 2.2]);
}
for (const { at, below } of all<{ at: [number, number]; below?: number }>('salvage'))
  taken.push([at[0], floor(at[0], at[1], below), at[1], 5]);
for (const { pieces } of all<{ pieces: { at: Vec3 }[] }>('fragments'))
  for (const { at } of pieces) taken.push([...at, 2]);
for (const { location } of all<{ location?: { position: Vec3 } }>('discoveries'))
  if (location) taken.push([...location.position, 3.6]);
for (const { at } of waysides) taken.push([...at, 4]);
for (const { at, y, radius } of farPlaces) taken.push([at[0], y, at[1], radius + 0.8]);
const lived = dens();
const running = streams.flatMap(({ line }) =>
  line.slice(1).flatMap(([bx, by, bz], i) => {
    const [ax, ay, az] = line[i] ?? [bx, by, bz];
    return [0, 0.2, 0.4, 0.6, 0.8, 1].map((t): Vec3 => [
      ax + (bx - ax) * t,
      ay + (by - ay) * t,
      az + (bz - az) * t,
    ]);
  }),
);

/** The ground at a point of a cave, if something can lie there and be fetched. */
function lies({ near, below, depth }: Cave, x: number, z: number): Spot | null {
  if (Math.hypot(x - near[0], z - near[1]) > near[2]) return null;
  const spot = spotAt(land, x, z, below);
  if (!spot || spot.roofed !== (below !== undefined) || spot.up < 0.76) return null;
  const { y } = spot;
  if (-y < depth[0] || -y > depth[1] || !reach.reaches(x, y, z)) return null;
  if (carriedBack(x, z) || inPylon(x, y, z, 1.5)) return null;
  if (lived.some((den) => inside(den, [x, y, z]) < den.ground + 2)) return null;
  if (running.some((at) => Math.hypot(at[0] - x, at[1] - y, at[2] - z) < STILL)) return null;
  const clash = taken.some(
    ([tx, ty, tz, clear]) => Math.hypot(tx - x, tz - z) < clear && Math.abs(ty - y) < 9,
  );
  return clash ? null : spot;
}

let short = 0;
for (const cave of caves) {
  const { near, below, holds } = cave;
  const [mx, mz, r] = near;
  const middles: Spot[] = [];
  const said: string[] = [];
  for (const [n, [kind, lie, count]] of holds.entries()) {
    const id = `dep_${kind}`;
    const deposit = everything.get(id);
    if (!deposit || outside[id] === undefined) throw new Error(`${id} is not in settled.ts`);
    let best: Spot | undefined;
    let most = -Infinity;
    for (let u = -r; u <= r; u += 1.3)
      for (let v = -r; v <= r; v += 1.3) {
        const spot = lies(cave, round(mx + u), round(mz + v));
        if (!spot) continue;
        const apart = Math.min(...middles.map((m) => Math.hypot(m.x - spot.x, m.z - spot.z)), 12);
        // Against a wall, and each kind in a corner of its own.
        const worth = 0.12 * apart + Math.min(1, 0.4 * spot.wall) + 0.5 * roll(spot.x, spot.z, n);
        if (worth > most) [best, most] = [spot, worth];
      }
    let left = count;
    const { size: [, large = 1.2] = [], room = 0 } = materials[id] ?? {};
    const lay = ({ x, y, z, roofed }: Spot) => {
      const size = round(large * (0.72 + 0.28 * roll(x, z, 31)), 100);
      deposit.sites.push(roofed ? [x, z, size, round(y + 1.8)] : [x, z, size]);
      taken.push([x, y, z, Math.max(1.45, room)]);
      left--;
    };
    if (best) {
      const { x, y, z } = best;
      middles.push(best);
      lay(best);
      for (let turn = 0; turn < 8 && left; turn++)
        for (const [sx, sz] of seats(
          turn % 2 ? 'bed' : lie,
          best,
          1000 * roll(x, z, turn),
          (a, b) => floor(a, b, below),
        )) {
          if (!left) break;
          const next = lies(cave, round(sx), round(sz));
          if (next && Math.abs(next.y - y) < 4) lay(next);
        }
    }
    short += left;
    said.push(`${kind} ${count - left}/${count}`);
  }
  console.log(`${mx}, ${mz}: ${said.join(', ')}`);
}
if (short) console.log(`SHORT of ${short}`);
if (!process.argv.includes('--look'))
  for (const { file, deposits } of files) {
    if (!deposits.some(({ id }) => id in outside)) continue;
    // Prettier leaves an object on one line only if it finds it there.
    const text = JSON.stringify(deposits, null, 2).replace(
      /\{\s+"item": ("\w+"),\s+"count": (\d+)\s+\}/g,
      '{ "item": $1, "count": $2 }',
    );
    writeFileSync(join(content, 'deposits', file), `${text}\n`);
  }

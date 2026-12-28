/**
 * Finds long, level stretches of the open sea bed with nothing on them, where something very large
 * could come to lie: `src/wildlife/resting.ts`.
 *
 *   npx tsx tools/terrain/scatter/resting.ts          writes it
 *   npx tsx tools/terrain/scatter/resting.ts --look   only says what it would do
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { regionOf, type Shaped } from '../../../src/world/patches';
import { carriedBack, inPylon } from '../../fragments/open-water';
import { survey } from '../reach';
import { settled } from './settled';
import { readLand, spotAt } from './survey';

type Point = [x: number, y: number, z: number];
const { abs, cos, hypot, max, min, PI, sin } = Math;
/** Metres from its middle to either end, and to either side. */
const [LONG, WIDE] = [21, 8];
/** How deep the middle of it may be: where the daylight gives out, or on the bed below the slopes. */
const DEPTHS = [
  { from: -68, to: -32, most: 12 },
  { from: -108, to: -76, most: 5 },
] as const;
const APART = 140;

const content = join(import.meta.dirname, '../../../content');
const all = <T>(folder: string): T[] =>
  readdirSync(join(content, folder))
    .filter((file) => file.endsWith('.json'))
    .flatMap((file) => JSON.parse(readFileSync(join(content, folder, file), 'utf8')) as T | T[]);
const land = await readLand();
const reach = await survey([16, 8, 80]);
const floor = (x: number, z: number, below?: number) => land.heightAt(x, z, below) ?? 0;

const { farPlaces } = await import('../../../src/world/far-places');
const taken: (readonly [...Point, clear: number])[] = farPlaces.map(({ at, y, radius }) => [
  ...([at[0], y, at[1]] as const),
  radius,
]);
for (const { id, sites } of all<{ id: string; sites: [number, number, number, number?][] }>(
  'deposits',
))
  for (const [x, z, , below] of sites.slice(0, settled[id])) taken.push([x, floor(x, z, below), z, 1.5]); // prettier-ignore
for (const { at, below } of all<{ at: [number, number]; below?: number }>('salvage'))
  taken.push([at[0], floor(at[0], at[1], below), at[1], 2]);
for (const { pieces } of all<{ pieces: { at: Point }[] }>('fragments'))
  for (const { at } of pieces) taken.push([...at, 2]);
for (const { location } of all<{ location?: { position: Point; radius: number } }>('discoveries'))
  if (location) taken.push([...location.position, 5]);
for (const { grounds = [] } of all<{ grounds?: { at: Point; radius: number }[] }>('creatures'))
  for (const { at, radius } of grounds) if (radius < 60) taken.push([...at, min(14, radius)]);

/** How far the bed is from one even slope under it, or null where it cannot lie. */
function lies(x: number, y: number, z: number, heading: number) {
  const [s, c] = [sin(heading), cos(heading)];
  const at = (u: number, v: number) => floor(x + u * s + v * c, z + u * c - v * s);
  const tilt = (at(LONG, 0) - at(-LONG, 0)) / (2 * LONG);
  const lean = (at(0, WIDE) - at(0, -WIDE)) / (2 * WIDE);
  if (abs(tilt) > 0.12 || abs(lean) > 0.14) return null;
  let off = 0;
  for (let u = -LONG; u <= LONG; u += 3)
    for (let v = -WIDE; v <= WIDE; v += 2) {
      const from = at(u, v) - (y + tilt * u + lean * v);
      // A hump would come up through it, and a hollow only fills with shadow.
      off = max(off, from > 0 ? from : -0.6 * from);
      if (off > 1.4) return null;
    }
  for (const [tx, ty, tz, clear] of taken) {
    if (abs(ty - y) > 25) continue;
    const [dx, dz] = [tx - x, tz - z];
    const [u, v] = [abs(dx * s + dz * c), abs(dx * c - dz * s)];
    if (u < LONG + clear && v < WIDE + clear) return null;
  }
  return { off: off + 3 * abs(lean) + 2 * abs(tilt), tilt, lean };
}

/** There has to be room for it to go round overhead first. */
const open = (x: number, z: number) =>
  Array.from({ length: 48 }, (_, i) => {
    const r = [16, 26, 34][i % 3] ?? 0;
    return floor(x + r * sin(i * 0.4), z + r * cos(i * 0.4));
  }).every((y) => y < -21);

interface Found {
  readonly at: Point;
  readonly heading: number;
  readonly off: number;
}
const found: Found[] = [];
let looked = 0;
for (let z = -740; z <= 740; z += 7)
  for (let x = -740; x <= 740; x += 7) {
    const y = land.heightAt(x, z);
    if (y === null || !DEPTHS.some(({ from, to }) => y >= from && y <= to)) continue;
    if (carriedBack(x, z) || inPylon(x, y, z, 26) || !reach.reaches(x, y, z)) continue;
    const spot = spotAt(land, x, z);
    if (!spot || spot.up < 0.95 || spot.roofed || spot.open < 0.85 || !open(x, z)) continue;
    looked++;
    let best: Found | null = null;
    for (let i = 0; i < 12; i++) {
      const heading = (i / 12) * PI;
      const one = lies(x, y, z, heading);
      if (one && (!best || one.off < best.off)) best = { at: [x, y, z], heading, off: one.off };
    }
    if (best) found.push(best);
  }
// Closer to the middle of the map, where people live, a slightly worse one will do.
const worth = ({ at, off }: Found) => off + hypot(at[0], at[2]) / 500;
found.sort((a, b) => worth(a) - worth(b));
const regions = all<Shaped & { id: string }>('regions');
const chosen: Found[] = [];
for (const { from, to, most } of DEPTHS) {
  const own = found.filter(({ at }) => at[1] >= from && at[1] <= to);
  let left: number = most;
  for (const one of own) {
    if (!left) break;
    if (chosen.some(({ at }) => hypot(at[0] - one.at[0], at[2] - one.at[2]) < APART)) continue;
    chosen.push(one);
    left--;
  }
}
console.log(`${looked} looked at, ${found.length} would do`);
for (const { at, heading, off } of chosen)
  console.log(at.map((v) => v.toFixed(1)).join(' '), heading.toFixed(2), off.toFixed(2), regionOf(regions, ...at)?.id); // prettier-ignore
if (!process.argv.includes('--look')) {
  const round = (v: number, by: number) => Math.round(v * by) / by;
  const sites = chosen.map(({ at, heading }) => ({
    at: [at[0], round(at[1], 10), at[2]],
    // Its head lies uphill of its tail, or as good as.
    heading: round(
      floor(at[0] + 20 * sin(heading), at[2] + 20 * cos(heading)) >= at[1] ? heading : heading + PI,
      100,
    ),
  }));
  writeFileSync(
    join(import.meta.dirname, '../../../src/wildlife/resting.ts'),
    `import type { Vec3 } from '../contracts';\n\n/** A long level stretch of the open bed, and which way something would lie on it. */\nexport interface Resting {\n  readonly at: Vec3;\n  readonly heading: number;\n}\n\n/** Written by tools/terrain/scatter/resting.ts. */\nexport const restings: readonly Resting[] = ${JSON.stringify(sites, null, 2)};\n`,
  );
}

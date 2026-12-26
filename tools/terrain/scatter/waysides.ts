/**
 * Finds room for the small natural places of `src/world/wayside`: in the widest gaps of the sea or
 * of the dry land, and only where the ground gives a reason for them.
 *
 *   npx tsx tools/terrain/scatter/waysides.ts          writes src/world/wayside/places.ts
 *   npx tsx tools/terrain/scatter/waysides.ts --land   the same for those on dry land
 *   npx tsx tools/terrain/scatter/waysides.ts --look   only says what it would do
 *
 * Run `stretches.ts` after it, which lays materials beside them and in what is still empty.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { regionOf, type Shaped } from '../../../src/world/patches';
import {
  stances,
  waysideKinds,
  waysides,
  type Wayside,
  type WaysideKind,
} from '../../../src/world/wayside/plan';
import { carriedBack, inPylon } from '../../fragments/open-water';
import { survey } from '../reach';
import { dryGround, fill, openBed } from './gaps';
import { settled } from './settled';
import { readLand, roll, spotAt, type Spot } from './survey';

type Point = [x: number, y: number, z: number];

const content = join(import.meta.dirname, '../../../content');
const all = <T>(folder: string): T[] =>
  readdirSync(join(content, folder))
    .filter((file) => file.endsWith('.json'))
    .flatMap((file) => JSON.parse(readFileSync(join(content, folder, file), 'utf8')) as T | T[]);
const round = (v: number, by = 10) => Math.round(v * by) / by;
const land = await readLand();
const reach = await survey([16, 8, 80]);
const floor = (x: number, z: number, below?: number) => land.heightAt(x, z, below) ?? 0;

const dry = process.argv.includes('--land');
const ashore: readonly WaysideKind[] = ['split', 'coil'];
const kinds = waysideKinds.filter((kind) => ashore.includes(kind) === dry);
/** Those of the other half stay where they are. */
const kept = waysides.filter(({ kind }) => !kinds.includes(kind));

/** Its own places are left out of what has to stay clear, so that it can be run again. */
const { farPlaces } = await import('../../../src/world/far-places');
const { footprints } = await import('../../../src/world/wayside/plan');
const own = new Set<unknown>(footprints);
const taken: (readonly [...Point, clear: number])[] = farPlaces
  .filter((place) => !own.has(place))
  .map(({ at, y, radius }) => [at[0], y, at[1], radius]);
for (const { at, size, kind } of kept) taken.push([...at, size * Math.hypot(...stances[kind])]);
const worthwhile: Point[] = kept.map(({ at }) => [...at]);
for (const { id, sites } of all<{ id: string; sites: [number, number, number, number?][] }>(
  'deposits',
))
  for (const [x, z, , below] of sites.slice(0, settled[id])) worthwhile.push([x, floor(x, z, below), z]); // prettier-ignore
for (const { at, below } of all<{ at: [number, number]; below?: number }>('salvage'))
  worthwhile.push([at[0], floor(at[0], at[1], below), at[1]]);
for (const { pieces } of all<{ pieces: { at: Point }[] }>('fragments'))
  worthwhile.push(...pieces.map(({ at }) => at));
for (const { location } of all<{ location?: { position: Point } }>('discoveries'))
  if (location) worthwhile.push(location.position);
for (const at of worthwhile) taken.push([...at, 2]);
// Animals that keep a piece of ground to themselves, and herds that lie down on theirs.
for (const { grounds = [] } of all<{ grounds?: { at: Point; radius: number }[] }>('creatures'))
  for (const { at, radius } of grounds) taken.push([...at, Math.min(9, radius)]);

const within = (v: number, low: number, high: number) => v >= low && v <= high;
const soft = ({ kind }: Spot) => kind === 'sand' || kind === 'gravel' || kind === 'mud';
/** How well a place suits one of them, and nothing at 0. */
const suits: Readonly<Record<WaysideKind, (spot: Spot) => number>> = {
  // Where there were woods before the sea came in, and soil enough to have held one up.
  timber: (s) => +(within(s.y, -34, -5) && s.up > 0.93 && s.open > 0.8) * (soft(s) ? 1 : 0.6),
  // Along the slopes, where the rock is thin enough for hot water to have come through once.
  flues: (s) => +(within(s.y, -150, -38) && s.up > 0.88) * (0.5 + 0.2 * Math.min(3, s.drop)),
  // They need something to have come down from.
  slabs: (s) => +(within(s.y, -120, -6) && s.up > 0.84 && s.wall > 1.6) * Math.min(1, s.wall / 4),
  // Sand to screw them into, out of the run of the water.
  eggs: (s) => +(within(s.y, -32, -7) && s.up > 0.92 && s.kind === 'sand') * (1.3 - s.open + 0.1 * s.wall), // prettier-ignore
  sorted: (s) => +(within(s.y, -75, -6) && s.up > 0.93) * (0.5 + 0.1 * s.wall),
  // Worn out of the rock, and left lying where the ground is level enough.
  split: (s) => +(s.y > 6 && s.up > 0.93 && s.open > 0.8) * (soft(s) ? 0.6 : 1),
  // At the foot of the beds that they were in.
  coil: (s) => +(s.y > 4 && s.up > 0.92 && s.kind !== 'sand') * (0.4 + 0.2 * Math.min(3, s.wall)),
};
const many: Readonly<Record<WaysideKind, number>> = {
  timber: 16,
  flues: 16,
  slabs: 18,
  eggs: 12,
  sorted: 12,
  split: 9,
  coil: 8,
};

/** Which way it lies, along the slope, and how far its ground is from being level. */
function lie({ x, y, z }: Spot, [along, across]: readonly [number, number]) {
  const slope = [floor(x + 2, z) - floor(x - 2, z), floor(x, z + 2) - floor(x, z - 2)] as const;
  const level =
    Math.hypot(...slope) < 0.15 ? 6.28 * roll(x, z, 21) : Math.atan2(-slope[0], -slope[1]);
  const [c, s] = [Math.cos(level), Math.sin(level)];
  let off = 0;
  for (const [u, v] of [
    [1, 0],
    [-1, 0],
    [0.5, 0],
    [-0.5, 0],
    [0, 1],
    [0, -1],
    [0.7, 0.7],
    [-0.7, 0.7],
    [0.7, -0.7],
    [-0.7, -0.7],
  ] as const) // prettier-ignore
  {
    const [a, b] = [u * along, v * across];
    const at = (k: number) => floor(x + k * (a * c + b * s), z + k * (b * c - a * s));
    // How far it is from the plane through the middle of it.
    off = Math.max(off, Math.abs((at(1) + at(-1)) / 2 - y), Math.abs(at(1) - y) * 0.35);
  }
  return { heading: level, off };
}

const beds = (dry ? dryGround(land) : openBed(land)).filter(({ at }) => reach.reaches(...at));
for (const at of worthwhile) fill(beds, at);
const regions = all<Shaped & { id: string }>('regions');
const chosen: Wayside[] = [];
const count = (kind: WaysideKind) => chosen.filter((one) => one.kind === kind).length;
const done = new Set<unknown>();
const wanted = kinds.reduce((sum, kind) => sum + many[kind], 0);
while (chosen.length < wanted) {
  const widest = beds.reduce<(typeof beds)[number] | null>(
    (a, b) => (done.has(b) || (a && a.gap >= b.gap) ? a : b),
    null,
  );
  if (!widest || widest.gap < (dry ? 24 : 30)) break;
  const [cx, , cz] = widest.at;
  let best: { kind: WaysideKind; spot: Spot; heading: number } | undefined;
  let most = 0;
  for (let i = 0; i < 160; i++) {
    const [a, r] = [6.28 * roll(cx, cz, i), 0.62 * widest.gap * Math.sqrt(roll(cz, cx, i))];
    const [x, z] = [round(cx + r * Math.cos(a)), round(cz + r * Math.sin(a))];
    const y = floor(x, z);
    if (
      (dry ? y < 3 : y > -5) ||
      carriedBack(x, z) ||
      inPylon(x, y, z, 6) ||
      !reach.reaches(x, y, z)
    )
      continue;
    if (taken.some(([tx, ty, tz, clear]) => y - ty < 60 && Math.hypot(tx - x, tz - z) < clear + 4.5)) continue; // prettier-ignore
    const spot = spotAt(land, x, z);
    if (!spot) continue;
    for (const kind of kinds) {
      const left = 1 - count(kind) / many[kind];
      const fit = left > 0 ? suits[kind](spot) : 0;
      if (!fit) continue;
      const near = Math.min(...chosen.filter((one) => one.kind === kind).map(({ at }) => Math.hypot(at[0] - x, at[2] - z)), Infinity); // prettier-ignore
      if (near < 130) continue;
      const worth = fit * (0.3 + left) * (0.6 + 0.8 * roll(x, z, 23));
      if (worth <= most) continue;
      const { heading, off } = lie(spot, stances[kind]);
      if (off < (kind === 'slabs' ? 0.75 : 0.4)) [best, most] = [{ kind, spot, heading }, worth];
    }
  }
  if (!best) {
    done.add(widest);
    continue;
  }
  const { kind, spot, heading } = best;
  const at: Point = [spot.x, round(spot.y), spot.z];
  const flip = roll(spot.x, spot.z, 27) < 0.5 ? Math.PI : 0;
  chosen.push({
    kind,
    look: count(kind) % 2 ? 1 : 0,
    at,
    heading: round((heading + flip) % 6.28, 100),
    size: round(0.86 + 0.34 * roll(spot.x, spot.z, 25), 100),
    ...(regionOf(regions, ...at)?.id === 'the_fracture' && { red: true as const }),
  });
  taken.push([...at, 6]);
  fill(beds, at);
}
console.log(kinds.map((kind) => `${kind} ${count(kind)}`).join(', '));
console.log(
  chosen
    .map(({ at }) => at[1])
    .sort((a, b) => b - a)
    .join(' '),
);
if (!process.argv.includes('--look'))
  writeFileSync(
    join(import.meta.dirname, '../../../src/world/wayside/places.ts'),
    `import type { Wayside } from './plan';\n\n/** Written by tools/terrain/scatter/waysides.ts. */\nexport const places: readonly Wayside[] = ${JSON.stringify(dry ? [...kept, ...chosen] : [...chosen, ...kept], null, 2)};\n`,
  );

/**
 * Fills the long empty stretches of the sea, or of the dry land: looks for the widest of them, and
 * lays something there that belongs on such ground.
 *
 *   npx tsx tools/terrain/scatter/stretches.ts           rewrites the ends of content/deposits
 *   npx tsx tools/terrain/scatter/stretches.ts --land    the same on dry land
 *   npx tsx tools/terrain/scatter/stretches.ts --look    only says what it would do
 *   npx prettier --write content/deposits                afterwards
 *
 * It only ever writes the sites after those in `settled`, so nothing older gets a new number. Once
 * players have been there, these are as fixed as the rest. To add more, start from new numbers.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { farPlaces } from '../../../src/world/far-places';
import { waysides } from '../../../src/world/wayside/plan';
import { carriedBack, inPylon } from '../../fragments/open-water';
import { survey } from '../reach';
import { dryGround, fill, gapAt, openBed, type Bed } from './gaps';
import { materials } from './materials';
import { settled } from './settled';
import { readLand, roll, spotAt, type Spot } from './survey';

type Point = [x: number, y: number, z: number];
type Site = [x: number, z: number, size: number, below?: number];
interface Deposit {
  readonly id: string;
  sites: Site[];
}

/**
 * How a kind lies. A `vein` follows one level along a slope and thins out towards its ends, a `bed`
 * lies round its middle, and a `stand` is one large one with one or two at its foot.
 */
type Lie = 'vein' | 'bed' | 'stand';
interface Way {
  readonly lie: Lie;
  /** How willingly it is taken. What is asked for in deep recipes counts for more. */
  readonly worth: number;
  /** Out here it goes on down to this depth, though the first ones are found higher up. */
  readonly down?: readonly [from: number, to: number];
}
const inTheSea: Readonly<Record<string, Way>> = {
  dep_charge_spar: { lie: 'vein', worth: 1, down: [-12, -20] },
  dep_glow_gel: { lie: 'bed', worth: 0.7 },
  dep_shell_chalk: { lie: 'bed', worth: 0.8 },
  dep_ribbon_weed: { lie: 'bed', worth: 0.8 },
  dep_black_nodule: { lie: 'bed', worth: 1, down: [-26, -76] },
  dep_vent_sulphur: { lie: 'vein', worth: 0.6 },
  dep_weightstone: { lie: 'stand', worth: 1, down: [-52, -88] },
  dep_sponge_glass: { lie: 'stand', worth: 1, down: [-22, -58] },
  dep_tide_pearl: { lie: 'bed', worth: 1, down: [-12, -40] },
  dep_ember_ochre: { lie: 'vein', worth: 1 },
  dep_trench_iron: { lie: 'vein', worth: 1.2, down: [-84, -128] },
  dep_fire_ice: { lie: 'vein', worth: 1, down: [-90, -124] },
  dep_abyss_floss: { lie: 'stand', worth: 1, down: [-78, -190] },
  dep_citron_spar: { lie: 'vein', worth: 1, down: [-104, -170] },
  dep_lamp_tallow: { lie: 'bed', worth: 0.6 },
  dep_fathom_stone: { lie: 'bed', worth: 1 },
};

const onLand: Readonly<Record<string, Way>> = {
  dep_glass_sand: { lie: 'bed', worth: 0.6 },
  dep_tide_salt: { lie: 'bed', worth: 0.8 },
  dep_iron_slate: { lie: 'vein', worth: 1 },
  dep_copper_bloom: { lie: 'vein', worth: 0.8 },
  dep_horn_fibre: { lie: 'bed', worth: 0.6 },
  dep_amber_resin: { lie: 'bed', worth: 1.2 },
  dep_clear_spar: { lie: 'vein', worth: 1 },
  dep_rust_clay: { lie: 'bed', worth: 0.7 },
  dep_grey_basalt: { lie: 'stand', worth: 1.1 },
  dep_pale_tin: { lie: 'vein', worth: 1.1 },
  dep_storm_glass: { lie: 'stand', worth: 1 },
  dep_cloud_moss: { lie: 'bed', worth: 1 },
  dep_dusk_oil: { lie: 'bed', worth: 1.1 },
  dep_rain_nectar: { lie: 'bed', worth: 1 },
};
const dry = process.argv.includes('--land');
const ways = dry ? onLand : inTheSea;

/** Metres that nobody should have to go before the next thing, in rich country and in poor. */
const [RICH, POOR] = dry ? [27, 52] : [46, 84];
/** Metres between two patches of one kind, so that each stretch has something of its own. */
const APART = dry ? 70 : 95;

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
const taken: (readonly [...Point, clear: number])[] = [];
const worthwhile: Point[] = [];
const kinds = new Map<string, Point[]>(Object.keys(ways).map((id) => [id, []]));
const floor = (x: number, z: number, below?: number) => land.heightAt(x, z, below) ?? 0;
for (const { id, sites } of everything.values()) {
  const first = settled[id];
  if (first !== undefined) sites.length = first;
  for (const [x, z, , below] of sites) {
    const at: Point = [x, floor(x, z, below), z];
    taken.push([...at, 2.2]);
    worthwhile.push(at);
    kinds.get(id)?.push(at);
  }
}
for (const { at, below } of all<{ at: [number, number]; below?: number }>('salvage')) {
  const place: Point = [at[0], floor(at[0], at[1], below), at[1]];
  taken.push([...place, 5]);
  worthwhile.push(place);
}
for (const { pieces } of all<{ pieces: { at: Point }[] }>('fragments'))
  for (const { at } of pieces) {
    taken.push([...at, 2]);
    worthwhile.push(at);
  }
for (const { location } of all<{ location?: { position: Point } }>('discoveries'))
  if (location) {
    taken.push([...location.position, 3.6]);
    worthwhile.push(location.position);
  }
for (const { at } of waysides) worthwhile.push([...at]);
for (const { at, y, radius } of farPlaces) taken.push([at[0], y, at[1], radius + 0.8]);

/** Slow swells over the map, so that some of the sea is rich and some of it is poor. */
const wealth = (x: number, z: number) =>
  0.5 +
  0.28 * Math.sin(x / 97 + 1.7 * Math.sin(z / 131)) +
  0.22 * Math.sin(z / 73 - 1.3 * Math.sin(x / 109 + 2));
/** The steep slopes hold more ground to the metre, and most who are there have a lamp and a motor. */
const enough = ([x, y, z]: Bed['at']) =>
  (POOR + (RICH - POOR) * wealth(x, z)) * (dry ? 1 : y < -75 ? 1.22 : y > -56 ? 0.9 : 1);
/** On land something solid in a narrow way up would be in the way of whoever drives there. */
const roomy = ({ x, y, z }: Pick<Spot, 'x' | 'y' | 'z'>) => {
  let level = 0;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const next = land.heightAt(x + 3.4 * Math.cos(a), z + 3.4 * Math.sin(a));
    level += +(next !== null && Math.abs(next - y) < 1.5);
  }
  return level > 4;
};

function suits(id: string, { down }: Way, spot: Spot): number {
  let { y } = spot;
  if (down && y < down[0]) y = y < down[1] ? -Infinity : down[0];
  return materials[id]?.suits({ ...spot, y }) ?? 0;
}
/** Under the land there are halls, and nothing may lie right over a recorded place in them. */
const DOWN = dry ? Infinity : 60;
const free = ({ x, y, z }: Pick<Spot, 'x' | 'y' | 'z'>) =>
  !carriedBack(x, z) &&
  !inPylon(x, y, z, 1.5) &&
  // What hangs in the water over it counts too, and what lies in the halls far below does not.
  !taken.some(([tx, ty, tz, clear]) => Math.hypot(tx - x, tz - z) < clear && y - ty < DOWN);
const near = (id: string, x: number, z: number) =>
  Math.min(...(kinds.get(id) ?? []).map(([kx, , kz]) => Math.hypot(kx - x, kz - z)), Infinity);

/** Where the others of a patch may lie, the nearest first. */
function* seats(lie: Lie, { x, z }: Spot, seed: number): Generator<[number, number]> {
  if (lie === 'vein') {
    // Along the slope, and as crooked as the crack that it came up through.
    const slope = [floor(x + 1, z) - floor(x - 1, z), floor(x, z + 1) - floor(x, z - 1)] as const;
    const level =
      Math.hypot(...slope) < 0.08 ? 6.28 * roll(x, z, 9) : Math.atan2(-slope[0], slope[1]);
    const ends = [1, -1].map((way) => ({ way, x, z, turn: level }));
    for (let i = 0; i < 14; i++) {
      const end = ends[roll(seed, i, 1) < 0.64 ? 0 : 1];
      if (!end) return;
      const step = 1.7 + 2.6 * roll(seed, i, 2) ** 2 + 0.16 * i;
      end.turn += 0.9 * (roll(seed, i, 3) - 0.5);
      end.x += end.way * step * Math.cos(end.turn);
      end.z += end.way * step * Math.sin(end.turn);
      yield [end.x, end.z];
    }
    return;
  }
  const wide = lie === 'bed' ? 7.5 : 3.6;
  const pull = 6.28 * roll(seed, 4);
  for (let i = 0; i < 26; i++) {
    const [a, r] = [6.28 * roll(seed, i, 5), wide * roll(seed, i, 6) ** 0.8 * (0.5 + 0.05 * i)];
    // Longer one way than the other, as whatever the current gathers is.
    const [u, v] = [r * Math.cos(a), 0.55 * r * Math.sin(a)];
    yield [
      x + u * Math.cos(pull) - v * Math.sin(pull),
      z + u * Math.sin(pull) + v * Math.cos(pull),
    ];
  }
}

const beds = (dry ? dryGround(land) : openBed(land)).filter(({ at }) => reach.reaches(...at));
for (const at of worthwhile) fill(beds, at);
const say = (when: string) => {
  const gaps = [0.25, 0.5, 0.75, 0.9, 0.99, 1].map((share) => gapAt(beds, share).toFixed(0));
  console.log(`${when}: ${gaps.join(', ')} m to the nearest, for 25, 50, 75, 90, 99 and 100%`);
};
say('before');

const barren = new Set<Bed>();
const added = new Map<string, number>();
/** What has been laid often enough makes room for something else. */
const often = new Map<string, number>();
let [patches, pieces] = [0, 0];
for (;;) {
  let widest: Bed | undefined;
  let most = 1;
  for (const bed of beds) {
    const lack = bed.gap / enough(bed.at);
    if (lack > most && !barren.has(bed)) [widest, most] = [bed, lack];
  }
  if (!widest) break;
  const [cx, , cz] = widest.at;
  const about = Math.min(26, 0.5 * widest.gap);
  let best: { readonly id: string; readonly way: Way; readonly spot: Spot } | undefined;
  let worthiest = 0;
  for (let i = 0; i < 110; i++) {
    const [a, r] = [6.28 * roll(cx, cz, i), about * Math.sqrt(roll(cz, cx, i))];
    const [x, z] = [round(cx + r * Math.cos(a)), round(cz + r * Math.sin(a))];
    const y = floor(x, z);
    if ((dry ? y < 0.3 || !roomy({ x, y, z }) : y > -1.5) || !free({ x, y, z })) continue;
    if (!reach.reaches(x, y, z)) continue;
    const spot = spotAt(land, x, z);
    if (!spot) continue;
    // By a rock, under a ledge or on the lip of a drop there is a reason for it to be here.
    const rough = Math.min(1, 0.3 * spot.wall + 0.2 * spot.drop + 0.6 * (1 - spot.open));
    for (const [id, way] of Object.entries(ways)) {
      const fit = suits(id, way, spot);
      if (fit < 0.12) continue;
      const alone = Math.min(1, near(id, spot.x, spot.z) / APART) ** 2;
      const worth =
        (way.worth / (1 + (often.get(id) ?? 0) / (dry ? 3 : 9))) *
        (0.3 + (dry ? Math.min(1, fit) : fit)) *
        alone *
        (0.4 + rough) *
        (0.6 + 0.8 * roll(spot.x, spot.z, 7));
      if (worth > worthiest) [best, worthiest] = [{ id, way, spot }, worth];
    }
  }
  const deposit = best && everything.get(best.id);
  if (!best || !deposit) {
    barren.add(widest);
    continue;
  }
  const { id, way, spot } = best;
  const [least = 0.85, large = 1.25] = materials[id]?.size ?? [];
  const seed = 1000 * roll(spot.x, spot.z, 11);
  // Most are a handful, some a single one, and now and then there is far more than one can carry.
  const luck = roll(spot.x, spot.z, 12) * 0.75 + 0.25 * wealth(spot.x, spot.z);
  const many =
    way.lie === 'stand'
      ? 1 + Math.round(1.8 * luck)
      : luck < 0.3
        ? 1
        : luck < 0.8
          ? 1 + Math.round(3 * luck)
          : 6;
  const lay = (at: Spot, size: number) => {
    const scale = round(least + (large - least) * size, 100);
    deposit.sites.push([at.x, at.z, scale]);
    const place: Point = [at.x, at.y, at.z];
    taken.push([...place, 1.6]);
    kinds.get(id)?.push(place);
    fill(beds, place);
    pieces++;
  };
  lay(spot, 0.75 + 0.35 * roll(seed, 1));
  let left = many - 1;
  for (const [x, z] of seats(way.lie, spot, seed)) {
    if (!left) break;
    const next = spotAt(land, round(x), round(z));
    if (!next || Math.abs(next.y - spot.y) > 5 || !free(next) || (dry && !roomy(next))) continue;
    if (suits(id, way, next) < 0.05 || !reach.reaches(next.x, next.y, next.z)) continue;
    lay(next, 0.62 * roll(next.x, next.z, 13));
    left--;
  }
  patches++;
  often.set(id, (often.get(id) ?? 0) + 1);
  added.set(id, (added.get(id) ?? 0) + many - left);
}
say('after');
console.log(`${patches} patches, ${pieces} pieces, ${barren.size} places with nothing for them`);
console.log([...added].map(([id, n]) => `${id} ${n}`).join(', '));
if (!process.argv.includes('--look'))
  for (const { file, deposits } of files) {
    if (!deposits.some(({ id }) => added.has(id))) continue;
    // Prettier leaves an object on one line only if it finds it there.
    const text = JSON.stringify(deposits, null, 2).replace(
      /\{\s+"item": ("\w+"),\s+"count": (\d+)\s+\}/g,
      '{ "item": $1, "count": $2 }',
    );
    writeFileSync(join(content, 'deposits', file), `${text}\n`);
  }

/**
 * Lays more in the ground of dangerous animals than there is anywhere else at that depth. Nobody
 * has been there to take it, so it lies thicker, and in larger pieces.
 *
 *   npx tsx tools/terrain/scatter/lairs.ts           rewrites the ends of content/deposits
 *   npx tsx tools/terrain/scatter/lairs.ts --look    only says what it would do
 *   npx prettier --write content/deposits            afterwards
 *
 * It only ever writes the sites after those in `unguarded`, so nothing older gets a new number. Every
 * kind is one that also lies free at that depth: no recipe waits for anybody to go in there, and
 * none can be made sooner by it.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Vec3 } from '../../../src/contracts';
import { Round } from '../../../src/wildlife/round';
import { farPlaces } from '../../../src/world/far-places';
import { BRINE, chimneys } from '../../../src/world/sounding/plan';
import { carriedBack, inPylon } from '../../fragments/open-water';
import { survey } from '../reach';
import { dens, inside, type Den } from './dens';
import { seats, type Lie } from './lie';
import { materials } from './materials';
import { outside, unguarded } from './settled';
import { readLand, roll, spotAt, type Spot } from './survey';

type Site = [x: number, z: number, size: number, below?: number];
interface Deposit {
  readonly id: string;
  sites: Site[];
}

interface Prize {
  readonly lie: Lie;
  /** How willingly it is laid. What is scarce, or asked for in deep recipes, counts for more. */
  readonly worth: number;
  /** Between these depths it lies free as well. */
  readonly from: number;
  readonly to: number;
  /** Only for this one. */
  readonly habit?: string;
  /** How many there are of it at most. */
  readonly most?: number;
  /** How the ground suits it, where that is not only what its own rule says. */
  readonly fits?: (spot: Spot) => number;
}
const slack = ({ up }: Spot) => Math.max(0, Math.min(1, (up - 0.7) / 0.14));
/** Nearer to a chimney than this and nobody could stand there to take it. */
const cool = ({ x, y, z }: Spot) =>
  +(y > BRINE + 0.5 && chimneys.every(([cx, cz, r]) => Math.hypot(x - cx, z - cz) > r + 4.2));
const prizes: Readonly<Record<string, Prize>> = {
  dep_charge_spar: { lie: 'vein', worth: 1.2, from: -4, to: -20 },
  dep_tide_pearl: { lie: 'bed', worth: 1, from: -6, to: -40, most: 3 },
  dep_sponge_glass: { lie: 'stand', worth: 1.2, from: -12, to: -58 },
  dep_black_nodule: { lie: 'bed', worth: 1, from: -14, to: -76 },
  dep_weightstone: { lie: 'stand', worth: 1.2, from: -25, to: -88 },
  dep_abyss_floss: { lie: 'stand', worth: 0.9, from: -44, to: -190 },
  dep_lamp_tallow: { lie: 'bed', worth: 0.6, from: -60, to: -330 },
  dep_fire_ice: { lie: 'vein', worth: 1, from: -65, to: -124 },
  dep_trench_iron: { lie: 'vein', worth: 1, from: -65, to: -128 },
  dep_citron_spar: { lie: 'vein', worth: 1.5, from: -74, to: -170 },
  dep_fathom_stone: { lie: 'bed', worth: 1.3, from: -108, to: -330 },
  // Of the ones that drift by overhead.
  dep_shed_bell: { lie: 'bed', worth: 3, from: -48, to: -118, habit: 'strings_lights' },
  // In the rooms under the trench each has its own.
  dep_bladder_skin: {
    ...{ lie: 'bed', worth: 1.1, from: -530, to: -556, habit: 'lies_in_wait' },
    fits: slack,
  },
  dep_hangwood: {
    ...{ lie: 'bed', worth: 1, from: -530, to: -556, habit: 'lies_in_wait' },
    fits: slack,
  },
  dep_brine_rose: {
    ...{ lie: 'bed', worth: 1.1, from: -640, to: -665, habit: 'guards_heat' },
    fits: (spot) => slack(spot) * cool(spot),
  },
  dep_peacock_ore: {
    ...{ lie: 'bed', worth: 1.3, from: -640, to: -665, habit: 'guards_heat' },
    fits: (spot) => slack(spot) * cool(spot),
  },
  // On land. It keeps off everything that would have eaten them.
  // It kneels with its back to the weather when these are open.
  dep_rain_nectar: { lie: 'bed', worth: 1.2, from: 24, to: 4, habit: 'stands_ground' },
  dep_rust_clay: { lie: 'bed', worth: 1, from: 24, to: 4, habit: 'stands_ground' },
  dep_amber_resin: { lie: 'bed', worth: 1.1, from: 24, to: 4, habit: 'stands_ground' },
};
/** What walks past keeps this clear of anything solid. */
const PATH = 5;

const content = join(import.meta.dirname, '../../../content');
const read = (path: string): unknown => JSON.parse(readFileSync(join(content, path), 'utf8'));
const list = (folder: string) =>
  readdirSync(join(content, folder)).filter((file) => file.endsWith('.json'));
const all = <T>(folder: string): T[] =>
  list(folder).flatMap((file) => read(`${folder}/${file}`) as T | T[]);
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
  // What `hollows.ts` has laid since would lose its numbers.
  if (id in unguarded && sites.length > (outside[id] ?? Infinity))
    throw new Error(`Raise ${id} in settled.ts to ${sites.length} first`);
  sites.length = unguarded[id] ?? sites.length;
  for (const [x, z, , below] of sites) taken.push([x, floor(x, z, below), z, 2.2]);
}
for (const { at, below } of all<{ at: [number, number]; below?: number }>('salvage'))
  taken.push([at[0], floor(at[0], at[1], below), at[1], 5]);
for (const { pieces } of all<{ pieces: { at: Vec3 }[] }>('fragments'))
  for (const { at } of pieces) taken.push([...at, 2]);
for (const { location } of all<{ location?: { position: Vec3 } }>('discoveries'))
  if (location) taken.push([...location.position, 3.6]);
for (const { at, y, radius } of farPlaces) taken.push([at[0], y, at[1], radius + 0.8]);
for (const { habit, round: one, rounds = one ? [one] : [] } of all<{
  habit?: string;
  round?: Vec3[];
  rounds?: Vec3[][];
}>('creatures'))
  if (habit !== 'strings_lights')
    for (const marks of rounds) {
      const course = new Round(marks);
      for (let s = 0; s < course.length; s += 2) {
        const at: [number, number, number] = [0, 0, 0];
        course.sample(s, at);
        // Those that swim high over it leave the bed alone.
        if (at[1] - floor(at[0], at[2], at[1] + 1) < PATH) taken.push([...at, PATH]);
      }
    }
const free = ({ x, y, z }: Spot) =>
  !carriedBack(x, z) &&
  !inPylon(x, y, z, 1.5) &&
  !taken.some(([tx, ty, tz, clear]) => Math.hypot(tx - x, tz - z) < clear && Math.abs(ty - y) < 9);

/** How well the ground suits a kind, at the depths where it also lies free. */
const suits = (id: string, { from, to, fits }: Prize, spot: Spot): number => {
  if (spot.y > from || spot.y < to) return 0;
  if (fits) return fits(spot);
  // A rule also says how deep its first ones lie. Here only the ground itself matters.
  let best = 0;
  for (let y = from; y >= to; y -= 2)
    best = Math.max(best, materials[id]?.suits({ ...spot, y }) ?? 0);
  return best;
};

/** Only what is large has a rule about the room that it needs. */
const longOf = (id: string): number => 0.6 * (materials[id]?.room ?? 0);

/** Every place in it where something could lie. */
function ground(den: Den): Spot[] {
  const out: Spot[] = [];
  const step = den.ground > 12 ? 1.5 : 0.7;
  const seen = new Set<string>();
  for (const [px, py, pz] of den.posts)
    for (let u = -den.ground; u <= den.ground; u += step)
      for (let v = -den.ground; v <= den.ground; v += step) {
        const [x, z] = [
          round(step * Math.round((px + u) / step)),
          round(step * Math.round((pz + v) / step)),
        ];
        if (seen.has(`${x},${z}`)) continue;
        seen.add(`${x},${z}`);
        const spot = spotAt(land, x, z, py + 2);
        if (spot && lies(den, spot)) out.push(spot);
      }
  return out;
}
/** `long` is how far it sticks out to each side. */
const lies = (den: Den, spot: Spot, long = 0): boolean => {
  const away = inside(den, [spot.x, spot.y, spot.z]);
  return (
    away > den.bare + long &&
    away < den.ground - 0.6 &&
    free(spot) &&
    reach.reaches(spot.x, spot.y, spot.z)
  );
};

let [many, poor] = [0, 0];
/** What has been laid often enough makes room for something else. */
const often = new Map<string, number>();
for (const den of dens()) {
  const [x0, y0, z0] = den.posts[0] ?? [0, 0, 0];
  // Nobody can stay where the sea carries them back from the end of the chart.
  if (carriedBack(x0, z0)) continue;
  const places = ground(den);
  const luck = roll(x0, z0, 21);
  // In a small one there is one good heap and something beside it. A large one has three or four.
  const wide = den.posts.length > 1 || den.ground > 12;
  const heaps = wide
    ? den.ground > 12
      ? [13, 8 + Math.round(2 * luck), 7]
      : [9, 7 + Math.round(2 * luck), 6]
    : [6 + Math.round(2 * luck), 4];
  const laid: string[] = [];
  const middles: Spot[] = [];
  const had = new Set<string>();
  // Where the ground lets only a part of it lie, there is another kind for the rest.
  let short = 0;
  for (let n = 0; n < heaps.length || (short > 1 && n < 5); n++) {
    const want = heaps[n] ?? short;
    let best: { readonly id: string; readonly prize: Prize; readonly spot: Spot } | undefined;
    let most = 0;
    for (const spot of places) {
      if (!lies(den, spot)) continue;
      const away = Math.min(
        ...middles.map((one) => Math.hypot(one.x - spot.x, one.z - spot.z)),
        99,
      );
      if (away < (n >= heaps.length ? 2 : wide ? 14 : 3.4)) continue;
      const rough = Math.min(1, 0.3 * spot.wall + 0.2 * spot.drop + 0.6 * (1 - spot.open));
      // Further in is better, because that is what makes it worth the nerve.
      const deep = 1.3 - inside(den, [spot.x, spot.y, spot.z]) / den.ground;
      for (const [id, prize] of Object.entries(prizes)) {
        if ((n < heaps.length && had.has(id)) || (prize.habit && prize.habit !== den.habit))
          continue;
        const fit = suits(id, prize, spot);
        if (fit < 0.08 || inside(den, [spot.x, spot.y, spot.z]) < den.bare + longOf(id)) continue;
        const worth =
          (prize.worth / (1 + (often.get(id) ?? 0) / 7)) *
          (0.4 + Math.min(1, fit)) *
          (0.5 + rough) *
          deep *
          (0.7 + 0.6 * roll(spot.x, spot.z, 22 + n));
        if (worth > most) [best, most] = [{ id, prize, spot }, worth];
      }
    }
    const deposit = best && everything.get(best.id);
    if (!best || !deposit) {
      if (n < heaps.length) short += want;
      continue;
    }
    const { id, prize, spot } = best;
    const [, large = 1.25] = materials[id]?.size ?? [];
    const lay = (at: Spot, share: number) => {
      const size = round(large * (0.8 + 0.28 * share), 100);
      deposit.sites.push(at.roofed ? [at.x, at.z, size, round(at.y + 1.8)] : [at.x, at.z, size]);
      taken.push([at.x, at.y, at.z, Math.max(1.45, materials[id]?.room ?? 0)]);
      many++;
    };
    lay(spot, 1);
    middles.push(spot);
    had.add(id);
    often.set(id, (often.get(id) ?? 0) + 1);
    const goal = Math.min(want, prize.most ?? want);
    let left = goal - 1;
    // It takes more than one look round to fill a heap on rough ground, and one long row of the same
    // thing would look laid out. So a few follow the crack, and the next few lie round the largest.
    for (let turn = 0; turn < 8 && left; turn++) {
      const lie = turn % 2 ? 'bed' : prize.lie;
      let few = 5;
      for (const [x, z] of seats(lie, spot, 1000 * roll(spot.x, spot.z, turn), floorAt(spot))) {
        if (!left || !few) break;
        const next = spotAt(land, round(x), round(z), spot.y + 3);
        if (!next || Math.abs(next.y - spot.y) > 4 || !lies(den, next, longOf(id))) continue;
        if (suits(id, prize, next) < 0.04) continue;
        lay(next, 0.7 * roll(next.x, next.z, 23));
        left--;
        few--;
      }
    }
    short += want - goal + left - (heaps[n] === undefined ? want : 0);
    laid.push(`${id.slice(4)} ${goal - left}`);
  }
  if (laid.length < 2) poor++;
  console.log(
    `${den.habit} ${[x0, y0, z0].map(Math.round).join()}: ${laid.join(', ') || 'NOTHING'}`,
  );
}
console.log(`${many} pieces, ${poor} with less than two heaps`);
if (!process.argv.includes('--look'))
  for (const { file, deposits } of files) {
    if (!deposits.some(({ id }) => often.has(id))) continue;
    // Prettier leaves an object on one line only if it finds it there.
    const text = JSON.stringify(deposits, null, 2).replace(
      /\{\s+"item": ("\w+"),\s+"count": (\d+)\s+\}/g,
      '{ "item": $1, "count": $2 }',
    );
    writeFileSync(join(content, 'deposits', file), `${text}\n`);
  }

function floorAt({ y }: Spot) {
  return (x: number, z: number) => floor(x, z, y + 3);
}

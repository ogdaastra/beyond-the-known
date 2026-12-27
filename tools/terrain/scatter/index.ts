/**
 * Puts everything that is found lying about on the new land, where it belongs.
 *
 *   npx tsx tools/terrain/scatter            writes content/deposits and says what would not fit
 *   npx tsx tools/terrain/scatter --look     only says it
 *
 * A save knows each site by its number, so a kind never has fewer sites than it had before.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Ground } from '../../../src/world/terrain/ground';
import { Round } from '../../../src/wildlife/round';
import { pylons } from '../../../src/world/expanse/plan';
import { land as shape } from '../land';
import { animals, roaming, STRAINED, straining, wading } from './animals';
import { materials, type Rule, type Zone } from './materials';
import { settled, unguarded } from './settled';
import { readLand, roll, spotAt, type Spot } from './survey';

type Site = [x: number, z: number, size: number, below?: number];
interface Deposit {
  readonly id: string;
  sites: Site[];
}
type Place = readonly [x: number, y: number, z: number, clear: number];

const content = join(import.meta.dirname, '../../../content');
const read = (path: string): unknown => JSON.parse(readFileSync(join(content, path), 'utf8'));
const list = (folder: string) =>
  readdirSync(join(content, folder)).filter((file) => file.endsWith('.json'));
const round = (v: number, by = 10) => Math.round(v * by) / by;

/** Finds and wrecks, which need room round them, the landing itself, and what is built in the sea. */
function reserved(): Place[] {
  const out: Place[] = [
    [16, 8, 80, 4],
    [24, 8, 84, 6],
  ];
  for (const file of list('discoveries'))
    for (const { location } of read(`discoveries/${file}`) as {
      location?: { position: [number, number, number] };
    }[])
      if (location) out.push([location.position[0], NaN, location.position[2], 3.3]);
  for (const file of list('salvage'))
    for (const { at, below } of read(`salvage/${file}`) as {
      at: [number, number];
      below?: number;
    }[])
      out.push([at[0], below ?? NaN, at[1], 4]);
  for (const file of list('fragments'))
    for (const { pieces } of read(`fragments/${file}`) as {
      pieces: { at: [number, number, number] }[];
    }[])
      for (const { at } of pieces) out.push([...at, 1.6]);
  // They are about this wide where they come out of the ground.
  for (const { x, z, r } of pylons) out.push([x, NaN, z, 1.62 * r + 1.4]);
  return out;
}

/** On top of rock that hangs in the air, where nobody can get to. */
const hangs = ({ x, y, z }: Spot) =>
  shape.adrift?.some(
    ([x0, y0, z0, x1, y1, z1]) => x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1,
  );

function choose(
  land: Ground,
  { suits, gap = 3, room = 0, bunch: [most, spread] = [1, 0] }: Rule,
  [cx, cz, r, n, below]: Zone,
  taken: Place[],
  seed: number,
): { spot: Spot; beside: boolean }[] {
  const found: { readonly spot: Spot; readonly worth: number }[] = [];
  for (let z = cz - r; z <= cz + r; z += 1.5)
    for (let x = cx - r; x <= cx + r; x += 1.5) {
      const px = round(x + 1.4 * roll(x, z, seed)),
        pz = round(z + 1.4 * roll(z, x, seed));
      if (Math.hypot(px - cx, pz - cz) > r) continue;
      const spot = spotAt(land, px, pz, below);
      const fit = spot && !hangs(spot) ? suits(spot) : 0;
      // A little luck, so that they do not all crowd round the one best place.
      if (spot && fit > 0.06) found.push({ spot, worth: fit * (0.35 + roll(px, pz, seed + 1)) });
    }
  found.sort((a, b) => b.worth - a.worth);
  const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
  const out: { spot: Spot; beside: boolean }[] = [];
  const take = (spot: Spot, beside: boolean): boolean => {
    const clash = ([x, y, z, clear]: Place) =>
      Math.hypot(x - spot.x, z - spot.z) < Math.max(clear, room) && !(Math.abs(y - spot.y) > 4);
    if (out.length >= n || taken.some(clash)) return false;
    out.push({ spot, beside });
    taken.push([spot.x, spot.y, spot.z, Math.max(1.9, room)]);
    return true;
  };
  for (const { spot } of found) {
    if (out.length >= n) break;
    if (out.some((one) => far(one.spot, spot) < gap) || !take(spot, false)) continue;
    let more = Math.round((most - 1) * (0.55 + 0.6 * roll(spot.x, spot.z, seed + 2)));
    for (const { spot: next } of found)
      if (more > 0 && far(next, spot) < spread && take(next, true)) more--;
  }
  return out;
}

const land = await readLand();
const taken = reserved();
const look = process.argv.includes('--look');
// A kind draws its luck from its place in this list, so what was added last stays last.
const last = ['sounding.json', 'slopes.json'];
const files = [...list('deposits').filter((file) => !last.includes(file)), ...last].map((file) => ({
  file,
  deposits: read(`deposits/${file}`) as Deposit[],
}));
const everything = files.flatMap(({ deposits }) => deposits);
/** What `stretches.ts` and `lairs.ts` have laid since. It stays, and it stays last. */
const later = new Map(
  everything.map(({ id, sites }) => [
    id,
    sites.splice(settled[id] ?? unguarded[id] ?? sites.length),
  ]),
);
const wanted = new Map(
  everything.map(({ id, sites }) => [id, materials[id]?.city ?? sites.length]),
);
/** One round over every kind. What is further out comes last, so that it moves nothing nearer. */
function settle(which: 'zones' | 'beyond' | 'sounding'): void {
  for (const [i, deposit] of everything.entries()) {
    const rule = materials[deposit.id];
    if (!rule) continue;
    const { size = [0.85, 1.25], city } = rule;
    const sites: Site[] = [];
    const short: string[] = [];
    for (const zone of rule[which] ?? []) {
      const spots = choose(land, rule, zone, taken, 17 * (i + 1));
      if (spots.length < zone[3]) short.push(`${spots.length}/${zone[3]} at ${zone[0]},${zone[1]}`);
      for (const { spot, beside } of spots) {
        const { x, z, roofed, y } = spot;
        // What lies round the first of a bunch is smaller than it is.
        const share = rule.bunch
          ? (beside ? 0.45 : 0.6) * roll(x, z, 3) + (beside ? 0 : 0.4)
          : roll(x, z, 3);
        const scale = round(size[0] + (size[1] - size[0]) * share, 100);
        sites.push(roofed ? [x, z, scale, round(y + 1.8)] : [x, z, scale]);
      }
    }
    if (short.length) console.log(`${deposit.id}: ${short.join(', ')}`);
    if (which !== 'zones') deposit.sites = [...deposit.sites, ...sites];
    else deposit.sites = [...sites, ...(city === undefined ? [] : deposit.sites.slice(city))];
  }
}
settle('zones');
settle('beyond');
settle('sounding');
for (const { id, sites } of everything) {
  const less = (wanted.get(id) ?? 0) - sites.length;
  if (materials[id] && less > 0) console.log(`  ${id} IS ${less} SHORT`);
}
for (const deposit of everything)
  deposit.sites = [...deposit.sites, ...(later.get(deposit.id) ?? [])];
if (!look)
  for (const { file, deposits } of files)
    writeFileSync(join(content, 'deposits', file), `${JSON.stringify(deposits, null, 2)}\n`);

// ---------------------------------------------------------------------------------------- Animals
type Point = [x: number, y: number, z: number];
interface Creature {
  readonly id: string;
  grounds?: { at: Point; radius: number; count: number }[];
  round?: Point[];
  roosts?: Point[];
}
const floor = (x: number, z: number, below?: number): number => {
  const y = land.heightAt(x, z, below);
  if (y === null) throw new Error(`No ground at ${x}, ${z}`);
  return y;
};

/** Out along the edge of the water, and back through it. */
function shore(): Point[] {
  const { from, to, dry, wet } = wading;
  const legs = 9;
  /** From the land side, the first place on this line that lies as low as this. */
  const reach = (z: number, height: number) => {
    let x = 100;
    while (x > -20 && floor(x, z) > height) x -= 0.5;
    return x;
  };
  const line = (height: number) =>
    Array.from({ length: legs }, (_, i): Point => {
      const z = from[1] + ((to[1] - from[1]) * i) / (legs - 1);
      return [round(reach(z, height)), 0, round(z)];
    });
  return [...line(dry), ...line(wet).reverse()];
}

function voyage(): Point[] {
  const deep = (x: number, z: number) => {
    let bed = floor(x, z);
    for (let i = 0; i < 8; i++)
      bed = Math.max(bed, floor(x + 5 * Math.sin(i * 0.785), z + 5 * Math.cos(i * 0.785)));
    return bed;
  };
  const marks = roaming.map(([x, z, y]): Point => [
    x,
    y ?? round(Math.max(-11, Math.min(-4.4, deep(x, z) * 0.42))),
    z,
  ]);
  const course = new Round(marks);
  const at: Point = [0, 0, 0];
  for (let s = 0; s < course.length; s += 2) {
    course.sample(s, at);
    const room = at[1] - deep(at[0], at[2]);
    if (room < 2.6)
      console.log(
        `  the long round has ${room.toFixed(1)} m under it at ${at.map((v) => v.toFixed(0)).join()}`,
      );
  }
  console.log(`the long round is ${course.length.toFixed(0)} m`);
  return marks;
}

/** Its threads hang nine metres down, and its nose and tail swing wide of the course on a bend. */
function trawl(): Point[] {
  const marks = straining.map(([x, z]): Point => [x, STRAINED, z]);
  const course = new Round(marks);
  const at: Point = [0, 0, 0];
  let least = Infinity;
  for (let s = 0; s < course.length; s += 3) {
    course.sample(s, at);
    for (let i = 0; i < 12; i++) {
      const bed = floor(at[0] + 7 * Math.sin(i * 0.524), at[2] + 7 * Math.cos(i * 0.524));
      least = Math.min(least, at[1] - 9.5 - bed);
      if (at[1] - 9.5 < bed) console.log(`  the curtain drags at ${at.map(Math.round).join()}`);
    }
  }
  console.log(
    `the round of the deep is ${course.length.toFixed(0)} m, with ${least.toFixed(0)} to spare`,
  );
  return marks;
}

for (const file of list('creatures')) {
  const creature = read(`creatures/${file}`) as Creature;
  const plan = animals[creature.id];
  if (plan?.homes)
    creature.grounds = plan.homes.map(({ at: [x, z], r, n, lift = 0, below }) => {
      const spot = spotAt(land, x, z, below);
      if (!spot) throw new Error(`${creature.id} has no ground at ${x}, ${z}`);
      console.log(
        `${creature.id} ${x},${z}: ${spot.kind} at ${spot.y.toFixed(1)}, up ${spot.up.toFixed(2)}, damp ${spot.damp.toFixed(2)}, open ${spot.open.toFixed(2)}, wall ${spot.wall.toFixed(1)}`,
      );
      return { at: [x, round(spot.y + lift), z], radius: r, count: n };
    });
  if (plan?.roosts) creature.roosts = plan.roosts.map(([x, z]) => [x, round(floor(x, z)), z]);
  if (creature.id === 'basin_tide_stilt') {
    // They lie on the bed of the bay all day, and the round begins from there.
    const marks = shore();
    const bed = marks.findLastIndex(([x, , z]) => floor(x, z) < -3);
    creature.round = [...marks.slice(bed), ...marks.slice(0, bed)];
    const [x, , z] = creature.round[0] ?? [0, 0, 0];
    creature.grounds = [{ at: [x, round(floor(x, z)), z], radius: 6, count: 3 }];
  }
  if (creature.id === 'basin_strait_wanderer') creature.round = voyage();
  if (creature.id === 'expanse_abyssal_loom') creature.round = trawl();
  if (!look && (plan || creature.round))
    writeFileSync(join(content, 'creatures', file), `${JSON.stringify(creature, null, 2)}\n`);
}

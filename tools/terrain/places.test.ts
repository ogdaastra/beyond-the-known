import { Round } from '../../src/wildlife/round';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import { parseContent, type ContentFile } from '../../src/core';
import type { Ground } from '../../src/world/terrain/ground';
import { SEA, within } from '../../src/world/hollow/plan';
import { ways } from '../../src/world/city/plan';
import { regionOf } from '../../src/world/patches';
import { survey } from './reach';
import { readLand } from './scatter/survey';

const content = join(import.meta.dirname, '../../content');
const files = readdirSync(content, { recursive: true, encoding: 'utf8' })
  .filter((path) => path.endsWith('.json'))
  .map((path): ContentFile => ({
    path: `content/${path}`,
    data: JSON.parse(readFileSync(join(content, path), 'utf8')) as unknown,
  }));
const { bundle } = parseContent(files, 'main');
const regionAt = (x: number, y: number, z: number) => regionOf(bundle.regions, x, y, z)?.id;

/** Ways of living that need air, and those of the animals that live on the stones of the city. */
const ON_LAND = ['burrows', 'comes_with_rain', 'swarms', 'drifts', 'stands_ground', 'rings_rock'];
/** They keep to the air over their own ground, so what is steep under them does not matter. */
const OVER_LAND = ['lofts', 'keeps_evening'];
const ON_STONE = ['crosses_courts', 'climbs_stone', 'grazes_in_line', 'rides_warm_air'];
/** They are set down on the bed of the sea, or keep off it by themselves. */
const ON_THE_BED = [
  'furls',
  'keeps_ground',
  'gnaws_hulls',
  'circles_at_night',
  'mows_beds',
  'clears_falls',
  'rears_up',
  'walks_in_line',
  'keeps_behind',
  'does_impressions',
  'carries_its_young',
];

const read = <T>(folder: string): T[] =>
  readdirSync(join(content, folder))
    .filter((file) => file.endsWith('.json'))
    .flatMap((file) => {
      const data = JSON.parse(readFileSync(join(content, folder, file), 'utf8')) as T | T[];
      return Array.isArray(data) ? data : [data];
    });

interface Found {
  readonly id: string;
  readonly region: string;
  readonly deprecated?: boolean;
  readonly trigger: string;
  readonly location?: { readonly position: [number, number, number]; readonly radius: number };
}
interface Sites {
  readonly id: string;
  readonly sites: readonly (readonly [x: number, z: number, scale: number, below?: number])[];
}
interface Wreck {
  readonly id: string;
  readonly at: readonly [number, number];
  readonly below?: number;
}

/** Everything here stands on stone that somebody laid, which is not part of the land. */
const CITY = 'silent_city';
/** So does this one, at the front of the rooms in the headland. */
const ON_LAID_STONE = new Set(['basin_northern_rim_datum']);

let ground: Ground;
let land: Awaited<ReturnType<typeof survey>>;
// All of the land is read and walked once, for every test here. A busy machine takes a while.
beforeAll(async () => {
  [ground, land] = [await readLand(), await survey([16, 8, 80])];
}, 30_000);
const floor = (x: number, z: number, below?: number) => {
  const y = ground.heightAt(x, z, below);
  if (y === null) throw new Error(`No ground at ${String(x)}, ${String(z)}`);
  return y;
};
const alive = bundle.creatures.filter(({ habit, deprecated }) => habit && !deprecated);

it('has a way out of every place that anybody can get into', () => {
  expect(land.traps(4)).toEqual([]);
});

it('leaves nothing worth finding out of reach', () => {
  // Most finds are met by the eye or the ear, from as far away as their radius. A control is not.
  const met = ({ trigger, location }: Found) => {
    if (!location) return true;
    const [x, y, z] = location.position;
    const far = trigger === 'interact' ? 2.5 : Math.max(2.5, 0.7 * location.radius);
    return land.reaches(x, y, z, far, Math.max(2.6, far));
  };
  const lost = read<Found>('discoveries')
    .filter(({ region, deprecated }) => region !== CITY && !deprecated)
    .filter(({ id }) => !ON_LAID_STONE.has(id))
    .filter((find) => !met(find))
    .map(({ id }) => id);
  expect(lost).toEqual([]);
});

it('has a way to every piece of material and every wreck', () => {
  const lost: string[] = [];
  const visit = (id: string, x: number, z: number, below?: number) => {
    const y = ground.heightAt(x, z, below);
    if (y !== null && regionAt(x, y, z) === CITY) return;
    if (y === null || !land.reaches(x, y, z)) lost.push(`${id} at ${String(x)},${String(z)}`);
  };
  for (const { id, sites } of read<Sites>('deposits'))
    for (const [x, z, , below] of sites) visit(id, x, z, below);
  for (const { id, at, below } of read<Wreck>('salvage')) visit(id, at[0], at[1], below);
  expect(lost).toEqual([]);
});

it('has a way to every broken piece', () => {
  const lost = (bundle.fragments ?? [])
    .flatMap(({ id, pieces }) => pieces.map(({ piece, at }) => ({ name: `${id}:${piece}`, at })))
    .filter(({ at: [x, y, z] }) => !land.reaches(x, y, z));
  expect(lost).toEqual([]);
});

it('sets every find on the ground, inside its own region', () => {
  for (const { id, region, location, deprecated } of bundle.discoveries) {
    if (!location || deprecated) continue;
    const [x, y, z] = location.position;
    expect(regionAt(x, y, z), id).toBe(region);
    expect(location.radius, id).toBeGreaterThanOrEqual(1);
    // Some of them hang on a wall, or stand on stone that was laid. None is buried.
    if (region !== CITY) expect(ground.heightAt(x, z, y + 0.8), id).not.toBeNull();
  }
});

it('gives every animal of the land a dry and level place that can be walked to', () => {
  const kinds = alive.filter(({ habit = '' }) => ON_LAND.includes(habit));
  expect(kinds).toHaveLength(ON_LAND.length);
  const wrong: string[] = [];
  for (const { id, grounds = [], regions } of kinds) {
    expect(grounds.length, id).toBeGreaterThan(0);
    for (const { at, radius } of grounds) {
      const [x, y, z] = at;
      const say = (what: string) => wrong.push(`${id} at ${String(x)}, ${String(z)} ${what}`);
      if (!regions.includes(regionAt(x, y, z) ?? '')) say('is outside its regions');
      const here = ground.heightAt(x, z, y + 1);
      if (here === null || Math.abs(y - here) > 0.7) say('is not on the ground');
      if (!land.reaches(x, y, z)) say('cannot be reached');
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const edge = ground.heightAt(
          x + Math.sin(a) * radius,
          z + Math.cos(a) * radius,
          y + 1 + 0.6 * radius,
        );
        if (edge === null) say('runs into the rock');
        else if (edge < -0.1) say('is not dry');
        else if (Math.abs(edge - y) / radius > 0.6) say('is a cliff');
      }
    }
  }
  expect(wrong).toEqual([]);
});

it('lets the ones that fly rest high up, and the tall ones walk the shore', () => {
  for (const { id, habit, grounds = [], round = [], roosts = [] } of alive) {
    if (habit === 'soars') {
      for (const { at } of grounds) {
        const [x, y, z] = at;
        expect(y - Math.max(0, floor(x, z)), `${id} is high up`).toBeGreaterThan(12);
      }
      expect(roosts.length).toBeGreaterThan(0);
      for (const [x, y, z] of roosts) {
        expect(Math.abs(y - floor(x, z)), `${id} roosts on rock`).toBeLessThan(3);
        expect(y, `${id} roosts high`).toBeGreaterThan(8);
      }
    }
    if (habit === 'wades') {
      const beds = round.map(([x, , z]) => floor(x, z));
      expect(Math.min(...beds), `${id} goes out to sea`).toBeLessThan(-3);
      expect(beds.filter((y) => y > 0.2).length, `${id} walks a beach`).toBeGreaterThan(6);
      expect(Math.max(...beds), `${id} keeps to the shore`).toBeLessThan(1.8);
    }
  }
});

it('gives those that keep to the air dry ground to meet them on, and room round it', () => {
  const kinds = alive.filter(({ habit = '' }) => OVER_LAND.includes(habit));
  expect(kinds).toHaveLength(OVER_LAND.length);
  for (const { id, grounds = [], regions } of kinds) {
    expect(grounds.length, id).toBeGreaterThan(0);
    for (const { at, radius } of grounds) {
      const [x, y, z] = at;
      const name = `${id} at ${String(x)}, ${String(z)}`;
      expect(regions, name).toContain(regionAt(x, y, z));
      expect(Math.abs(y - floor(x, z, y + 1)), `${name} is on the ground`).toBeLessThan(0.7);
      expect(y, `${name} is dry`).toBeGreaterThan(within(at) ? SEA : 0);
      expect(land.reaches(x, y, z), `${name} can be reached`).toBe(true);
      const open = Array.from({ length: 16 }, (_, i) => {
        const a = (i * Math.PI) / 8;
        const out = radius * (i % 2 ? 0.45 : 0.85);
        return ground.heightAt(x + Math.sin(a) * out, z + Math.cos(a) * out, y + 5);
      }).filter((bed) => bed !== null && Math.abs(bed - y) < 7);
      expect(open.length, `${name} has room`).toBeGreaterThan(9);
    }
  }
});

it('gives every animal of the sea real water to live in', () => {
  for (const { id, habit = '', grounds = [], round = [], rounds = [], regions } of alive) {
    if ([...ON_LAND, ...OVER_LAND, ...ON_STONE, 'soars', 'wades', 'veils'].includes(habit))
      continue;
    // They live wherever the hull is that they swim along with.
    if (habit === 'rides_along') continue;
    // It has no place of its own, and comes to whatever window has a hand on it.
    if (habit === 'touches_glass') continue;
    // This one goes to where somebody is, wherever that is deep and open enough (searcher.test.ts).
    if (habit === 'goes_looking') continue;
    // They have a list of places of their own, further down.
    if (['sings_last', 'empties_rooms', 'sits_on_bones'].includes(habit)) continue;
    const places = [...grounds.map(({ at }) => at), ...round, ...rounds.flat()];
    expect(places.length, `${id} lives somewhere`).toBeGreaterThan(0);
    for (const [x, y, z] of places) {
      const name = `${id} at ${String(x)}, ${String(z)}`;
      expect(regions, name).toContain(regionAt(x, y, z));
      expect(y, `${name} is in the sea`).toBeLessThan(-1);
      const bed = floor(x, z, y + 1);
      expect(bed, `${name} is above the bed`).toBeLessThan(ON_THE_BED.includes(habit) ? -4 : y - 1);
      expect(land.reaches(x, Math.max(bed, y - 2), z), `${name} can be reached`).toBe(true);
    }
  }
});

it('gives whoever walks or drifts in a line a way round without a step or a wall in it', () => {
  const lines = alive.filter(({ rounds }) => rounds?.length);
  expect(lines.map(({ habit }) => habit).sort()).toEqual(['strings_lights', 'walks_in_line']);
  const wrong: string[] = [];
  const p: [number, number, number] = [0, 0, 0];
  for (const { id, habit, rounds = [] } of lines)
    for (const [n, marks] of rounds.entries()) {
      const round = new Round(marks);
      const walks = habit === 'walks_in_line';
      const say = (what: string) =>
        wrong.push(`${id} ${String(n)} ${what} at ${p.map((v) => v.toFixed(0)).join()}`);
      // Fourteen walkers, or forty bells, have to fit in with room to spare.
      if (round.length < 60) say('is too short');
      let before: number | null = null;
      for (let s = 0; s < round.length; s++) {
        round.sample(s, p);
        const bed = ground.heightAt(p[0], p[2], p[1] + (walks ? 5 : 1));
        if (bed === null) say('has no bed');
        else if (!walks && p[1] - bed < 3) say('touches the bed');
        else if (walks && before !== null && Math.abs(bed - before) > 1.1) say('has a step');
        before = bed;
      }
    }
  expect(wrong).toEqual([]);
});

it('has a roof over whatever hangs from one', () => {
  for (const { grounds = [] } of alive.filter(({ habit }) => habit === 'hangs_lit'))
    for (const { at, radius } of grounds) {
      const [x, y, z] = at;
      // With a roof there is rock above that is not the floor of this hall.
      expect(ground.heightAt(x, z) ?? y, `${String(x)}, ${String(z)}`).toBeGreaterThan(y + 8);
      expect(radius).toBeGreaterThan(5);
    }
});

// The steps carry somebody, and the rock carries the steps.
it('has rock under every stair of the city', () => {
  const loose: string[] = [];
  for (const { id, at } of ways)
    for (const [i, b] of at.entries()) {
      const a = at[i - 1];
      if (!a) continue;
      const steps = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]));
      for (let k = 0; k <= steps; k++) {
        const [x, y, z] = [0, 1, 2].map((n) => {
          const [from, to] = [a[n] ?? 0, b[n] ?? 0];
          return from + ((to - from) * k) / steps;
        }) as [number, number, number];
        const rock = ground.heightAt(x, z, y + 1);
        if (rock === null || Math.abs(rock - y) > 1)
          loose.push(`${id} at ${x.toFixed(0)}, ${z.toFixed(0)}`);
      }
    }
  expect(loose).toEqual([]);
});

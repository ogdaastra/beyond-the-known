import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import type { DepositDefinition, Vec3 } from '../../src/contracts';
import { stances, waysides } from '../../src/world/wayside/plan';
import type { Ground } from '../../src/world/terrain/ground';
import { carriedBack } from '../fragments/open-water';
import { survey } from './reach';
import { dryGround, fill, gapAt, openBed, type Bed } from './scatter/gaps';
import { settled } from './scatter/settled';
import { readLand } from './scatter/survey';

const content = join(import.meta.dirname, '../../content');
const all = <T>(folder: string): T[] =>
  readdirSync(join(content, folder))
    .filter((file) => file.endsWith('.json'))
    .flatMap((file) => JSON.parse(readFileSync(join(content, folder, file), 'utf8')) as T | T[]);
const deposits = all<DepositDefinition>('deposits');

let ground: Ground;
let land: Awaited<ReturnType<typeof survey>>;
let beds: Bed[];
let dry: Bed[];
beforeAll(async () => {
  [ground, land] = [await readLand(), await survey([16, 8, 80])];
  beds = openBed(ground).filter(({ at }) => land.reaches(...at));
  dry = dryGround(ground).filter(({ at }) => land.reaches(...at));
  const floor = (x: number, z: number, below?: number) => ground.heightAt(x, z, below) ?? 0;
  const met: Vec3[] = waysides.map(({ at }) => at);
  for (const { sites } of deposits)
    for (const [x, z, , below] of sites) met.push([x, floor(x, z, below), z]);
  for (const { at, below } of all<{ at: [number, number]; below?: number }>('salvage'))
    met.push([at[0], floor(at[0], at[1], below), at[1]]);
  for (const { pieces } of all<{ pieces: { at: Vec3 }[] }>('fragments'))
    met.push(...pieces.map(({ at }) => at));
  for (const { location } of all<{ location?: { position: Vec3 } }>('discoveries'))
    if (location) met.push(location.position);
  for (const at of met) {
    fill(beds, at);
    fill(dry, at);
  }
}, 30_000);

// Animals are not counted, because they move about.
it('never leaves a swimmer far from something to gather, open or look at', () => {
  expect(beds.length).toBeGreaterThan(30_000);
  expect(gapAt(beds, 0.5)).toBeLessThan(32);
  expect(gapAt(beds, 0.9)).toBeLessThan(52);
  expect(gapAt(beds, 1)).toBeLessThan(100);
});

it('never leaves a walker far from one either', () => {
  expect(dry.length).toBeGreaterThan(14_000);
  expect(gapAt(dry, 0.5)).toBeLessThan(20);
  expect(gapAt(dry, 0.9)).toBeLessThan(34);
  expect(gapAt(dry, 1)).toBeLessThan(60);
});

it('leaves some of the sea poorer than the rest of it', () => {
  // Evenly strewn, nearly all of them would be the same distance from the next.
  expect(gapAt(beds, 0.9)).toBeGreaterThan(2.4 * gapAt(beds, 0.25));
});

it('keeps the number that a save knows an older site by', () => {
  for (const [id, first] of Object.entries(settled))
    expect(deposits.find((one) => one.id === id)?.sites.length, id).toBeGreaterThanOrEqual(first);
});

it('sets every place by the way on ground that carries all of it', () => {
  const wrong: string[] = [];
  for (const { kind, at, heading, size } of waysides) {
    const [x, y, z] = at;
    const say = (what: string) => wrong.push(`${kind} at ${at.join()} ${what}`);
    if (carriedBack(x, z) || !land.reaches(x, y, z)) say('cannot be reached');
    if (Math.abs((ground.heightAt(x, z) ?? 0) - y) > 0.3) say('is not on the ground');
    const [long, wide] = stances[kind];
    const [c, s] = [Math.cos(heading) * size, Math.sin(heading) * size];
    for (const [u, v] of [
      [long, 0],
      [0, wide],
    ] as const) {
      // prettier-ignore
      const ends = [1, -1].map(
        (k) => ground.heightAt(x + k * (u * c + v * s), z + k * (v * c - u * s)) ?? 0,
      );
      // It is tipped with the slope, so only a hump or a hollow under it leaves a gap.
      if (Math.abs(((ends[0] ?? 0) + (ends[1] ?? 0)) / 2 - y) > 0.9) say('hangs over a hollow');
    }
  }
  expect(wrong).toEqual([]);
});

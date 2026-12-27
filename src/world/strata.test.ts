import { expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { Strata } from './strata';

const deep = new Strata(() => -130);
const [x, z] = [40, 700];
const at = (y: number): Vec3 => [x, y, z];

it('lies between whoever is above it and whoever is below, and nobody else', () => {
  expect(deep.between(at(-20), at(-28))).toBe(0);
  expect(deep.between(at(-20), at(-60))).toBe(1);
  expect(deep.between(at(-60), at(-20))).toBe(1);
  expect(deep.between(at(-48), at(-72))).toBe(0);
  expect(deep.between(at(-60), at(-100))).toBe(1);
  // Only what is above falls silent. The deep can still be heard from up there.
  expect(deep.over(at(-20), at(-60))).toBe(1);
  expect(deep.over(at(-60), at(-20))).toBe(0);
});

it('begins little by little on the way through', () => {
  const y = deep.next(at(-20), 'below')?.y ?? 0;
  const ways = [2, 0.4, -0.4, -0.9, -2].map((off) => deep.between(at(-10), at(y + off)));
  expect(ways).toEqual([...ways].sort((a, b) => a - b));
  expect(ways[0]).toBe(0);
  expect(ways[2]).toBeGreaterThan(0);
  expect(ways[2]).toBeLessThan(1);
  expect(ways[4]).toBe(1);
});

it('is not there where there is no room under it, or where nothing is known of the bed', () => {
  for (const bed of [-34, -40, null]) {
    const strata = new Strata(() => bed);
    expect(strata.between(at(-20), at(-39.9)), String(bed)).toBeLessThan(0.05);
    expect(strata.channel(at(-60))).toBe(0);
  }
  // A cave under the land has other water in it.
  const land = new Strata(() => 12);
  expect(land.between(at(-20), at(-60))).toBe(0);
  expect(land.channel(at(Strata.channelAt(x, z)))).toBe(0);
});

it('knows the next one below and above', () => {
  const below = deep.next(at(-10), 'below');
  expect(below?.y).toBeCloseTo(-38, -1);
  expect(below?.much).toBe(1);
  expect(deep.next(at(-60), 'below')?.y).toBeCloseTo(-83, -1);
  expect(deep.next(at(-60), 'above')?.y).toBe(below?.y);
  expect(deep.next(at(-120), 'below')).toBeNull();
  expect(deep.next(at(-10), 'above')).toBeNull();
});

it('keeps a goal on the side that somebody is on', () => {
  const from = deep.next(at(-60), 'above')?.y ?? 0;
  const goal: [number, number, number] = [...at(-70)];
  deep.keep(at(-20), goal, 4);
  expect(goal[1]).toBeCloseTo(from + 4);
  goal[1] = -20;
  deep.keep(at(-60), goal, 4);
  expect(goal[1]).toBeCloseTo(from - 4);
});

it('opens the sea at one depth, and a few metres off it there is nothing', () => {
  for (const [px, pz] of [
    [x, z],
    [-450, -100],
    [220, 480],
  ] as const) {
    const y = Strata.channelAt(px, pz);
    const heard = (off: number) => deep.channel([px, y + off, pz]);
    expect(heard(0)).toBe(1);
    expect(heard(1.5)).toBe(1);
    expect(heard(4)).toBeGreaterThan(0.1);
    expect(heard(4)).toBeLessThan(0.8);
    expect([heard(6), heard(-6)]).toEqual([0, 0]);
  }
});

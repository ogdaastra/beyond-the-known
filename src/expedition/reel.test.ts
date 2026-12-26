import { expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { apart, BELLS, GAP, Reel, shine } from './reel';

const open = () => true;
/** Swims in a straight line, a little at a time. */
function swim(reel: Reel, from: Vec3, to: Vec3, clear: (a: Vec3, b: Vec3) => boolean = open): void {
  const steps = Math.ceil(apart(from, to) / 0.4);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const at = [0, 1, 2].map((k) => {
      const [a, b] = [from[k] ?? 0, to[k] ?? 0];
      return a + (b - a) * t;
    });
    reel.follow([at[0] ?? 0, at[1] ?? 0, at[2] ?? 0], clear);
  }
}

it('hangs a bell every few metres, until the reel is empty', () => {
  const reel = new Reel([0, -50, 0]);
  swim(reel, [0, -50, 0], [0, -50, 40]);
  expect(reel.bells.length).toBe(1 + Math.floor(40 / (GAP + 0.4)));
  expect(reel.open).toBe(true);
  swim(reel, [0, -50, 40], [0, -50, 400]);
  expect(reel.bells).toHaveLength(BELLS);
  expect(reel.open).toBe(false);
});

it('goes round a corner, and never through the rock', () => {
  // A wall along x = 2 that ends at z = 10.
  const clear = (a: Vec3, b: Vec3) => {
    if (a[0] < 2 === b[0] < 2) return true;
    const t = (2 - a[0]) / (b[0] - a[0]);
    return a[2] + (b[2] - a[2]) * t > 10;
  };
  const reel = new Reel([0, -50, 0]);
  swim(reel, [0, -50, 0], [0, -50, 11], clear);
  swim(reel, [0, -50, 11], [4, -50, 11], clear);
  swim(reel, [4, -50, 11], [4, -50, -20], clear);
  for (let i = 1; i < reel.bells.length; i++) {
    const [a, b] = [reel.bells[i - 1], reel.bells[i]];
    expect(a && b && clear(a, b)).toBe(true);
  }
  expect(reel.bells.at(-1)?.[0]).toBe(4);
});

it('is over when somebody is carried off, and keeps what already hangs', () => {
  const reel = new Reel([0, -50, 0]);
  swim(reel, [0, -50, 0], [0, -50, 20]);
  const before = reel.bells.length;
  reel.follow([300, 5, 0], open);
  expect(reel.open).toBe(false);
  expect(reel.bells).toHaveLength(before);
});

it('comes back from a save as it was, and wound out', () => {
  const reel = new Reel([0, -50, 0]);
  swim(reel, [0, -50, 0], [0, -50, 20]);
  const again = Reel.from(reel.bells);
  expect(again.bells).toEqual(reel.bells);
  expect(again.open).toBe(false);
});

it('runs its light towards the way back', () => {
  const brightest = (time: number) => {
    const all = Array.from({ length: 7 }, (_, i) => shine(i, time));
    return all.indexOf(Math.max(...all));
  };
  expect(brightest(0.1)).toBeGreaterThan(brightest(0.7));
  for (let i = 0; i < 30; i++) expect(shine(i, 3)).toBeGreaterThan(0.3);
});

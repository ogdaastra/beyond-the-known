import { expect, it } from 'vitest';
import { Bond, Bonds, DEAR, KNOWS } from './bonds';

const all = ['stone', 'shell', 'glass', 'own'];
const strokes = (bonds: Bonds, index: number, count: number) => {
  for (let i = 0; i < count; i++) {
    bonds.of(index).meets();
    bonds.of(index).stroked();
  }
};

it('knows somebody after a few strokes, and no better for many on one day', () => {
  const one = new Bond();
  one.stroked();
  one.stroked();
  expect(one.fond).toBe(0);
  for (let i = 0; i < 20; i++) one.stroked();
  expect(one.strokes).toBe(KNOWS);
  expect(one.fond).toBeGreaterThan(0.3);
  expect(one.fond).toBeLessThan(0.5);
  let before = one.fond;
  while (one.strokes < DEAR) {
    one.meets();
    one.stroked();
    expect(one.fond).toBeGreaterThan(before);
    before = one.fond;
  }
  expect(one.fond).toBe(1);
});

it('brings something seldom, and never on the first day', () => {
  const bonds = new Bonds();
  const one = bonds.of(2);
  for (let i = 0; i < 9; i++) one.stroked();
  expect(bonds.due(one, 9000, 0)).toBe(false);
  strokes(bonds, 2, 3);
  expect(bonds.due(one, 9000, 0)).toBe(true);
  expect(bonds.due(one, 9000, 0.9)).toBe(false);
  bonds.last = 9000;
  expect(bonds.due(one, 10000, 0)).toBe(false);
  expect(bonds.due(one, 12000, 0)).toBe(true);
});

it('gives everything once before anything comes twice, and its own only to a friend', () => {
  const bonds = new Bonds();
  const got: string[] = [];
  const next = (index: number) => {
    const item = bonds.choose(all, index) ?? '';
    bonds.took(item, index);
    got.push(item);
  };
  strokes(bonds, 0, DEAR);
  next(0);
  next(0);
  expect(got[1]).toBe('own');
  next(1);
  next(1);
  expect(new Set(got).size).toBe(4);
  next(1);
  expect(got[4]).not.toBe('own');
  expect(bonds.choose([], 0)).toBeNull();
});

it('is remembered by a save, each for itself, and forgotten by a new game', () => {
  const bonds = new Bonds();
  const kept = bonds.of(5);
  strokes(bonds, 5, 4);
  strokes(bonds, 1, 1);
  bonds.took('shell', 5);
  bonds.last = 77;
  const provider = bonds.saveProvider();
  const saved: unknown = JSON.parse(JSON.stringify(provider.capture()));
  provider.reset?.();
  // The animals hold on to what is theirs.
  expect(kept.strokes).toBe(0);
  provider.restore(provider.parse(saved));
  expect(kept).toMatchObject({ strokes: 4, brought: 1 });
  expect(bonds.of(1).strokes).toBe(1);
  expect(bonds.of(3).strokes).toBe(0);
  expect([bonds.given, bonds.last]).toEqual([['shell'], 77]);
  provider.restore(provider.parse({}));
  expect(kept.strokes).toBe(0);
});

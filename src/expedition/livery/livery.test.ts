import { expect, it } from 'vitest';
import type { Vec3 } from '../../contracts';
import {
  DRIES,
  handAt,
  Livery,
  liverySchema,
  patterns,
  paints,
  PRINTS,
  tidy,
  TITLE,
} from './livery';
import { typed } from './paint-menu';

const palm = handAt([0.9, 0.2, 0.1], [0, 1, 0], [3, 1.2, 0.1]);

it('is as the yard sent it until somebody opens a tin', () => {
  const livery = new Livery();
  expect(livery.plain).toBe(true);
  expect(livery.paint({ skin: 'magnolia' })).toBe(false);
  expect(livery.wet).toBe(0);
  expect(livery.press(palm)).toBe(false);

  expect(livery.paint({ skin: 'shed' })).toBe(true);
  expect(livery).toMatchObject({ plain: false, wet: DRIES });
  livery.strip();
  expect(livery.plain).toBe(true);
  livery.call('Dotty');
  expect(livery).toMatchObject({ plain: false, wet: 0 });
});

it('dries once, and a tin for a pattern that is not there wets nothing', () => {
  const livery = new Livery();
  livery.paint({ ink: 'digger' });
  expect(livery.wet).toBe(0);
  livery.paint({ pattern: 'swell' });
  expect(livery.dry(DRIES - 1)).toBe(false);
  expect(livery.dry(2)).toBe(true);
  expect(livery.dry(2)).toBe(false);
});

it('keeps the shape of a hand in wet paint, and loses it under the next coat', () => {
  const livery = new Livery();
  livery.paint({ skin: 'plaster' });
  for (let i = 0; i < PRINTS + 2; i++) expect(livery.press(palm)).toBe(true);
  expect(livery.prints).toHaveLength(PRINTS);
  const fresh = livery.prints[0]?.deep ?? 0;
  livery.dry(DRIES * 0.9);
  livery.press(palm);
  expect(livery.prints.at(-1)?.deep).toBeLessThan(fresh);
  livery.dry(DRIES);
  expect(livery.press(palm)).toBe(false);
  expect(livery.prints).toHaveLength(PRINTS);
  livery.paint({ skin: 'tarmac' });
  expect(livery.prints).toEqual([]);
});

it('lays a right hand flat on the skin, with its fingers away from whoever it belongs to', () => {
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const [normal, who] of [
    [
      [0, 1, 0],
      [3, 1.2, 0.1],
    ],
    [
      [0.6, 0.8, 0],
      [0.9, 3, 2],
    ],
    // Right over it, where it points nowhere.
    [
      [0, 1, 0],
      [0.9, 4, 0.1],
    ],
  ] as [Vec3, Vec3][]) {
    const { at, along, across } = handAt([0.9, 0.2, 0.1], normal, who);
    expect(Math.hypot(...along)).toBeCloseTo(1);
    expect(Math.hypot(...across)).toBeCloseTo(1);
    expect(dot(along, normal)).toBeCloseTo(0);
    expect(dot(across, normal)).toBeCloseTo(0);
    expect(dot(along, across)).toBeCloseTo(0);
    const away: Vec3 = [at[0] - who[0], at[1] - who[1], at[2] - who[2]];
    expect(dot(along, away)).toBeGreaterThanOrEqual(-1e-9);
  }
  // Somebody to starboard reaches in to port. Looking down, their thumb is towards the tail.
  expect(palm.along[0]).toBeCloseTo(-1);
  expect(palm.across[2]).toBeCloseTo(1);
});

it('comes back from a save as it was, and as built where it no longer makes sense', () => {
  const livery = new Livery();
  livery.paint({ skin: 'boiler_suit', trim: 'whitewash', pattern: 'eyes', ink: 'digger' });
  livery.call('  Dotty   Two ');
  livery.press(palm);
  const again = new Livery();
  const saved = JSON.stringify(livery.capture());
  again.restore(liverySchema.parse(JSON.parse(saved)));
  expect(JSON.stringify(again.capture())).toBe(saved);
  expect(again.title).toBe('Dotty Two');

  const odd = liverySchema.parse({ skin: 'gold_leaf', trim: 'shed', pattern: 'tartan', ink: 3 });
  expect(odd).toMatchObject({ skin: 'magnolia', trim: 'shed', pattern: 'plain', ink: 'hi_vis' });
});

it('has room for a name, and writes one from stencils as anybody would', () => {
  expect(tidy('Goes on for ever and ever')).toBe('Goes on for ever');
  expect(tidy('Goes on for all time')).toHaveLength(TITLE - 1);
  const write = (letters: string) => Array.from(letters).reduce(typed, '');
  expect(write('DOTTY')).toBe('Dotty');
  expect(write("O'MALLEY-JONES 2")).toBe("O'malley-Jones 2");
});

it('has tins and patterns with names of their own', () => {
  for (const list of [paints, patterns]) {
    expect(new Set(list.map(({ key }) => key)).size).toBe(list.length);
    expect(new Set(list.map(({ name }) => name)).size).toBe(list.length);
  }
});

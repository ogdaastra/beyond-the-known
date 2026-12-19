import { Color } from 'three';
import { expect, it } from 'vitest';
import { surfaceTint, underwaterTint, waterTint } from './water';

it('keeps a shallow shelf readable and reflects the day horizon at grazing angles', () => {
  const tint = new Color();
  const shelf = waterTint(2, new Color());
  expect(surfaceTint(2, 1, tint)).toBe(tint);
  expect(tint).toEqual(shelf.clone().lerp(new Color(0xdfe8dd), 0.02));
  const low = surfaceTint(2, 0.1, tint).r;
  expect(low).toBeGreaterThan(shelf.r);
  expect(surfaceTint(2, 0, tint).r).toBeGreaterThan(low);
  expect(surfaceTint(2, -1, tint)).toEqual(surfaceTint(2, 0, new Color()));
  expect(surfaceTint(2, 2, tint)).toEqual(surfaceTint(2, 1, new Color()));
});

it('holds horizontal stops and fades overhead light down to a faint deep cue', () => {
  const tint = new Color();
  let previous = Infinity;
  for (const metres of [2, 12, 35, 50]) {
    const level = waterTint(metres, new Color());
    expect(underwaterTint(metres, 0, tint)).toBe(tint);
    expect(tint).toEqual(level);
    expect(underwaterTint(metres, -1, tint)).toEqual(level);
    const up = underwaterTint(metres, 1, tint);
    expect(up.g).toBeGreaterThan(level.g);
    expect(up.g).toBeLessThan(previous);
    previous = up.g;
  }
  expect(underwaterTint(100, 1, tint)).toEqual(underwaterTint(50, 1, new Color()));
  expect(tint.g - waterTint(50, new Color()).g).toBeLessThan(0.01);
});

it.each([
  [0, '80bdb2', '93ccc1'],
  [2, '80bdb2', '93ccc1'],
  [5, '70a9a3', '8ac1b8'],
  [12, '326474', '6f9d9d'],
  [35, '142d43', '3c575f'],
  [50, '0b182a', '152330'],
  [80, '0b182a', '152330'],
] as const)(
  'keeps the documented horizontal and upward grading references at %i m',
  (metres, horizontal, up) => {
    const target = new Color();
    expect(underwaterTint(metres, 0, target).getHexString()).toBe(horizontal);
    expect(underwaterTint(metres, 1, target).getHexString()).toBe(up);
  },
);

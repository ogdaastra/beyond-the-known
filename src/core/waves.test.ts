import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { heightOf, pressing, SEAWARD, STILL_WATER, Waves } from './waves';

/** Open sea on every side, or a shoal. */
const sea = (height = 1, reach = 255, surf = 0) => {
  const waves = new Waves();
  const points = Uint8Array.from({ length: 8 }, (_, i) => (i % 2 ? surf : reach));
  waves.chart = { points, size: 2 };
  waves.set(height, 0);
  return waves;
};
const out: [number, number, number] = [0, 0, 0];

it('leaves the sea flat in fair weather, and nearly flat in a shower', () => {
  expect(heightOf(0)).toBe(0);
  expect(heightOf(0.1)).toBe(0);
  expect(heightOf(0.25)).toBeLessThan(0.12);
  expect(heightOf(1)).toBe(1);
  expect(sea(0).at(3, 8)).toEqual({ rise: 0, rate: 0, slope: [0, 0], breaks: 0 });
  // Nobody knows yet where the land is.
  const early = new Waves();
  early.set(1, 5);
  expect(early.height).toBe(0);
});

it('keeps the sea at its level, with crests that stand out further than the hollows', () => {
  const waves = sea();
  let [sum, high, low, n] = [0, 0, 0, 0];
  for (let s = 0; s < 300; s += 0.7)
    for (let x = -200; x < 200; x += 37) {
      waves.set(1, s);
      const { rise } = waves.at(x, x * 0.7);
      sum += rise;
      n++;
      high = Math.max(high, rise);
      low = Math.min(low, rise);
    }
  expect(Math.abs(sum / n)).toBeLessThan(0.05);
  expect(high).toBeGreaterThan(1.8);
  expect(high).toBeLessThan(3);
  expect(low).toBeLessThan(-1.3);
  expect(low).toBeGreaterThan(-2.2);
});

it('moves on by exactly as much as it says, at every point', () => {
  const waves = sea(1, 255, 90);
  const step = 1e-3;
  for (let i = 0; i < 40; i++) {
    const [x, z, s] = [i * 7.3 - 90, i * -11.9 + 60, i * 3.1];
    const height = (dx: number, dz: number, ds: number) => {
      waves.set(1, s + ds);
      return waves.rise(x + dx, z + dz);
    };
    const rate = (height(0, 0, step) - height(0, 0, -step)) / (2 * step);
    const along = (height(step, 0, 0) - height(-step, 0, 0)) / (2 * step);
    const aside = (height(0, step, 0) - height(0, -step, 0)) / (2 * step);
    waves.set(1, s);
    const here = waves.at(x, z);
    expect(here.rate).toBeCloseTo(rate, 3);
    expect(here.slope[0]).toBeCloseTo(along, 3);
    expect(here.slope[1]).toBeCloseTo(aside, 3);
  }
});

describe('whoever is in it', () => {
  it('goes up and down with the surface, and hardly at all once they dive', () => {
    const waves = sea();
    const strongest = (depth: number) => {
      let most = 0;
      for (let s = 0; s < 120; s += 0.1) {
        waves.set(1, s);
        waves.flow([3, -depth, 8], depth, out);
        most = Math.max(most, Math.hypot(...out));
      }
      return most;
    };
    const felt = [0, 1, 3, 6, 10, 14].map(strongest);
    for (const [i, now] of felt.entries()) if (i) expect(now).toBeLessThan(felt[i - 1] ?? 0);
    expect(felt[0]).toBeGreaterThan(4);
    expect(felt[3]).toBeLessThan(1.5);
    expect(felt[5]).toBeLessThan(0.1);
    expect(waves.flow([3, -STILL_WATER, 8], STILL_WATER, out)).toBe(0);
    expect(out).toEqual([0, 0, 0]);
  });

  it('is thrown on by a crest that breaks, and pushed under', () => {
    const waves = sea();
    const at: Vec3 = [3, 0, 8];
    let [crests, breaking] = [0, false];
    for (let s = 0; s < 300; s += 0.05) {
      waves.set(1, s);
      const thrown = waves.flow(at, 0, out);
      const on = out[0] * SEAWARD[0] + out[2] * SEAWARD[1];
      if (thrown > 0.6) {
        expect(on).toBeGreaterThan(3);
        const { rate, slope } = waves.at(at[0], at[2]);
        // Faster down than the surface goes there.
        expect(out[1]).toBeLessThan(rate + slope[0] * out[0] + slope[1] * out[2]);
        if (!breaking) crests++;
      }
      breaking = thrown > 0.6;
    }
    // Often enough to be minded, and never one straight after another.
    expect(crests).toBeGreaterThan(5);
    expect(crests).toBeLessThan(40);
  });

  it('is not pulled down for good, however long they hang there', () => {
    const waves = sea();
    for (const depth of [2, 3, 5, 8]) {
      const at: [number, number, number] = [3, -depth, 8];
      for (let s = 0; s < 120; s += 0.05) {
        waves.set(1, s);
        waves.flow(at, waves.rise(at[0], at[2]) - at[1], out);
        for (const i of [0, 1, 2] as const) at[i] += out[i] * 0.05;
      }
      expect(Math.abs(at[1] + depth)).toBeLessThan(1.4);
    }
  });

  it('is left alone where no waves get to', () => {
    const waves = sea(1, 0);
    for (let s = 0; s < 60; s += 0.5) {
      waves.set(1, s);
      expect(waves.flow([3, 0, 8], 0, out)).toBe(0);
      expect(out).toEqual([0, 0, 0]);
    }
  });
});

it('is calmer round something large that lies in it', () => {
  const waves = sea();
  Object.assign(waves.lee, { x: 0, z: 0, inner: 10, outer: 30 });
  const most = (x: number) => {
    let high = 0;
    for (let s = 0; s < 60; s += 0.2) {
      waves.set(1, s);
      high = Math.max(high, Math.abs(waves.rise(x, 0)));
    }
    return high;
  };
  expect(most(5)).toBeLessThan(0.3 * most(50));
});

it('does not count a crest far overhead as depth', () => {
  expect(pressing(0)).toBe(1);
  expect(pressing(14)).toBe(0);
  // Whatever goes down gets deeper with every metre, crest or hollow.
  for (const rise of [2.5, -1.9]) {
    let last = -Infinity;
    for (let under = 0; under < 20; under += 0.25) {
      const depth = under + rise * pressing(under);
      expect(depth).toBeGreaterThan(last);
      last = depth;
    }
  }
});

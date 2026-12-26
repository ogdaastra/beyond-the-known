import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { Structure, upright, Walls, type Block } from './walls';

type Point = [number, number, number];
const { abs, cos, hypot, sin } = Math;
const box = (at: Vec3, half: Vec3, turn = 0, cut?: number): Block => ({
  ...{ at, half, axes: upright(turn), cut },
});
/** Two rooms with a corridor between them, forty metres down, turned by a third of a circle. */
const home = new Structure(
  [-6, 0, 6].map((off) =>
    box(
      [off * cos(2), -40, -off * sin(2)],
      off ? [3, 1.8, 3] : [3.2, 1.4, 1.25],
      2,
      off ? 4.4 : undefined,
    ),
  ),
);
const built = (...all: Structure[]) => {
  const walls = new Walls();
  walls.update(all);
  return walls;
};
const apart = (a: Vec3, b: Vec3) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('what is built in the sea', () => {
  it('knows how far off a turned box is, and that its corners are cut', () => {
    const walls = built(new Structure([box([0, 0, 0], [3, 2, 1], Math.PI / 2)]));
    expect(walls.gap([0, 0, 5])).toBeCloseTo(2);
    expect(walls.gap([5, 0, 0])).toBeCloseTo(4);
    expect(walls.gap([0, 0, 2.5])).toBeCloseTo(-0.5);
    expect(walls.gap([90, 0, 0], 20)).toBe(20);
    const cut = built(new Structure([box([0, 0, 0], [3, 2, 3], 0, 4.4)]));
    expect(cut.holds([2.9, 0, 0])).toBe(true);
    expect(cut.holds([2.8, 0, 2.8])).toBe(false);
  });

  it('leads somebody from one side to the other without touching it', () => {
    const walls = built(home);
    for (let i = 0; i < 24; i++) {
      const a = i * 0.262;
      const [p, goal] = [
        [14 * sin(a), -40 + (i % 5) - 2, 14 * cos(a)] as Point,
        [-14 * sin(a), -40, -14 * cos(a)] as Vec3,
      ];
      const next: Point = [0, 0, 0];
      let went = 0;
      for (let t = 0; t < 900 && apart(p, goal) > 0.3; t++) {
        walls.detour(p, goal, 0.3, i % 2 ? -0.4 : -36, next);
        const far = Math.max(0.01, apart(p, next));
        for (const k of [0, 1, 2] as const) p[k] += ((next[k] - p[k]) / far) * Math.min(far, 0.1);
        went += 0.1;
        expect(walls.gap(p)).toBeGreaterThan(0.1);
      }
      expect(apart(p, goal)).toBeLessThan(0.31);
      expect(went).toBeLessThan(60);
    }
  });

  it('lets nobody in, however they press, and moves them no further than they pressed', () => {
    const walls = built(home);
    const p: Point = [9, -40, 9];
    const v: Point = [0, 0, 0];
    for (let t = 0; t < 1200; t++) {
      const was: Vec3 = [...p];
      for (const k of [0, 1, 2] as const) v[k] += ((home.at[k] ?? 0) - p[k]) * 0.05;
      const pace = hypot(...v);
      for (const k of [0, 1, 2] as const) p[k] += v[k] / 30;
      walls.keep(p, v, 0.25, 1 / 30);
      expect(walls.gap(p)).toBeGreaterThan(0.24);
      expect(apart(was, p)).toBeLessThan(pace / 30 + 0.3);
    }
  });

  it('has those who were there first swim out of it, by a way that can be watched', () => {
    const walls = built(home);
    for (let i = 0; i < 40; i++) {
      const off = -8 + i * 0.4;
      const p: Point = [off * cos(2), -40 + ((i % 7) - 3) * 0.4, -off * sin(2) + (i % 3) - 1];
      for (let t = 0; t < 3; t += 1 / 30) {
        const was: Vec3 = [...p];
        walls.keep(p, null, 0.3, 1 / 30, { bed: -42 });
        expect(apart(was, p)).toBeLessThan(0.85);
      }
      expect(walls.gap(p)).toBeGreaterThan(0.29);
      expect(p[1]).toBeGreaterThan(-42);
    }
  });

  it('leads a round past it, and leaves the rest of that alone', () => {
    const walls = built(home);
    const marks = 200;
    const way = new Float32Array(marks * 3);
    for (let i = 0; i < marks; i++) {
      const a = (i / marks) * Math.PI * 2;
      way.set([60 * sin(a) - 60, -40, 60 * cos(a)], i * 3);
    }
    const moved = walls.bend(way, { girth: 2, low: -1, high: 1, fits: () => true });
    let aside = 0;
    for (let i = 0; i < marks; i++) {
      const [x = 0, z = 0] = moved.subarray(i * 2);
      const [a = 0, , b = 0] = way.subarray(i * 3);
      expect(walls.gap([a + x, -40, b + z])).toBeGreaterThan(1.8);
      if (abs(x) + abs(z) > 0.01) aside++;
      const [nx = 0, nz = 0] = moved.subarray(((i + 1) % marks) * 2);
      expect(hypot(nx - x, nz - z)).toBeLessThan(2.5);
    }
    expect(aside).toBeGreaterThan(5);
    expect(aside).toBeLessThan(marks / 2);
  });

  it('counts what was built, and not what rocks on the waves or drives by', () => {
    const walls = built(home);
    const { version } = walls;
    walls.update([home, new Structure([box([20, -40, 0], [2, 1, 1])], false)]);
    walls.update([new Structure(home.blocks.map((one) => ({ ...one })))]);
    expect(walls.version).toBe(version);
    walls.update([]);
    expect(walls.version).toBe(version + 1);
  });
});

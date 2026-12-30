import { describe, expect, it } from 'vitest';
import { eased, pack } from './eased';

/** Blocks of many sizes, some against each other and some bent, with corners of their own for each face. */
function stones(count: number) {
  let seed = 7;
  const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const at: number[] = [];
  const faces: number[] = [];
  for (let n = 0; n < count; n++) {
    const [x, y, z] = [any(), any(), any()].map((v) => Math.round(40 * v) - 20);
    const bend = n % 3 ? 0 : 0.2 * any();
    const side = (corners: readonly (readonly [number, number, number])[]) => {
      const start = at.length / 3;
      for (const [u, v, w] of corners)
        at.push((x ?? 0) + u + bend * v, (y ?? 0) + v, (z ?? 0) + w + bend * u * v);
      faces.push(start, start + 1, start + 2, start, start + 2, start + 3);
    };
    side([
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ]);
    side([
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ]);
    side([
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ]);
    side([
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ]);
    side([
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ]);
  }
  return { at, faces };
}

/** The same by the shortest way to say it. */
function plainly(at: readonly number[], faces: readonly number[]) {
  const own = new Float32Array(at.length);
  for (let i = 0; i < faces.length; i += 3) {
    const corners = faces.slice(i, i + 3);
    const [a = [], b = [], c = []] = corners.map((n) => at.slice(3 * n, 3 * n + 3));
    const [u, v] = [b, c].map((p) => p.map((value, k) => value - (a[k] ?? 0)));
    const turned = [1, 2, 0].map((k, j) => {
      const l = [2, 0, 1][j] ?? 0;
      return (u?.[k] ?? 0) * (v?.[l] ?? 0) - (u?.[l] ?? 0) * (v?.[k] ?? 0);
    });
    for (const n of corners)
      turned.forEach((value, k) => (own[3 * n + k] = (own[3 * n + k] ?? 0) + value));
  }
  const all = Array.from({ length: at.length / 3 }, (_, i) => ({
    key: at
      .slice(3 * i, 3 * i + 3)
      .map((v) => Math.round(500 * v))
      .join(),
    way: [...own.slice(3 * i, 3 * i + 3)],
    size: Math.fround(Math.hypot(...own.slice(3 * i, 3 * i + 3)) || 1),
  }));
  return all.flatMap((one) => {
    const sum = [0, 0, 0];
    for (const other of all) {
      if (other.key !== one.key) continue;
      const turn = one.way.reduce((total, value, k) => total + value * (other.way[k] ?? 0), 0);
      if (one === other || turn >= Math.cos((37 * Math.PI) / 180) * one.size * other.size)
        other.way.forEach((value, k) => (sum[k] = (sum[k] ?? 0) + value));
    }
    const long = Math.hypot(...sum) || 1;
    return sum.map((value) => Math.fround(value / long));
  });
}

describe('the light on dressed stone', () => {
  it('goes round what is bent and stops at an edge', () => {
    const { at, faces } = stones(120);
    const right = plainly(at, faces);
    eased(at, faces).forEach((v, i) => {
      expect(Math.abs(v - (right[i] ?? 9))).toBeLessThan(1e-6);
    });
  });

  it('is quick', () => {
    const { at, faces } = stones(20_000);
    const began = performance.now();
    expect(eased(at, faces)).toHaveLength(at.length);
    // It takes about 0.2 s.
    expect(performance.now() - began).toBeLessThan(3000);
  });

  it('keeps only the corners that are felt', () => {
    const { vertices, indices } = pack([0, 0, 0, 1, 0, 0, 2, 0, 0, 3, 0, 0], [3, 1, 2, 2, 1, 3]);
    expect([...vertices]).toEqual([3, 0, 0, 1, 0, 0, 2, 0, 0]);
    expect([...indices]).toEqual([0, 1, 2, 2, 1, 0]);
  });
});

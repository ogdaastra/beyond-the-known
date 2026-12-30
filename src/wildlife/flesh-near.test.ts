import { expect, it } from 'vitest';
import { nearestFour } from './flesh';

it('finds the four nearest points, and the first of those that are as far', () => {
  let seed = 11;
  const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // A body is the same on both sides, so many points are exactly as far as another.
  const count = 400;
  const points = Array.from({ length: count / 2 }, () => {
    const [x, y, z] = [any(), Math.round(8 * any()) / 8, Math.round(20 * any()) / 4];
    return [x, y, z, -x, y, z];
  }).flat();
  const { near, gaps, nearest } = nearestFour(points, count);
  for (let i = 0; i < 300; i++) {
    const [x, y, z] = [i % 3 ? 0 : any(), any(), 6 * any() - 0.5];
    const all = Array.from({ length: count }, (_, k) => {
      const [dx, dy, dz] = [
        (points[3 * k] ?? 0) - x,
        (points[3 * k + 1] ?? 0) - y,
        (points[3 * k + 2] ?? 0) - z,
      ];
      return { k, gap: dx * dx + dy * dy + dz * dz };
    }).sort((a, b) => a.gap - b.gap || a.k - b.k);
    nearest(x, y, z);
    expect(near).toEqual(all.slice(0, 4).map(({ k }) => k));
    expect(gaps).toEqual(all.slice(0, 4).map(({ gap }) => gap));
  }
});

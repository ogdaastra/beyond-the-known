import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import layout from '../../../public/streamed/world.json';
import { COURT, viaduct, ways } from '../../../src/world/city/plan';
import { survey } from '../survey';

const { sample } = survey(
  layout.tiles
    .filter(({ x }) => x > 0)
    .map(({ x, z, file }) => {
      const data = readFileSync(new URL('../../../public/streamed/' + file, import.meta.url));
      const heights = Float32Array.from({ length: data.length / 4 }, (_, i) =>
        data.readFloatLE(4 * i),
      );
      return { x, z, file, heights };
    }),
);
/** Between the samples of the survey, which are 2 m apart. */
function at(x: number, z: number) {
  const [i, j] = [2 * Math.floor(x / 2), 2 * Math.floor(z / 2)];
  const [u, v] = [(x - i) / 2, (z - j) / 2];
  const corner = (a: number, b: number) => {
    const y = sample(i + a, j + b);
    if (y === null) throw new Error('Outside the city');
    return y;
  };
  const north = u ? corner(0, 0) * (1 - u) + corner(2, 0) * u : corner(0, 0);
  if (!v) return north;
  return north * (1 - v) + (u ? corner(0, 2) * (1 - u) + corner(2, 2) * u : corner(0, 2)) * v;
}

it('lands the bridge level on both banks, over open water', () => {
  for (const x of [viaduct.from, viaduct.to, viaduct.to + 4])
    expect(Math.abs(at(x, viaduct.z) - viaduct.level(x)), String(x)).toBeLessThan(0.3);
  expect(at(152, viaduct.z)).toBeLessThan(-8);
  for (const [x, z] of [
    [200, 30],
    [228, 60],
    [228, 100],
  ] as const)
    expect(at(x, z)).toBe(COURT);
});

it('keeps every path and stair to a grade that can be walked', () => {
  for (const { id, at: way } of ways)
    for (let i = 1; i < way.length; i++) {
      const [ax, ay, az] = way[i - 1] ?? [0, 0, 0];
      const [bx, by, bz] = way[i] ?? [0, 0, 0];
      const long = Math.hypot(bx - ax, bz - az);
      expect(Math.abs(by - ay) / long, `${id} ${String(i)}`).toBeLessThan(0.75);
      // Corners are rounded by the next leg, and the last step comes out on level ground.
      for (let s = 3; s < long - 3; s++) {
        const [x, z] = [ax + ((bx - ax) * s) / long, az + ((bz - az) * s) / long];
        const off = at(x, z) - ay - ((by - ay) * s) / long;
        expect(Math.abs(off), `${id} ${x.toFixed(0)},${z.toFixed(0)}`).toBeLessThan(1.2);
      }
    }
});

it('leaves no way out of the survey on foot', () => {
  for (let v = 130; v < 254; v += 2) {
    expect(at(v, 254)).toBeLessThan(-8);
    expect(at(v, 2) < -8 || v < 138).toBe(true);
    expect(at(v + 124, 254)).toBeLessThan(-8);
  }
});

import { expect, test } from 'vitest';
import { courses, nearest, passing } from './flow';
import { plumes, SPENT } from './plan';

const { hypot } = Math;
type Point = [number, number, number];
const flowAt = (...at: Point): Point | null => {
  const out: Point = [0, 0, 0];
  return passing(at, out) ? out : null;
};

test('each stream runs along its line, and never slower than somebody swims', () => {
  for (const { stream, points } of courses)
    points.slice(1, -1).forEach(({ at: [x, y, z], far }, i) => {
      const next = points[i + 2]?.at ?? [x, y, z];
      const way = [next[0] - x, next[1] - y, next[2] - z] as const;
      const flow = flowAt(x, y, z);
      if (!flow) throw new Error(`${stream.id} stands still`);
      const pace =
        (flow[0] * way[0] + flow[1] * way[1] + flow[2] * way[2]) / Math.max(0.01, hypot(...way));
      const last = points.at(-1)?.far ?? 0;
      expect(pace, `${stream.id} after ${far.toFixed(0)} m`).toBeGreaterThan(
        far > 24 && last - far > 24 ? 2.4 : 0.8,
      );
      // Swift, and still something that a hand can hold on in.
      expect(hypot(...flow)).toBeLessThan(7.2);
    });
});

test('a stream draws whoever is beside its middle back into it, and holds nobody at its edge', () => {
  for (const { stream, points } of courses) {
    const { at } = points[Math.floor(points.length / 2)] ?? {};
    if (!at) throw new Error('No middle');
    const [x, y, z, r] = at;
    const under = flowAt(x, y - 0.5 * r, z);
    expect(under?.[1] ?? 0, stream.id).toBeGreaterThan(0.2);
    const edge = flowAt(x, y - 0.97 * r, z);
    expect(hypot(...(edge ?? [0, 0, 0]))).toBeLessThan(0.7);
    expect(flowAt(x, y - 1.3 * r, z)).toBeNull();
  }
});

test('streams go on without a jump from one point to the next', () => {
  for (const { points } of courses)
    for (let i = 1; i + 1 < points.length; i++) {
      const [a, b] = [points[i], points[i + 1]];
      if (!a || !b) continue;
      const before = flowAt(a.at[0], a.at[1], a.at[2]) ?? [0, 0, 0];
      const after = flowAt(b.at[0], b.at[1], b.at[2]) ?? [0, 0, 0];
      const jump = hypot(after[0] - before[0], after[1] - before[1], after[2] - before[2]);
      expect(jump).toBeLessThan(2.6);
    }
});

test('gas lifts whoever is in it and lets them go under the surface', () => {
  for (const {
    at: [x, foot, z],
    lift,
  } of plumes) {
    const half = flowAt(x, foot / 2, z);
    if (!lift) {
      expect(half).toBeNull();
      continue;
    }
    expect(half?.[1]).toBeCloseTo(lift, 1);
    // From the foot to the surface in the time of one breath with the first tank, or little more.
    expect(-foot / lift).toBeLessThan(75);
    expect(flowAt(x, -SPENT, z)?.[1]).toBeCloseTo(0, 5);
    // At the top it runs out to all sides.
    expect(flowAt(x + 2, -SPENT - 0.5, z)?.[0]).toBeGreaterThan(0.3);
    expect(flowAt(x + 60, foot / 2, z)).toBeNull();
  }
});

test('the ear is told of the nearest of them', () => {
  const [gas] = plumes;
  if (!gas) throw new Error('No gas');
  const [x, , z] = gas.at;
  expect(nearest([x + 20, -40, z])).toMatchObject({ gas: true, at: [x, -40, z] });
  expect(nearest([x + 20, -40, z]).far).toBeCloseTo(20 - gas.r);
});

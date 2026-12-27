import { expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { Shape, type Feel } from './shape';

type Box = readonly [low: Vec3, high: Vec3];

/** Hollows cut out of solid rock. What is inside any of them is empty. */
function hollow(...boxes: readonly Box[]): Feel {
  const inside = (p: Vec3) =>
    boxes.some(([low, high]) => p.every((v, k) => v > (low[k] ?? 0) && v < (high[k] ?? 0)));
  const step = 0.05;
  return (from, way, most) => {
    let was = from;
    for (let far = step; far <= most; far += step) {
      const at: Vec3 = [from[0] + way[0] * far, from[1] + way[1] * far, from[2] + way[2] * far];
      if (!inside(at)) {
        // The side that it went out by.
        const k = [0, 1, 2].find((i) => {
          const back = [...was] as [number, number, number];
          back[i] = at[i] ?? 0;
          return !inside(back);
        });
        const normal = [0, 0, 0] as [number, number, number];
        normal[k ?? 0] = -Math.sign(way[k as 0 | 1 | 2] || 1);
        return { distance: far, point: at, normal };
      }
      was = at;
    }
    return null;
  };
}

const cave: Box = [
  [-6, 0, -9],
  [6, 6, 9],
];
/** Three metres wide, off to the left. */
const tunnel: Box = [
  [-36, 0, -1.5],
  [-5.9, 3, 1.5],
];
const listen = (feel: Feel, ear: Vec3, seconds = 4, shape = new Shape()) => {
  for (let t = 0; t < seconds; t += 1 / 60) shape.update(1 / 60, ear, feel);
  return shape;
};
const open = (shape: Shape) => shape.mouths.filter(({ share }) => share > 0);

it('hears a side tunnel where it opens, and nothing where the rock is whole', () => {
  const [mouth, ...more] = open(listen(hollow(cave, tunnel), [0, 1.7, 0]));
  expect(more).toHaveLength(0);
  expect(mouth?.way[0]).toBeLessThan(-0.95);
  expect(mouth?.share).toBeGreaterThan(0.25);
  expect(mouth?.large).toBeLessThan(0.3);
  expect(open(listen(hollow(cave), [0, 1.7, 0]))).toHaveLength(0);
});

it('knows a hall behind the opening from a crawl', () => {
  const hall: Box = [
    [-40, 0, -12],
    [-10, 9, 12],
  ];
  const neck: Box = [
    [-10.1, 0, -1.5],
    [-5.9, 3, 1.5],
  ];
  const [mouth] = open(listen(hollow(cave, neck, hall), [0, 1.7, 0]));
  expect(mouth?.large).toBeGreaterThan(0.6);
});

it('is answered by the walls that face it, each from its own side', () => {
  const { sides } = listen(hollow(cave), [4.5, 1.7, 0]);
  const near = sides.reduce((a, b) => (a.far < b.far ? a : b));
  expect(near.way[0]).toBeGreaterThan(0.97);
  expect(near.far).toBeCloseTo(1.5, 0);
  // The floor is left out, or it would seem to be behind them.
  for (const { way, far } of sides) if (far < Infinity) expect(way[1]).toBeGreaterThan(-0.51);
});

it('forgets a tunnel that is behind a corner now', () => {
  const long: Box = [
    [-6, 0, -9],
    [6, 6, 70],
  ];
  const feel = hollow(long, tunnel);
  const shape = listen(feel, [0, 1.7, 0]);
  expect(open(shape).some(({ way }) => way[0] < -0.9)).toBe(true);
  for (let z = 0; z < 20; z += 0.05) shape.update(1 / 60, [0, 1.7, z], feel);
  expect(open(shape).some(({ way }) => way[0] < -0.6)).toBe(false);
});

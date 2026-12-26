import { expect, it } from 'vitest';
import type { GameServices, Vec3 } from '../contracts';
import type { Survey } from './resettle';
import { Unstuck } from './unstuck';

/** A beach in the south and a sea in the north, with a pit in the sand that nobody gets out of. */
const height = (x: number, z: number) =>
  Math.hypot(x - 20, z - 40) < 4 ? 1 : Math.max(-16, Math.min(6, z / 5));

function setUp(feet: Vec3, walls: (from: Vec3, to: Vec3) => boolean = () => false) {
  const at = [...feet] as [number, number, number];
  const moved: Vec3[] = [];
  const depth = ([x, y, z]: Vec3) => (height(x, z) < 0 ? Math.max(0, -y) : 0);
  const survey: Survey = {
    heightAt: height,
    depthAt: depth,
    blocked: () => false,
    sites: () => [],
    load: () => Promise.resolve(),
    landing: [0, 6, 60],
  };
  const unstuck = new Unstuck({
    feet: () => at,
    mode: () => 'walking',
    vessel: () => null,
    survey: () => survey,
    move: (to) => {
      moved.push(to);
      to.forEach((v, i) => (at[i] = v));
      return Promise.resolve();
    },
  });
  const clock = { paused: false, elapsed: 0 };
  unstuck.init({
    bus: { on: () => () => undefined, emit: () => undefined },
    clock,
    world: {
      sampleWater: (p: Vec3) => ({ submerged: depth(p) > 0, depth: depth(p) }),
    },
    physics: {
      raycast: (from: Vec3, way: Vec3, long: number) =>
        walls(from, [from[0] + way[0] * long, from[1] + way[1] * long, from[2] + way[2] * long])
          ? {}
          : null,
    },
  } as unknown as GameServices);
  const walk = (...way: Vec3[]) => {
    for (const p of way) {
      p.forEach((v, i) => (at[i] = v));
      unstuck.fixedUpdate();
    }
  };
  return { unstuck, moved, walk, at };
}

it('goes back to the last open place that somebody walked over', async () => {
  const { unstuck, moved, walk } = setUp([0, 6, 60]);
  walk([0, 6, 60], [10, 6, 50], [20, 1, 40]);
  await unstuck.free();
  expect(moved).toEqual([[10, 6, 50]]);
});

it('goes further each time that it is asked again', async () => {
  const { unstuck, moved, walk } = setUp([0, 6, 90]);
  walk([0, 6, 90], [10, 6, 60], [16, 6, 50], [20, 1, 40]);
  await unstuck.free();
  await unstuck.free();
  expect(moved.map(([, , z]) => z)).toEqual([50, 90]);
});

it('finds open ground for somebody whose game was loaded in a hole', async () => {
  const { unstuck, moved } = setUp([20, 1, 40]);
  await unstuck.free();
  const [[x, y, z] = [0, 0, 0]] = moved;
  expect(moved).toHaveLength(1);
  expect(Math.hypot(x - 20, z - 40)).toBeLessThan(12);
  expect(y).toBeCloseTo(height(x, z), 1);
});

it('gets a swimmer out from behind something that nobody can see, close under the waves', async () => {
  // Four walls round a piece of the sea.
  const inside = ([x, , z]: Vec3) => Math.abs(x) < 9 && Math.abs(z + 60) < 9;
  const { unstuck, moved } = setUp([0, -7, -60], (from, to) => inside(from) !== inside(to));
  await unstuck.free();
  const [to = [0, 0, 0] as Vec3] = moved;
  expect(inside(to)).toBe(false);
  expect(to[1]).toBeGreaterThan(-3);
  expect(Math.hypot(to[0], to[2] + 60)).toBeLessThan(25);
});

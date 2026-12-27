import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Bubbles } from './bubbles';
import { airIn, airOf, RoofAir, widthOf, type Climber, type Feel } from './roof-air';

/** Rock at a height for every point, as far as there is any. Its slope is measured on it. */
const under =
  (height: (x: number, z: number) => number | null): Feel =>
  (x, y, z, reach, out) => {
    const at = height(x, z);
    if (at === null || at < y || at > y + reach) return false;
    const [dx, dz] = [(height(x + 0.01, z) ?? at) - at, (height(x, z + 0.01) ?? at) - at];
    const long = Math.hypot(dx, dz, 0.01);
    Object.assign(out, { y: at, nx: dx / long, ny: -0.01 / long, nz: dz / long });
    return true;
  };
const eye = new Vector3(0, -12, 0);
const held = (air: RoofAir) => [...air.pools].reduce((sum, pool) => sum + pool.air, 0);
const wait = (air: RoofAir, seconds: number) => {
  for (let i = 0; i < seconds * 30; i++) air.update(1 / 30, eye);
};
const bubble = (at: Vector3, size = 0.02): Climber => ({
  at,
  velocity: new Vector3(),
  size,
  under: at.y,
  ran: -1,
  since: 0,
  lie: { y: 0, nx: 0, ny: -1, nz: 0 },
});

it('runs up along the rock to the highest place, and stays there', () => {
  // A roof that rises from both sides to a ridge at x = 0.
  const air = new RoofAir(under((x) => -10 - Math.abs(x) * 0.4));
  const one = bubble(new Vector3(1, -10.4, 0));
  let last = one.at.y;
  let steps = 0;
  while (air.creep(one, 1 / 60) && steps++ < 2000) {
    expect(one.at.y).toBeGreaterThan(last - 0.03);
    last = one.at.y;
  }
  expect(steps).toBeLessThan(2000);
  expect(air.pools.size).toBe(1);
  expect(held(air)).toBeCloseTo(airIn(0.02), 8);
  const [pool] = air.pools;
  expect(pool?.x).toBeLessThan(0.9);
});

it('joins into pools as wide as what they hold, and none of the air is lost', () => {
  const air = new RoofAir(under(() => -10));
  let given = 0;
  for (let i = 0; i < 400; i++) {
    air.arrive(new Vector3(Math.sin(i * 7) * 0.3, -10, Math.cos(i * 5) * 0.3), airIn(0.03));
    given += airIn(0.03);
    air.update(1 / 30, eye);
  }
  wait(air, 12);
  expect(held(air) / given).toBeCloseTo(1, 5);
  expect(air.pools.size).toBeLessThan(40);
  const widest = Math.max(...[...air.pools].map(({ wide }) => wide));
  expect(widest).toBeGreaterThan(0.25);
  expect(widest).toBeLessThan(1.7);
  expect(airOf(widthOf(0.01))).toBeCloseTo(0.01, 8);
});

it('trembles as something goes by, and comes to rest', () => {
  const air = new RoofAir(under(() => -10));
  air.arrive(new Vector3(0, -10, 0), 0.004);
  wait(air, 12);
  const [pool] = air.pools;
  expect(pool?.stir).toBeLessThan(0.01);
  air.disturb(new Vector3(0, -11, 0), 2, 1);
  expect(pool?.stir).toBeGreaterThan(0.4);
  air.disturb(new Vector3(9, -11, 0), 2, 1);
  wait(air, 12);
  expect(pool?.stir).toBeLessThan(0.01);
});

it('is there again after a save, in little space, unless its rock is gone', () => {
  let rock = true;
  const feel = under((x) => (rock || x < 0 ? -10 : null));
  const air = new RoofAir(feel);
  for (let i = 0; i < 60; i++)
    air.arrive(new Vector3(((i % 12) - 5.5) * 2, -10, Math.floor(i / 12) * 2), 0.0005);
  const before = [...air.pools].map(({ x }) => x);
  expect(before.length).toBeGreaterThan(40);
  const save = air.saveProvider();
  const text = JSON.stringify(save.capture());
  expect(text.length).toBeLessThan(before.length * 11 + 40);

  let firm = false;
  const again = new RoofAir(feel, () => firm);
  const from = again.saveProvider();
  from.restore(from.parse(JSON.parse(text)));
  expect(again.pools.size).toBe(before.length);
  expect(held(again) / held(air)).toBeCloseTo(1, 1);
  rock = false;
  // Land that has not come in yet is no reason to lose any.
  wait(again, 3);
  expect(again.pools.size).toBe(before.length);
  firm = true;
  wait(again, 3);
  expect(again.pools.size).toBe(before.filter((x) => x < 0).length);
  expect([...again.pools].every(({ seated }) => seated)).toBe(true);

  from.restore(from.parse({ pools: 'not what was written' }));
  expect(again.pools.size).toBeLessThan(3);
  from.restore(from.parse({}));
  expect(again.pools.size).toBe(0);
});

it('keeps what is breathed out under a roof, near or high, and lets go what is not', () => {
  const render = { add: () => undefined, remove: () => undefined };
  const breathe = (roof: number | null) => {
    const air = new RoofAir(under(() => roof));
    const bubbles = new Bubbles(render, 60, 'air', air);
    for (let i = 0; i < 200; i++) bubbles.add(new Vector3(0, -12, 0), new Vector3(), 0.02);
    for (let i = 0; i < 30 * 70; i++) {
      bubbles.update(1 / 30, 0);
      air.update(1 / 30, eye);
    }
    bubbles.dispose();
    return held(air) / (200 * airIn(0.02));
  };
  expect(breathe(-10)).toBeCloseTo(1, 1);
  // One in four of those that go too far to be watched stands for the others.
  expect(breathe(-0.5)).toBeGreaterThan(0.4);
  expect(breathe(null)).toBe(0);
});

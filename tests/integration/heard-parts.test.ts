import { expect, it } from 'vitest';
import type { LargeBody, Vec3, Whereabout } from '../../src/contracts';
import { Round, type Point } from '../../src/wildlife/round';
import { creatures, stage } from './sea-stage';

const STEP = 0.05;
const apart = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const at = (where: Whereabout): Point => {
  const out: Point = [0, 0, 0];
  where(out);
  return out;
};
const way = (habit: string) =>
  new Round(creatures.find((one) => one.habit === habit)?.round ?? []).sample(120, [0, 0, 0]);

/** Runs it for a while, and says how long the animal is heard to be and how fast its limbs went. */
function hears(here: Awaited<ReturnType<typeof stage>>, body: LargeBody, seconds = 12) {
  let long = 0;
  const fastest = body.limbs.map(() => 0);
  let was = body.limbs.map(at);
  for (let t = 0; t < seconds; t += STEP) {
    here.step(STEP);
    const now = body.limbs.map(at);
    const chest = at(body.chest);
    now.forEach((limb, i) => {
      long = Math.max(long, apart(limb, chest));
      if (t > 1) fastest[i] = Math.max(fastest[i] ?? 0, apart(limb, was[i] ?? limb) / STEP);
    });
    was = now;
  }
  return { long, fastest };
}

it(
  'is heard to be as long as it is, with each fin where it is drawn',
  { timeout: 40_000 },
  async () => {
    // Somebody in the water right on its way.
    const spot = way('roams');
    const here = await stage([spot[0], spot[1] + 8, spot[2]], 92 / 1.3, 80);
    const [bus] = here.living.bodies;
    const [animal] = here.living.giants;
    if (!bus || !animal) throw new Error('Nothing there');
    const { long, fastest } = hears(here, bus);
    expect(bus.far).toBeLessThan(60);
    expect(long).toBeGreaterThan(26);
    const nose = animal.spine[0] ?? [0, 0, 0];
    const [tail, left, right] = bus.limbs.map(at);
    if (!tail || !left || !right) throw new Error('No limbs');
    expect(apart(nose, tail)).toBeGreaterThan(30);
    // Its flippers are out to either side, and go up and down faster than it swims.
    expect(apart(left, right)).toBeGreaterThan(8);
    expect(apart(left, right)).toBeLessThan(13);
    for (const speed of fastest) {
      expect(speed).toBeGreaterThan(1);
      expect(speed).toBeLessThan(12);
    }
  },
);

it('holds still before it opens its mouth, and not after', { timeout: 40_000 }, async () => {
  const spot = way('roams');
  const here = await stage([spot[0], spot[1] + 5, spot[2]], 40 / 1.3, 80);
  const [bus] = here.living.bodies;
  if (!bus) throw new Error('Nothing there');
  let [before, after] = [0, 0];
  for (let t = 0; t < 70; t += 0.2) {
    here.step(0.2);
    const roared = here.heard.some(({ name }) => /^giant_(roar|hello)/.test(name));
    if (roared) after = Math.max(after, bus.still);
    else before = Math.max(before, bus.still);
  }
  expect(before).toBeGreaterThan(0.9);
  expect(after).toBe(0);
});

it('has a body to be heard for each of the others', { timeout: 40_000 }, async () => {
  const spot = way('walks_shelf');
  const here = await stage([spot[0], spot[1] + 6, spot[2]], 100, 80);
  const [walker] = here.giants.hoopbacks;
  expect(here.giants.bodies).toHaveLength(
    here.giants.hoopbacks.length + here.giants.overcasts.length + 1 + here.giants.stoops.length,
  );
  expect(here.deep.bodies).toHaveLength(1);
  const [first] = here.giants.bodies;
  if (!walker || !first) throw new Error('Nothing there');
  const { fastest } = hears(here, first, 8);
  // One foot at a time, or none.
  const still = first.limbs.filter((_, i) => (fastest[i] ?? 0) < 0.01).length;
  expect(still).toBeLessThan(first.limbs.length);
  // Whatever it does, it is where the animal is.
  for (const body of [...here.giants.bodies, ...here.deep.bodies])
    if (body.far < 100)
      for (const limb of body.limbs)
        for (const v of at(limb)) expect(Number.isFinite(v)).toBe(true);
});

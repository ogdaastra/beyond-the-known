import { expect, it } from 'vitest';
import { eclipseAt, EVERY, FIRST, HALF, passageAt, sunLeft, uncovered } from './neighbour';
import { DAY, daylightAt, Sky, sunAt, weatherAt } from './sky';

/** The middles of more of them than anybody will ever sit through. */
const all = Array.from({ length: 14 }, (_, i) => FIRST + i * EVERY);
const apart = ([ax, ay, az]: readonly number[], [bx, by, bz]: readonly number[]) =>
  Math.acos(Math.min(1, (ax ?? 0) * (bx ?? 0) + (ay ?? 0) * (by ?? 0) + (az ?? 0) * (bz ?? 0)));

it('lets nobody see it in their first hours, and nobody wait for it for ever', () => {
  expect(FIRST).toBeGreaterThan(5 * 3600);
  expect(FIRST).toBeLessThan(7 * 3600);
  expect(EVERY).toBeLessThan(8 * 3600);
  for (let s = 0; s < FIRST - HALF; s += 7) expect(eclipseAt(s)).toBe(0);
});

it('is over in a few minutes, and dark for about one of them', () => {
  const count = (when: (s: number) => boolean) => {
    let seconds = 0;
    for (let s = FIRST - 400; s < FIRST + 400; s++) if (when(s)) seconds++;
    return seconds;
  };
  expect(count((s) => sunLeft(s) < 1)).toBeCloseTo(2 * HALF, -1);
  expect(count((s) => sunLeft(s) === 0)).toBeGreaterThan(50);
  expect(count((s) => sunLeft(s) === 0)).toBeLessThan(80);
  // Half of the sun is gone long before anybody would say that it is dark.
  const half = Array.from({ length: 200 }, (_, i) => FIRST - i).find((s) => sunLeft(s) > 0.5);
  expect(eclipseAt(half ?? FIRST)).toBeLessThan(0.35);
});

it('comes by day, high up, under an open sky, every time', () => {
  for (const middle of all) {
    expect(passageAt(middle + 100)).toBe(middle);
    expect(sunAt(middle)[1]).toBeGreaterThan(0.4);
    for (let s = middle - HALF; s <= middle + HALF; s += 10)
      expect(weatherAt(s)).toMatchObject({ weather: 'clear', gloom: 0, rain: 0, front: 0 });
    expect(daylightAt(middle)).toBeLessThan(0.02);
    expect(daylightAt(middle - HALF)).toBeGreaterThan(0.85);
    // The first of them ends not long before the evening.
    expect(daylightAt(middle + 0.7 * HALF)).toBeGreaterThan(0.5);
  }
});

it('takes the light away without a jump', () => {
  let last = daylightAt(FIRST - 300);
  for (let s = FIRST - 300; s < FIRST + 300; s += 0.5) {
    const now = daylightAt(s);
    expect(Math.abs(now - last), String(s - FIRST)).toBeLessThan(0.03);
    last = now;
  }
});

it('can be seen coming by anybody who watches the evenings', () => {
  const above = (seconds: number) => {
    const sky = new Sky();
    sky.pass(seconds);
    return { ...sky.neighbour, sun: sky.sun };
  };
  let before = Infinity;
  // The last days, at the same hour of each. It has been far out to one side, and closes in on the sun.
  for (let day = 3; day >= 0; day--) {
    const { way, size, left, sun } = above(FIRST - day * DAY);
    const far = apart(way, sun);
    expect(far).toBeLessThan(before);
    expect(left).toBe(day ? 1 : 0);
    expect(size).toBeLessThan(0.028);
    before = far;
  }
  expect(before).toBeLessThan(0.0075);
  // It touches the sun just when the sun begins to go, and from the side that it is said to come from.
  const { way, size, comes, sun } = above(FIRST - HALF);
  expect(apart(way, sun)).toBeCloseTo(0.02 + size, 3);
  const over = [way[0] - sun[0], way[2] - sun[2]] as const;
  expect(over[0] * comes[0] + over[1] * comes[1]).toBeGreaterThan(0);
});

it('counts what is left of the sun', () => {
  expect(uncovered(0.0275, 0.0475)).toBe(1);
  expect(uncovered(0.0275, 0.0075)).toBe(0);
  expect(uncovered(0.0275, 0.0275)).toBeCloseTo(0.6, 1);
  expect(uncovered(0.01, 0)).toBeCloseTo(0.75, 6);
});

it('is not slept through', () => {
  for (const middle of [FIRST, FIRST + EVERY]) {
    // Naps, one after the other, from the evening before.
    const sky = new Sky();
    sky.pass(middle - DAY);
    let woke = false;
    while (sky.seconds < middle) {
      const { seconds } = sky.outlook();
      expect(seconds).toBeGreaterThan(10);
      sky.pass(seconds);
      const left = middle - sky.seconds;
      if (left > 0 && left < HALF) woke = true;
    }
    expect(woke).toBe(true);
  }
});

it('is where it was when a game is loaded again', () => {
  const sky = new Sky();
  sky.pass(FIRST - 40);
  const again = new Sky();
  again.saveProvider().restore(sky.saveProvider().capture());
  expect(again.eclipse).toBeCloseTo(sky.eclipse, 6);
  expect(again.eclipse).toBeGreaterThan(0.8);
});

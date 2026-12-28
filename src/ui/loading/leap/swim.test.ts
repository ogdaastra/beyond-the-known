import { expect, it } from 'vitest';
import { HOP, Pilot, Swim, type Happening, type Leap } from './swim';

const fixed = () => 0.5;
/** Dives for so many seconds, lets go, and does in the air as it is told until it is back. */
function leap(swim: Swim, dive: number, air: (seconds: number) => boolean = () => false): Leap {
  let done: Leap | undefined;
  const all: Happening[] = [];
  const step = (hold: boolean) => {
    swim.step(1 / 120, hold, (one) => {
      all.push(one);
      if (one.kind === 'in') done = one.leap;
    });
  };
  for (let t = 0; t < dive; t += 1 / 120) step(true);
  for (let i = 0; i < 2400 && !done; i++) step(!swim.under && air(swim.since));
  if (!done) throw new Error('It never came down');
  expect(all.filter(({ kind }) => kind === 'out').length).toBeGreaterThan(0);
  return done;
}
const alone = () => {
  const swim = new Swim(0, fixed);
  // Nothing to bump into.
  Object.assign(swim, { planted: Infinity });
  return swim;
};

it('comes out higher after a deeper dive', () => {
  const [short, long] = [leap(alone(), 0.25), leap(alone(), 0.8)];
  expect(long.height).toBeGreaterThan(short.height + 2);
  expect(long).toMatchObject({ landing: 'clean', turns: 0 });
});

it('lands on its nose when a somersault is let go in time, and flat when it is not', () => {
  const landings = Array.from({ length: 12 }, (_, i) => leap(alone(), 0.9, (s) => s < i * 0.1));
  expect(landings.some(({ turns, landing }) => turns === 1 && landing === 'clean')).toBe(true);
  expect(landings.some(({ landing }) => landing === 'flop')).toBe(true);
});

it('goes higher with every good landing in a row, and starts again after a bad one', () => {
  const swim = alone();
  const first = leap(swim, 0.9);
  let last = first;
  for (let i = 0; i < 5; i++) last = leap(swim, 0.7);
  expect(swim.row).toBeGreaterThan(3);
  expect(last.height).toBeGreaterThan(first.height * 1.3);
  expect(swim.best).toBeGreaterThanOrEqual(last.height);
  for (let i = 0; i < 30 && swim.row; i++) leap(swim, 0.9, (s) => s < 0.1 * (i % 9));
  expect(swim.row).toBe(0);
});

it('leaps by itself for as long as it takes, and stays in the picture', () => {
  const [swim, pilot] = [new Swim(0, fixed), new Pilot(fixed)];
  let leaps = 0;
  for (let i = 0; i < 120 * 120; i++) {
    swim.step(1 / 120, pilot.holds(swim), (one) => {
      if (one.kind === 'in' && one.leap.height > HOP) leaps++;
    });
    expect(swim.y).toBeGreaterThan(-14);
    expect(swim.y).toBeLessThan(40);
  }
  expect(leaps).toBeGreaterThan(30);
  expect(swim.things.length).toBeLessThan(80);
});

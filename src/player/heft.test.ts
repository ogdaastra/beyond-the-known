import { expect, it } from 'vitest';
import { Heft, type Laden } from './heft';

const FRAME = 1 / 60;
const calm: Omit<Laden, 'dt'> = {
  ...{ still: false, lifts: 0, swims: false, out: 1, fear: 0, condition: 1 },
};
function go(heft: Heft, seconds: number, now: Partial<Laden>): number {
  let least = 1;
  for (let t = 0; t < seconds; t += FRAME) {
    heft.update({ dt: FRAME, ...calm, ...now });
    least = Math.min(least, heft.pace);
  }
  return least;
}

it('slows them a little for as long as they lift, and lets go of them soon after', () => {
  const heft = new Heft();
  const least = go(heft, 1.5, { lifts: 1 });
  expect(least).toBeLessThan(0.82);
  expect(least).toBeGreaterThanOrEqual(0.74);
  go(heft, 1.5, {});
  expect(heft.pace).toBeGreaterThan(0.98);
});

it('weighs on them out of the sea, not in it, and runs off in a few seconds', () => {
  const heft = new Heft();
  expect(go(heft, 10, { swims: true, lifts: 1 })).toBe(1);
  expect(heft.sodden).toBeCloseTo(0, 2);
  // Up to the chest in it there is nothing to carry yet, and nothing runs off.
  go(heft, 5, { out: 0 });
  expect(heft.sodden).toBeLessThan(0.05);
  const least = go(heft, 1.5, {});
  expect(heft.sodden).toBeGreaterThan(0.5);
  expect(least).toBeGreaterThan(0.8);
  go(heft, 8, {});
  expect(heft.pace).toBeGreaterThan(0.98);
  // It drips for longer than it is felt.
  expect(heft.runs).toBeGreaterThan(0.2);
  go(heft, 40, {});
  expect(heft.runs).toBeLessThan(0.02);
});

it('never slows anybody by more than a quarter, whatever comes together', () => {
  const heft = new Heft();
  go(heft, 10, { swims: true });
  expect(go(heft, 4, { lifts: 1 })).toBeGreaterThanOrEqual(0.74);
});

it.each([
  ['in danger', { fear: 0.9 }],
  ['badly hurt', { condition: 0.1 }],
  ['with reduced motion', { still: true }],
] as const)('holds nobody up %s', (_, now) => {
  const heft = new Heft();
  go(heft, 1, { lifts: 1 });
  go(heft, 0.7, { lifts: 1, ...now });
  expect(heft.pace).toBeGreaterThan(0.99);
  expect(go(heft, 2, { lifts: 1, ...now })).toBeGreaterThan(0.99);
});

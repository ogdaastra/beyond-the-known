import { expect, it } from 'vitest';
import { Acquaintance } from './acquaintance';

const STEP = 0.5;
const spend = (one: Acquaintance, far: number, seconds: number, there = true) => {
  for (let t = 0; t < seconds; t += STEP) one.meets(far, there, STEP);
};
/** It comes past, somebody stays with it for a while, and it goes on. */
const meet = (one: Acquaintance, seconds = 60) => {
  spend(one, 45, 5);
  spend(one, 12, seconds);
  spend(one, Infinity, 160);
};

it('stays a stranger for the whole of the first meeting', () => {
  const one = new Acquaintance();
  spend(one, 40, 300);
  // Seen from the beach, or through a window.
  spend(one, 10, 300, false);
  spend(one, Infinity, 200);
  expect(one.stranger).toBe(true);
  spend(one, 10, 400);
  expect(one.strange).toBe(1);
  // A short way off and back is still the same meeting.
  spend(one, 90, 60);
  expect(one.stranger).toBe(true);
  spend(one, 90, 160);
  expect(one.stranger).toBe(false);
  expect(one.strange).toBeLessThan(0.85);
});

it('is known a little better after every meeting, and never all at once', () => {
  const one = new Acquaintance();
  const strange: number[] = [one.strange];
  for (let i = 0; i < 16; i++) {
    meet(one);
    strange.push(one.strange);
  }
  strange.slice(1).forEach((now, i) => {
    expect(now).toBeLessThan(strange[i] ?? 0);
    expect((strange[i] ?? 0) - now).toBeLessThan(0.25);
  });
  expect(strange[3]).toBeGreaterThan(0.45);
  expect(strange[8]).toBeLessThan(0.3);
  expect(strange[16]).toBeLessThan(0.08);
});

it('keeps what it knows in a save, and guesses for one that is older', () => {
  const one = new Acquaintance();
  const saves = one.saveProvider();
  meet(one);
  spend(one, 10, 60);
  const saved = saves.parse(JSON.parse(JSON.stringify(saves.capture())));
  const strange = one.strange;
  const other = new Acquaintance();
  other.saveProvider().restore(saved);
  expect(other.strange).toBeCloseTo(strange, 2);
  saves.reset?.();
  expect(one.unwritten).toBe(true);
  expect(one.stranger).toBe(true);
  one.suppose(false, 90_000);
  expect(one.stranger).toBe(true);
  one.suppose(true, 600);
  expect(one.stranger).toBe(false);
  expect(one.strange).toBeGreaterThan(0.75);
  one.suppose(true, 90_000);
  expect(one.strange).toBeLessThan(0.3);
  expect(one.strange).toBeGreaterThan(0.15);
});

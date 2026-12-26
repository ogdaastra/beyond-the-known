import { expect, it } from 'vitest';
import { bodyOf, paceOf, type Nerves } from './body-voice';

const calm: Nerves = { fear: 0, struck: Infinity, hurt: false, gentle: false };

it('beats faster and louder the more they are afraid', () => {
  let before = { pace: 0, heart: 0, blood: 0 };
  for (let fear = 0; fear <= 1; fear += 0.05) {
    const now = { pace: paceOf(fear), ...bodyOf({ ...calm, fear }) };
    expect(now.pace).toBeGreaterThan(before.pace);
    expect(now.heart).toBeGreaterThanOrEqual(before.heart);
    expect(now.blood).toBeGreaterThanOrEqual(before.blood);
    before = now;
  }
  expect(paceOf(0)).toBeLessThan(60);
  expect(paceOf(1)).toBeGreaterThan(140);
  // A listening silence has a heart in it, and no blood yet.
  const listening = bodyOf({ ...calm, fear: 0.22 });
  expect(listening.heart).toBeGreaterThan(0.2);
  expect(listening.blood).toBe(0);
  expect(bodyOf(calm)).toEqual({ heart: 0, blood: 0 });
});

it('leaves a roar alone, and stays under what comes after it', () => {
  const after = (struck: number) => bodyOf({ ...calm, fear: 1, struck });
  expect(after(0.5)).toEqual({ heart: 0, blood: 0 });
  expect(after(8).heart).toBeCloseTo(0.5);
  expect(after(60).heart).toBe(1);
});

it('gives way to the heart of somebody who is badly hurt, and is softer when asked to be', () => {
  expect(bodyOf({ ...calm, fear: 1, hurt: true }).heart).toBe(0);
  expect(bodyOf({ ...calm, fear: 1, gentle: true }).heart).toBeCloseTo(0.6);
});

import { expect, it } from 'vitest';
import { bodyOf, heldPace, paceOf, type Nerves, gonePace } from './body-voice';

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

it('comes to the front once they hold their breath, slowly at first', () => {
  const alone = (fear: number, strain: number) => bodyOf({ ...calm, fear, held: 1, strain });
  expect(alone(0, 0).heart).toBeGreaterThan(0.3);
  for (const fear of [0, 0.4, 1]) {
    const before = bodyOf({ ...calm, fear });
    expect(alone(fear, 0).heart).toBeGreaterThan(before.heart);
    expect(alone(fear, 1).heart).toBeGreaterThan(alone(fear, 0).heart);
    expect(alone(fear, 1).blood).toBeGreaterThan(alone(fear, 0).blood);
    expect(alone(fear, 1).heart).toBeLessThan(1.4);
    expect(heldPace(fear, 1, 0)).toBeLessThan(paceOf(fear));
    expect(heldPace(fear, 1, 1)).toBeGreaterThanOrEqual(paceOf(fear));
    // Without it nothing is any different from before.
    expect(heldPace(fear)).toBe(paceOf(fear));
  }
  expect(bodyOf({ ...calm, held: 1, strain: 1, struck: 0.5 })).toEqual({ heart: 0, blood: 0 });
});

it('makes a heart without air race, and then slow down', () => {
  expect(gonePace(0, 0.5)).toBeGreaterThan(gonePace(0, 0) + 30);
  expect(gonePace(1, 1)).toBeCloseTo(38);
});

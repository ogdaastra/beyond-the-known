import { Color, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { glowLeft, seaHue, seaLoss, seaSight } from './sea-optics';

it('darkens and turns from green to blue on the way down, without a step', () => {
  const at = (metres: number) => seaHue(metres, new Color());
  let above = at(0);
  for (let metres = 0.5; metres <= 320; metres += 0.5) {
    const here = at(metres);
    // In the great deep there is light again, and it comes from below.
    if (metres <= 60) {
      expect(here.r).toBeLessThanOrEqual(above.r);
      expect(here.g).toBeLessThanOrEqual(above.g);
      expect(here.b).toBeLessThanOrEqual(above.b);
    }
    expect(Math.abs(above.g - here.g)).toBeLessThan(metres <= 60 ? 0.06 : 0.002);
    above = here;
  }
  expect(at(3).g / at(3).b).toBeGreaterThan(at(40).g / at(40).b);
  expect(at(-4)).toEqual(at(0));
  expect(at(326)).toEqual(at(290));
  // Some light is left even where there is least.
  expect(at(60).b).toBeGreaterThan(0);
});

it('lets a diver see far in the shallows and less far below', () => {
  expect(seaSight(2)).toBeGreaterThan(18);
  expect(seaSight(40)).toBeLessThan(12);
  expect(seaSight(40)).toBeGreaterThan(8);
});

it('loses the glow of a small vent far off by day, and finds it at night and from close to', () => {
  const vent = [0.145, 0.055, 0.011] as const;
  const loss = seaLoss(9, 0, new Vector3());
  const seen = (metres: number, sun = 1) => glowLeft(vent, metres, 9, sun, loss);
  expect(seen(52)).toBe(0);
  expect(seen(3)).toBe(1);
  expect(seen(52, 0)).toBeGreaterThan(0);
  expect(seen(20, 0)).toBe(1);
  // Swimming up to it, it comes on slowly.
  for (let metres = 60, last = 0; metres > 0; metres -= 0.1) {
    const now = seen(metres);
    expect(now).toBeGreaterThanOrEqual(last);
    expect(now - last).toBeLessThan(0.05);
    last = now;
  }
  // What lights the water that the eye is in is there whatever the hour.
  expect(seen(-5)).toBe(1);
});

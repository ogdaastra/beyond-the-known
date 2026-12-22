import { Color } from 'three';
import { expect, it } from 'vitest';
import { seaHue, seaSight } from './sea-optics';

it('darkens and turns from green to blue on the way down, without a step', () => {
  const at = (metres: number) => seaHue(metres, new Color());
  let above = at(0);
  for (let metres = 0.5; metres <= 160; metres += 0.5) {
    const here = at(metres);
    expect(here.r).toBeLessThanOrEqual(above.r);
    expect(here.g).toBeLessThanOrEqual(above.g);
    expect(here.b).toBeLessThanOrEqual(above.b);
    expect(above.g - here.g).toBeLessThan(0.06);
    above = here;
  }
  expect(at(3).g / at(3).b).toBeGreaterThan(at(40).g / at(40).b);
  expect(at(-4)).toEqual(at(0));
  expect(at(900)).toEqual(at(160));
  // Some light is left even at the bottom.
  expect(at(160).b).toBeGreaterThan(0);
});

it('lets a diver see far in the shallows and less far below', () => {
  expect(seaSight(2)).toBeGreaterThan(18);
  expect(seaSight(40)).toBeLessThan(12);
  expect(seaSight(40)).toBeGreaterThan(8);
});

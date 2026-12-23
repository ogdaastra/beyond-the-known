import { expect, it } from 'vitest';
import type { Presence } from '../contracts';
import { SkyLook } from './daylight';
import { PlaceLight } from './place-light';

const look = () => {
  const day = new SkyLook();
  for (const colour of [day.horizon, day.zenith, day.key, day.sky, day.ground, day.sun])
    colour.setRGB(0.5, 0.5, 0.5);
  return day;
};
const here = (region: string, weight: number) => [{ region, weight } as Presence];

it('leaves the first shore in plain daylight', () => {
  const day = look();
  const place = new PlaceLight();
  place.apply(day, here('arrival_basin', 1));
  expect(day.horizon.toArray()).toEqual([0.5, 0.5, 0.5]);
  expect(place.sea.toArray()).toEqual([1, 1, 1]);
  expect(day.fog).toBe(1);
});

it('moves the light further from plain day with every step into a place', () => {
  const place = new PlaceLight();
  const heart = new Set<string>();
  for (const region of ['submerged_ruins', 'drowned_expanse', 'silent_city']) {
    let last = 0;
    for (const weight of [0, 0.2, 0.5, 0.8, 1]) {
      const day = look();
      place.apply(day, here(region, weight));
      const { r, g, b } = day.horizon;
      const colour = Math.hypot(r - 0.5, g - 0.5, b - 0.5);
      const drift = colour + day.fog - 1;
      if (weight) expect(drift).toBeGreaterThan(last);
      else expect(drift).toBe(0);
      // At the line it can only just be told apart.
      if (weight === 0.2) expect(colour).toBeLessThan(0.06);
      last = drift;
      if (weight === 1) heart.add(day.horizon.getHexString() + place.sea.getHexString());
    }
  }
  expect(heart.size).toBe(3);
});

it('forgets a place that has been left behind', () => {
  const place = new PlaceLight();
  place.apply(look(), here('drowned_expanse', 1));
  place.apply(look(), []);
  expect(place.sea.toArray()).toEqual([1, 1, 1]);
});

import { expect, it } from 'vitest';
import { Survival, type Surroundings } from '../../src/expedition/survival';
import { DAY, Sky } from '../../src/world/sky';

const outside: Omit<Surroundings, 'sky'> = {
  depth: 0,
  height: 3,
  inside: null,
  roof: false,
  vent: Infinity,
  ventReach: 1,
  airless: false,
  wet: 0,
};

it('leaves a new arrival warm for their first half hour of daylight', () => {
  const sky = new Sky();
  const survival = new Survival(() => ({ insulation: 1, ratedMetres: 0, shielding: 0 }));
  let coldest = 1;
  while (sky.phase !== 'dusk' && sky.phase !== 'night' && sky.seconds < DAY) {
    sky.pass(1);
    survival.step(1, { ...outside, sky });
    coldest = Math.min(coldest, survival.warmth);
  }
  expect(sky.seconds).toBeGreaterThan(9 * 60);
  // Above the level at which the gauge appears.
  expect(coldest).toBeGreaterThan(0.75);
});

it('makes the first whole night in the open too long for a bare suit, but not for a lined one', () => {
  const night = (insulation: number) => {
    const sky = new Sky();
    const survival = new Survival(() => ({ insulation, ratedMetres: 0, shielding: 0 }));
    let coldest = 1;
    for (let s = 0; s < DAY; s++) {
      sky.pass(1);
      survival.step(1, { ...outside, sky });
      coldest = Math.min(coldest, survival.warmth);
    }
    return coldest;
  };
  expect(night(1)).toBeLessThan(0.25);
  expect(night(2.5)).toBeGreaterThan(0.45);
});

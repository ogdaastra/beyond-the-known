import { expect, it } from 'vitest';
import { WHOLE as HOME } from '../reef/age';
import { crustUniforms, showCrust } from './crust';
import { Growth, growthSchema, WHOLE } from './growth';

const DAY = 28 * 60;
const kept = (hours: number, depth: number | null, flown = false, growth = new Growth()) => {
  for (let t = 0; t <= hours; t += 60) growth.pass(1000 + t, depth, flown);
  return growth;
};

it('starts out clean, and shows nothing for the first day', () => {
  const growth = kept(DAY, 8);
  const look = crustUniforms();
  showCrust(look, growth);
  expect(look.crust.value.toArray()).toEqual([0, 0, 0]);
});

it('takes far longer than a home, and the barnacles come long after the weed', () => {
  const growth = kept(0.8 * HOME, 8);
  expect(growth.share('weed')).toBeGreaterThan(0);
  expect(growth.share('shells')).toBe(0);
  expect(kept(HOME, 8).share('shells')).toBeLessThan(0.05);
  expect(kept(WHOLE, 8).share('shells')).toBeCloseTo(1);
});

it('grows only in the water, and less on a hull that is under way', () => {
  expect(kept(HOME, null).age).toBe(0);
  expect(kept(HOME, -2).age).toBe(0);
  expect(kept(HOME, 8, true).age).toBeCloseTo(kept(HOME, 8).age / 2);
});

it('takes on the look of the depth that it is kept at', () => {
  const looks = [4, 40, 300].map((depth) => {
    const look = crustUniforms();
    showCrust(look, kept(WHOLE / 2, depth));
    return look;
  });
  expect(new Set(looks.map(({ crustWeed }) => crustWeed.value.getHex())).size).toBe(3);
  const sizes = looks.map(({ crust }) => crust.value.z);
  expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
});

it('goes on from where a save left it, whatever hour the clock was at before', () => {
  const growth = kept(HOME, 8);
  const again = new Growth();
  again.pass(5, 8, false);
  again.restore(growthSchema.parse(JSON.parse(JSON.stringify(growth.capture()))));
  again.pass(1000 + HOME + 60, 8, false);
  expect(again.age).toBeCloseTo(growth.age + 60);
  // Going back in time takes nothing away and adds nothing.
  again.pass(200, 8, false);
  expect(again.age).toBeCloseTo(growth.age + 60);
});

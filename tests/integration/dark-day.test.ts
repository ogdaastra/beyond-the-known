import { expect, it } from 'vitest';
import { creatures, stage } from './sea-stage';
import { FIRST } from '../../src/world/neighbour';

const moods = (all: readonly { readonly mood: string }[], mood: string) =>
  all.filter((one) => one.mood === mood).length;

it('brings the night out at noon, and sends it home again', async () => {
  const here = await stage([-80, -20, -120], FIRST - 200, 150, () => [], true);
  const until = (seconds: number) => {
    while (here.hour < FIRST + seconds) here.step(0.1);
  };
  const { living } = here;
  until(-100);
  expect(moods(living.wicks, 'away')).toBe(living.wicks.length);
  until(20);
  expect(living.sea.night).toBeGreaterThan(0.95);
  expect(moods(living.wicks, 'away')).toBeLessThan(living.wicks.length);
  until(140);
  expect(living.sea.night).toBe(0);
  expect(moods(living.wicks, 'away')).toBe(living.wicks.length);
}, 40_000);

it('draws those of the deep evening up after the dark, and down before the light', async () => {
  const home = creatures.find(({ habit }) => habit === 'rises_at_dusk')?.grounds?.[0];
  if (!home) throw new Error('Nobody rises');
  const [x, y, z] = home.at;
  const here = await stage([x, y - 40, z], FIRST - 120, 110, () => [], true);
  const high = () => here.open.rising[0]?.shoal.middle[1] ?? NaN;
  while (here.hour < FIRST - 80) here.step(0.1);
  const day = high();
  while (here.hour < FIRST + 45) here.step(0.1);
  expect(high()).toBeGreaterThan(day + 25);
  while (here.hour < FIRST + 170) here.step(0.1);
  expect(high()).toBeLessThan(day + 12);
}, 40_000);

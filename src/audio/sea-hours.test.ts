import { expect, it } from 'vitest';
import { crowdOf, livesAt, seaHours } from './sea-hours';

/** The hour of a day whose sun goes from 0.95 at noon to 0.5 below the horizon at midnight. */
const at = (hour: number) => seaHours(0.22 - 0.73 * Math.cos((hour / 12) * Math.PI), hour < 12);

it('tells the evening, the night, the morning and the day apart', () => {
  expect(at(12)).toEqual({ dusk: 0, night: 0, dawn: 0 });

  const evening = at(19.6);
  expect(evening.dusk).toBeGreaterThan(0.8);
  expect(evening.dawn).toBe(0);

  const midnight = at(23.9);
  expect(midnight.night).toBe(1);
  expect(midnight.dusk + midnight.dawn).toBeLessThan(0.02);

  const morning = at(4.6);
  expect(morning.dawn).toBeGreaterThan(0.8);
  expect(morning.dusk).toBe(0);
});

it('goes from one to the next without a jump, all the way round', () => {
  let before = at(0);
  for (let hour = 0.03; hour < 24; hour += 0.03) {
    const now = at(hour);
    for (const part of ['dusk', 'night', 'dawn'] as const) {
      expect(Math.abs(now[part] - before[part])).toBeLessThan(0.06);
      expect(now[part]).toBeGreaterThanOrEqual(0);
      expect(now[part]).toBeLessThanOrEqual(1);
    }
    before = now;
  }
});

it('grows empty on the way down, and knows no hour under the land', () => {
  expect(livesAt(5)).toBe(1);
  expect(livesAt(40)).toBeLessThan(0.5);
  expect(livesAt(150)).toBeLessThan(0.05);
  expect(crowdOf('the_hollow')).toBe(0);
  expect(crowdOf('arrival_basin')).toBe(1);
});

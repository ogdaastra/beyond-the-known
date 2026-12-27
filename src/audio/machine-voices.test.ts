import { expect, it } from 'vitest';
import { loops, paceOf } from './machine-voices';

it('tunes what hums to the nearest note, and leaves the rest alone', () => {
  const { battery, hearth, cradle } = loops;
  if (!battery || !hearth || !cradle) throw new Error('No such machine');
  const notes = [98, 146.8, 196, 293.7];
  expect(198.1 * paceOf(battery, notes)).toBeCloseTo(196);
  // It is tuned from where it is, a good octave under its recording.
  expect(259.6 * paceOf(cradle, notes)).toBeCloseTo(98);
  expect(paceOf(cradle)).toBe(cradle.speed);
  expect(paceOf(hearth, notes)).toBe(1);
});

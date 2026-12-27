import { expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { DAY, Repertoire } from './repertoire';

const here: Vec3 = [0, -20, 0];
const next: Vec3 = [140, -20, 0];
const far: Vec3 = [700, -20, 0];

it('is right a day or more later where it was heard, and later still far away', () => {
  const all = new Repertoire();
  all.hear('rising', here, 100);
  expect(all.best(here, 100 + DAY)).toBeNull();
  expect(all.practises(here, 100 + DAY)).toBe('rising');
  expect(all.practises(far, 100 + DAY)).toBeNull();
  expect(all.best(here, 100 + 1.4 * DAY)).toBe('rising');
  expect(all.practises(here, 100 + 1.4 * DAY)).toBeNull();
  expect(all.best(next, 100 + 1.4 * DAY)).toBeNull();
  expect(all.best(next, 100 + 1.8 * DAY)).toBe('rising');
  expect(all.best(far, 100 + 3 * DAY)).toBeNull();
  expect(all.best(far, 100 + 3.4 * DAY)).toBe('rising');
});

it('shows what is new before what it has shown already', () => {
  const all = new Repertoire();
  all.hear('rising', here, 0);
  all.hear('manta', here, 0);
  expect(all.best(far, 9 * DAY)).toBe('manta');
  all.performed('manta');
  expect(all.best(far, 9 * DAY)).toBe('rising');
});

it('is kept in a save, and forgets all of it for a new one', () => {
  const all = new Repertoire();
  const provider = all.saveProvider();
  for (let i = 0; i < 20; i++) all.hear('cutter', [i * 100, 0, 0], 50);
  all.hear('cutter', here, 9000);
  all.performed('cutter');
  const kept: unknown = JSON.parse(JSON.stringify(provider.capture()));
  provider.reset?.();
  expect(all.empty && all.debut).toBe(true);
  const other = new Repertoire();
  other.saveProvider().restore(provider.parse(kept));
  expect(other.best(here, 50 + 1.4 * DAY)).toBe('cutter');
  expect(other.times('cutter')).toBe(1);
  expect(provider.parse({})).toEqual({ heard: {}, given: {} });
});

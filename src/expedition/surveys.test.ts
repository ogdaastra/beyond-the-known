import { expect, it } from 'vitest';
import { Surveys } from './surveys';

const place = (xs: readonly number[]) => xs.map((x) => ({ x, z: 0, spent: false }));
const [a, b, c, d, far] = place([0, 10, 20, 40, 60]) as [Spot, Spot, Spot, Spot, Spot];
type Spot = { x: number; z: number; spent: boolean };
const all = [a, b, c, d, far];

it('counts down to none, and offers only what is left to survey', () => {
  const known = new Set<string>();
  const surveys = new Surveys<Spot>(known);
  const offers = () => all.map((site) => surveys.offers('dep', site));
  const survey = (site: Spot) => surveys.survey('dep', site, all, () => true).length;
  expect(offers()).toEqual([true, true, true, true, true]);
  expect(survey(a)).toBe(3);
  // The last is too far from the first, and is not brought in halfway.
  expect(offers()).toEqual([false, true, true, true, false]);
  expect([d, b, c].map(survey)).toEqual([2, 1, 0]);
  expect(offers()).not.toContain(true);
  // A save remembers the kind, and then there is nothing more to ask of any of them.
  surveys.forget();
  expect(offers()).not.toContain(true);
});

it('leaves out what is not there, and what was emptied since', () => {
  const surveys = new Surveys<Spot>(new Set());
  expect(surveys.survey('dep', a, all, (site) => site !== c)).toEqual([b, d]);
  b.spent = true;
  expect(surveys.survey('dep', d, all, () => true)).toEqual([]);
});

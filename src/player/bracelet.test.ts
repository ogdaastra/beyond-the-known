import { expect, it } from 'vitest';
import { Fall } from './bracelet';

it('notices each mark once on the way down', () => {
  const fall = new Fall([0.5, 0.25]);
  const noticed = [1, 0.8, 0.5, 0.49, 0.3, 0.25, 0.1].filter((level) => fall.passed(level));
  expect(noticed).toEqual([0.5, 0.25]);
});

it('does not notice a level that hovers about a mark, but does after a real recovery', () => {
  const fall = new Fall([0.35]);
  expect([0.4, 0.35, 0.37, 0.34, 0.4, 0.33].filter((level) => fall.passed(level))).toEqual([0.35]);
  expect([0.7, 0.34].filter((level) => fall.passed(level))).toEqual([0.34]);
});

it('takes the state of something new as it is', () => {
  const fall = new Fall([0.3]);
  fall.settle(0.2);
  expect(fall.passed(0.19)).toBe(false);
});

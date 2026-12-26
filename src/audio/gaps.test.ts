import { expect, it } from 'vitest';
import { Gaps, Search } from './gaps';

/** A hill of 30 m with a cave in it that has one mouth to the west, and a cellar with none. */
const cave = (x: number, z: number) => x < 20 && Math.abs(z) < 3;
const cellar = (x: number, z: number) => Math.abs(x - 40) < 6 && Math.abs(z) < 6;
const faces = (x: number, z: number) => {
  if (Math.abs(x - 25) > 25 || Math.abs(z) > 25) return [0];
  return [30, ...(cave(x, z) ? [0] : []), ...(cellar(x, z) ? [-20] : [])];
};
const land = () =>
  new Gaps(
    (x, z, below) => faces(x, z).find((y) => y <= below) ?? null,
    ([, y]) => (y < 0 ? -10 : 5) - y,
  );
const whole = (search: Search) => {
  for (let n = 0; n < 500 && search.state === 'going'; n++) search.go(20);
  return search;
};

it('finds the way into a cave by its mouth', () => {
  const search = whole(new Search(land(), [10, 32, 0], [10, 2, 0]));
  expect(search.state).toBe('there');
  const path = search.path().map(({ at }) => at);
  // Down over the edge of the hill, and in from there.
  expect(Math.min(...path.map(([x]) => x))).toBeLessThan(0);
  expect(path.at(-1)?.[1]).toBeLessThan(5);
});

it('says so when there is no way in, and how near one can get', () => {
  const search = whole(new Search(land(), [10, 2, 0], [40, -18, 0], Infinity, 1200));
  expect(search.state).toBe('lost');
  const last = search.path().at(-1)?.at;
  expect(last && Math.hypot(last[0] - 40, last[1] + 18, last[2])).toBeLessThan(30);
});

it('spends no more than it was given, and reads each spot once', () => {
  const gaps = land();
  const search = new Search(gaps, [10, 32, 0], [10, 2, 0]);
  const before = gaps.spent;
  expect(search.go(12)).toBeGreaterThan(-9);
  expect(gaps.spent - before).toBeLessThan(21);
  whole(search);
  const { spent } = gaps;
  whole(new Search(gaps, [10, 32, 0], [10, 2, 0]));
  expect(gaps.spent).toBe(spent);
});

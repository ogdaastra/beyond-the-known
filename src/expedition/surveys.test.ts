import { expect, it } from 'vitest';
import { alike, MOST } from './surveys';

const place = (x: number, spent = false) => ({ x, z: 0, spent });

it('points out more of the same nearby, the closest first, and nothing emptied or not there', () => {
  const [here, close, near, far] = [place(0), place(10), place(-20), place(60)];
  const [emptied, buried] = [place(5, true), place(15)];
  const all = [far, near, buried, here, emptied, close];
  expect(alike(here, all, (site) => site !== buried)).toEqual([close, near]);
});

it('never points out too many', () => {
  const all = Array.from({ length: 40 }, (_, i) => place(i));
  expect(alike(place(0), all, () => true)).toHaveLength(MOST);
});

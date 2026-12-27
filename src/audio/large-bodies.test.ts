import { expect, it } from 'vitest';
import type { LargeBody } from '../contracts';
import { EACH, heardOf, MOST, REACH, rush, type Limb } from './large-bodies';

const animal = (...aways: readonly number[]) => {
  const body: LargeBody = {
    ...{ far: 5, still: 0, beats: 5, pace: 1 },
    ...{ chest: () => undefined, limbs: [] },
  };
  return aways.map((away, i): Limb => ({
    ...{ body, away, last: !i, at: [0, 0, 0], speed: 2, known: true },
    where: () => undefined,
  }));
};
const none = () => false;

it('hears the far end of it before the middle, which is nearer', () => {
  const [tail, ...fins] = animal(34, 24, 25, 26, 27);
  expect(
    heardOf(
      [tail, ...fins].flatMap((one) => one ?? []),
      none,
      1,
    ),
  ).toEqual([tail]);
});

it('never takes more places than there are, and none when there is no room', () => {
  const limbs = [...animal(10, 5, 6, 7, 8, 9), ...animal(20, 21, 22), ...animal(30, 31)];
  expect(heardOf(limbs, none, 28)).toHaveLength(MOST);
  expect(heardOf(limbs, none, 2)).toHaveLength(2);
  expect(heardOf(limbs, none, -3)).toHaveLength(0);
  expect(heardOf(animal(1, 2, 3, 4, 5, 6, 7), none, 28)).toHaveLength(EACH);
  expect(heardOf(animal(REACH + 1), none, 28)).toHaveLength(0);
});

it('does not go back and forth between two that are as near', () => {
  const [a, b] = [...animal(20), ...animal(19)];
  if (!a || !b) throw new Error('No limbs');
  expect(heardOf([a, b], none, 1)).toEqual([b]);
  expect(heardOf([a, b], (limb) => limb === a, 1)).toEqual([a]);
});

it('is silent when it hangs still, and brighter the faster it goes', () => {
  expect(rush(0.3).level).toBe(0);
  expect(rush(2).level).toBeLessThan(rush(6).level);
  expect(rush(2).edge).toBeLessThan(rush(6).edge);
  expect(rush(40).level).toBeLessThanOrEqual(1);
});

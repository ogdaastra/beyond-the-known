import { expect, test } from 'vitest';
import { Inventory } from './inventory';

const make = (slots = 4) => new Inventory(slots, (item) => (item === 'tool' ? 1 : 10));

test('fills matching piles before opening a new slot', () => {
  const pack = make();
  pack.add([{ item: 'sand', count: 7 }]);
  pack.add([{ item: 'wire', count: 1 }]);
  pack.add([{ item: 'sand', count: 8 }]);
  expect(pack.contents()).toEqual([
    { item: 'sand', count: 10 },
    { item: 'wire', count: 1 },
    { item: 'sand', count: 5 },
    null,
  ]);
  expect(pack.room('sand')).toBe(15);
});

test('adds and removes everything or nothing', () => {
  const pack = make(2);
  pack.add([{ item: 'sand', count: 10 }]);
  const before = pack.capture();
  expect(
    pack.add([
      { item: 'wire', count: 5 },
      { item: 'tool', count: 1 },
    ]),
  ).toBe(false);
  expect(pack.capture()).toEqual(before);
  expect(
    pack.remove([
      { item: 'sand', count: 6 },
      { item: 'sand', count: 6 },
    ]),
  ).toBe(false);
  expect(pack.capture()).toEqual(before);
});

test('an exchange can use the space its ingredients leave, and never loses them', () => {
  const pack = make(1);
  pack.add([{ item: 'sand', count: 4 }]);
  expect(pack.exchange([{ item: 'sand', count: 2 }], [{ item: 'tool', count: 1 }])).toBe(false);
  expect(pack.count('sand')).toBe(4);
  expect(pack.exchange([{ item: 'sand', count: 4 }], [{ item: 'tool', count: 1 }])).toBe(true);
  expect(pack.contents()).toEqual([{ item: 'tool', count: 1 }]);
});

test('checking for room changes nothing', () => {
  const pack = make(1);
  expect(pack.fits([{ item: 'sand', count: 10 }])).toBe(true);
  expect(pack.fits([{ item: 'sand', count: 11 }])).toBe(false);
  expect(pack.used).toBe(0);
});

test('transfers conserve the total, even into a nearly full locker', () => {
  const pack = make();
  const locker = make(1);
  locker.add([{ item: 'sand', count: 7 }]);
  pack.add([{ item: 'sand', count: 8 }]);
  expect(pack.transfer(0, locker)).toBe(3);
  expect([pack.count('sand'), locker.count('sand')]).toEqual([5, 10]);
  expect(pack.transfer(0, locker)).toBe(0);
  expect(pack.transfer(0, pack)).toBe(0);
  expect(pack.count('sand')).toBe(5);
});

test('splits and sorts without changing the totals', () => {
  const pack = make();
  pack.add([
    { item: 'wire', count: 9 },
    { item: 'sand', count: 3 },
  ]);
  expect(pack.split(0)).toBe(true);
  expect(pack.contents().slice(0, 3)).toEqual([
    { item: 'wire', count: 5 },
    { item: 'sand', count: 3 },
    { item: 'wire', count: 4 },
  ]);
  pack.sort((item) => (item === 'sand' ? 0 : 1));
  expect(pack.contents()).toEqual([
    { item: 'sand', count: 3 },
    { item: 'wire', count: 9 },
    null,
    null,
  ]);
  expect(pack.split(3)).toBe(false);
});

test('will not shrink below what it holds', () => {
  const pack = make(3);
  pack.add([{ item: 'tool', count: 2 }]);
  expect(pack.resize(1)).toBe(false);
  expect(pack.capacity).toBe(3);
  pack.takeFrom(0);
  expect(pack.resize(1)).toBe(true);
  expect(pack.contents()).toEqual([{ item: 'tool', count: 1 }]);
  expect(pack.resize(5)).toBe(true);
  expect(pack.capacity).toBe(5);
});

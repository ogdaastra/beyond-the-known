import { expect, it } from 'vitest';
import { agrees, heldNotes, leftOf } from './place-music';

it('starts a place on one low note and adds the rest on the way in', () => {
  expect(heldNotes(0, 5)).toEqual([0, 0, 0, 0, 0]);
  const line = heldNotes(0.2, 5);
  expect(line[0]).toBeGreaterThan(0);
  expect(line.filter((level) => level > 0).length).toBeLessThan(5);
  for (const level of heldNotes(1, 5)) expect(level).toBeCloseTo(1, 1);
});

it('never lets a note fall while somebody is still walking in', () => {
  let before = heldNotes(0, 5);
  for (let weight = 0.01; weight <= 1; weight += 0.01) {
    const now = heldNotes(weight, 5);
    now.forEach((level, i) => {
      expect(level).toBeGreaterThanOrEqual(before[i] ?? 0);
    });
    before = now;
  }
});

it('leaves only the lowest notes as the world goes quiet, and takes none of them at once', () => {
  expect(leftOf(0, 5)).toEqual([1, 1, 1, 1, 1]);
  let before = leftOf(0, 5);
  for (let quiet = 0.02; quiet <= 1; quiet += 0.02) {
    const now = leftOf(quiet, 5);
    now.forEach((level, i) => {
      expect(level).toBeLessThanOrEqual((before[i] ?? 1) + 1e-9);
      expect((before[i] ?? 1) - level).toBeLessThan(0.3);
      if (i) expect(level).toBeLessThanOrEqual((now[i - 1] ?? 1) + 1e-9);
    });
    before = now;
  }
});

it('strikes nothing that rubs against what is held', () => {
  expect(agrees(12, [0, 7])).toBe(true);
  expect(agrees(13, [0, 7])).toBe(false);
});

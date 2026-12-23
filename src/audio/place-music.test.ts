import { expect, it } from 'vitest';
import { heldNotes } from './place-music';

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

import { expect, it } from 'vitest';
import { LARGE, Warnings } from './drive-screen';

const fine = { level: 1, low: false };
const gasping = { level: 0.2, low: true };

function watched() {
  const warnings = new Warnings();
  const see = (seconds: number, air = fine, health = 1) => {
    for (let t = 0; t < seconds; t += 1 / 60) warnings.update(1 / 60, false, air, health);
    return warnings.list.map(({ kind, box }) => [kind, (box?.[2] ?? 0) > 200 ? 'large' : 'corner']);
  };
  return { warnings, see };
}

it('shows low oxygen large, and then in the corner until there is air again', () => {
  const { warnings, see } = watched();
  expect(see(1)).toEqual([]);
  expect(see(1, gasping)).toEqual([['air', 'large']]);
  expect(see(LARGE, gasping)).toEqual([['air', 'corner']]);
  expect(see(30, gasping)).toEqual([['air', 'corner']]);
  const [x, y, wide] = warnings.list[0]?.box ?? [0, 0, 0];
  expect(x + wide).toBeGreaterThan(460);
  expect(y).toBeLessThan(20);
  expect(see(1)).toEqual([]);
});

it('has room for both, together or one after the other', () => {
  const { warnings, see } = watched();
  expect(see(1, gasping, 0.4)).toEqual([
    ['air', 'large'],
    ['health', 'large'],
  ]);
  /** No two of them lie over each other. */
  const apart = () => {
    const [a, b] = warnings.list.map(({ box }) => box ?? [0, 0, 0, 0]);
    if (!a || !b) return false;
    return a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1];
  };
  expect(apart()).toBe(true);
  see(LARGE + 1, gasping, 0.4);
  expect(apart()).toBe(true);
  // Worse, and so once more, while the other stays where it is.
  expect(see(1, gasping, 0.2)).toEqual([
    ['air', 'corner'],
    ['health', 'large'],
  ]);
  expect(apart()).toBe(true);
  expect(see(1, fine, 0.2)).toEqual([['health', 'large']]);
});

it('waits with a warning that nobody could see, and does not flicker about its mark', () => {
  const { warnings, see } = watched();
  for (let i = 0; i < 600; i++) warnings.update(0, false, fine, 0.45);
  expect(see(1, fine, 0.45)).toEqual([['health', 'large']]);
  see(LARGE, fine, 0.45);
  expect(see(1, fine, 0.52)).toEqual([['health', 'corner']]);
  expect(see(1, fine, 0.6)).toEqual([]);
});

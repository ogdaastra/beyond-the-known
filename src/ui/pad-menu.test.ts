import { expect, it } from 'vitest';
import { reach } from './pad-menu';

const box = (left: number, top: number, width = 100, height = 40) => ({
  ...{ left, top },
  right: left + width,
  bottom: top + height,
});
const right = [1, 0] as const;
const down = [0, 1] as const;

it('takes whatever is straight ahead before something nearer to one side', () => {
  const from = box(0, 0);
  const ahead = reach(from, box(0, 90), down) ?? NaN;
  expect(ahead).toBeLessThan(reach(from, box(130, 50), down) ?? NaN);
  // A wide button below a row of them is below each of them.
  expect(reach(from, box(-300, 60, 900), down)).toBeLessThan(80);
});

it('does not call something beside it below it, or the other way round', () => {
  expect(reach(box(0, 0), box(120, 6), down)).toBeNull();
  expect(reach(box(0, 0), box(4, 50), right)).toBeNull();
  expect(reach(box(200, 0), box(0, 0), right)).toBeNull();
});

import { expect, it } from 'vitest';
import { lying, reach } from './reach';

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

it('goes by the sheet and not by the window while an arm still brings it up', () => {
  const tilted = 'matrix3d(1)';
  const style = { transform: tilted };
  const sheet = { style } as HTMLElement;
  // Three spaces of a pack as they were seen once, a tenth of a second after it opened.
  const seen = [box(-75, 313, 78, 59), box(6, 298, 71, 57), box(-1, 346, 75, 63)];
  const flat = [box(0, 0, 63, 50), box(68, 0, 63, 50), box(0, 60, 63, 50)];
  const next = () => {
    const [from = box(0, 0), ...others] = style.transform === tilted ? seen : flat;
    const far = others.map((to) => reach(from, to, right) ?? Infinity);
    return far.indexOf(Math.min(...far));
  };
  expect(next()).toBe(1);
  expect(lying(sheet, next)).toBe(0);
  expect(style.transform).toBe(tilted);
});

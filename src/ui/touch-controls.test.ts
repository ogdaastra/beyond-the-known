import { expect, it, vi } from 'vitest';
import { pushed } from './touch-controls';

vi.mock('./touch-controls.css', () => ({}));

it('pushes the stick further the further the thumb goes, and no further than its rim', () => {
  expect(pushed(3, -4).slice(0, 2)).toEqual([0, 0]);
  const [, half] = pushed(0, -33);
  expect(half).toBeGreaterThan(0.3);
  expect(half).toBeLessThan(0.7);
  expect(pushed(0, -58)[1]).toBeCloseTo(1);
  const [right, on, far] = pushed(0, 116);
  expect([right, on]).toEqual([0, expect.closeTo(-1) as number]);
  expect(far).toBeCloseTo(2);
});

it('goes straight on for a thumb that is a little to the side, and across for one that is not', () => {
  expect(pushed(6, -58)[0]).toBe(0);
  const [right, on] = pushed(58, -58);
  expect(right).toBeCloseTo(Math.SQRT1_2);
  expect(on).toBeCloseTo(Math.SQRT1_2);
});

import { expect, it } from 'vitest';
import { lasting } from './fine';

it('asks for all of a sound that is slowed down, and for no less of a quick one', () => {
  expect(lasting(2, 0.5)).toBeGreaterThan(4);
  expect(lasting(2, 1.3)).toBeGreaterThan(2);
});

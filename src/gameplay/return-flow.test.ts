import { expect, it } from 'vitest';
import { inReturnFlow } from './return-flow';

it('assists the whole climb inside the column and leaves nearby swimmers alone', () => {
  for (const depth of [48, 27, 23, 12, 3]) {
    expect(inReturnFlow([-29, -depth, -224])).toBe(true);
    expect(inReturnFlow([-23, -depth, -224])).toBe(false);
  }
  expect(inReturnFlow([-29, -1, -224])).toBe(false);
});

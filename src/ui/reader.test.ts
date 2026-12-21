import { expect, it } from 'vitest';
import { passages } from './reader';
it('keeps every word across sentence breaks and long words', () => {
  const text = 'One two three. Four five six seven. Unusuallylongword';
  const lines = passages(text, 20);
  expect(lines[0]).toBe('One two three.');
  expect(lines.join(' ')).toBe(text);
});

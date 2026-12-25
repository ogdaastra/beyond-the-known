import { expect, it } from 'vitest';
import { DEFAULT_BINDINGS } from '../../src/player/default-bindings';
import { lists } from '../../src/ui/first-controls';

it('names the buttons of a controller, and has something to press on every line', () => {
  const hands = { bindings: () => DEFAULT_BINDINGS, once: false, pointerLocked: false } as const;
  const keys = (place: keyof typeof lists, device: 'pad' | 'keys') =>
    lists[place]({ ...hands, device }).map(([key]) => key);
  expect(keys('land', 'pad')).toEqual([
    'Left stick',
    'Right stick',
    'LS',
    'A',
    'X',
    'LT',
    'RT',
    'View',
    'LB',
    'Menu',
  ]);
  expect(keys('water', 'pad')).toEqual(['B', 'A', 'Y']);
  expect([...keys('land', 'keys'), ...keys('water', 'keys')]).not.toContain('');
});

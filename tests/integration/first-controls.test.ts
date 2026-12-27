import { expect, it } from 'vitest';
import { DEFAULT_BINDINGS } from '../../src/player/default-bindings';
import { lists } from '../../src/ui/first-controls';

it('names the buttons of a controller, and has something to press on every line', () => {
  const hands = { bindings: () => DEFAULT_BINDINGS, once: false, pointerLocked: false } as const;
  const keys = (place: keyof typeof lists, device: 'pad' | 'keys' | 'touch') =>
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
  expect(keys('water', 'pad')).toEqual(['B', 'A', 'LS', 'RB', 'RS', 'LS + RS', 'Y']);
  for (const device of ['keys', 'touch'] as const)
    expect([...keys('land', device), ...keys('water', device)]).not.toContain('');
  expect(keys('land', 'touch').slice(0, 5)).toEqual([
    'Left thumb',
    'Right thumb',
    'Full push',
    'Up',
    'Use',
  ]);
});

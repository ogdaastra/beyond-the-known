import { expect, it } from 'vitest';
import type { ItemDefinition } from '../contracts';
import { findLook } from './find-look';

const look = (icon: string, category: ItemDefinition['category']) =>
  findLook({ icon, category, tint: '#abcdef' } as ItemDefinition);

it('gives everything that can be picked up a shape for the hand', () => {
  expect(look('crystal', 'crystal')).toEqual({ shape: 'crystal', tint: '#abcdef' });
  expect(look('crystal', 'mineral').shape).toBe('crystal');
  expect(look('slab', 'mineral').shape).toBe('stone');
  expect(look('fibre', 'mineral').shape).toBe('soft');
  expect(look('moss', 'organic').shape).toBe('soft');
  expect(look('drop', 'organic').shape).toBe('vial');
  expect(look('motor', 'salvage').shape).toBe('part');
});

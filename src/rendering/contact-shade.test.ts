import { expect, it } from 'vitest';
import { contactShade, type Footprint } from './contact-shade';

it('grounds a stone across tile seams and casts away from the key without accumulating', () => {
  const rock: Footprint = [[0, 2, 0], [2, 3, 2], 0];
  const map = contactShade([rock]);
  const twice = contactShade([rock, rock, [[10, -2, 4], [4, 4, 4], 0]]);
  const pixels = map.image.data;
  const other = twice.image.data;
  if (!pixels || !other) throw new Error('Missing contacts');
  expect(pixels.every((v, i) => v === other[i])).toBe(true);
  const sample = (x: number, z: number) => pixels[(512 + z * 4) * 1024 + 512 + x * 4] ?? 0;
  expect(sample(0, 0)).toBe(255);
  expect(sample(-0.25, -0.25)).toBe(255);
  expect(sample(-1, 2)).toBeGreaterThan(80);
  expect(sample(1, -2)).toBe(0);
  expect(sample(0, 8)).toBe(0);
  map.dispose();
  twice.dispose();
});

import { Color } from 'three';
import { expect, it } from 'vitest';
import { shelfLight } from './grade';

it('keeps the tile seam and surface, lifts open floors and gives steep walls a separate value', () => {
  const base = new Color(0x51696a);
  const sample = (y: number, z: number, up: number) => shelfLight(4, y, z, up, base.clone());
  expect(sample(-12, -128, 1)).toEqual(base);
  expect(sample(-12, -112, 1)).toEqual(base);
  expect(sample(1, -205, 1)).toEqual(base);
  for (const z of [-170, -198, -216, -238]) {
    const flat = sample(-20, z, 1),
      wall = sample(-20, z, 0.08);
    expect(flat.g).toBeGreaterThan(2.6 * wall.g);
    expect(flat.b).toBeGreaterThan(base.b);
    expect(wall.b).toBeGreaterThan(wall.r);
    for (const channel of flat.toArray()) expect(channel).toBeLessThanOrEqual(3.7);
  }
});

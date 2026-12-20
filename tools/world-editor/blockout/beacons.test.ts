import { it, expect } from 'vitest';
import { bake } from './basin';
import { meshTerrain, groundHeight } from '../../../src/world/terrain/mesh';

const mesh = meshTerrain(new Float32Array(bake(-1, -2).buffer), 'full');
function at(x: number, z: number) {
  return groundHeight(mesh, x + 128, z + 256);
}
it('keeps the split crown and the blade distinct from the western swim', () => {
  expect(at(-82, -160)).toBeGreaterThan(16);
  expect(at(-74, -162)).toBeGreaterThan(8);
  expect(at(-78, -162)).toBeLessThan(at(-74, -162) - 3);
  expect(at(-46, -178)).toBeGreaterThan(22);
  expect(at(-42, -178)).toBeLessThan(8);
  for (const [x, z] of [
    [-80, -158],
    [-46, -178],
  ] as const) {
    for (let i = 0; i < 100; i++) {
      const t = i / 100;
      const bed = at(-60 + (x + 60) * t, -132 + (z + 132) * t);
      expect(bed).toBeLessThan(0.15 + (at(x, z) + 0.25 - 0.15) * t);
    }
  }
});
it('leaves a continuous swim past the tall face into the west passage', () => {
  for (let z = -150; z >= -186; z--) {
    for (const x of [-54, -53, -52]) expect(at(x, z)).toBeLessThan(-4);
  }
});

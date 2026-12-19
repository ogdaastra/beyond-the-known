import { readFileSync } from 'node:fs';
import { it, expect } from 'vitest';
import { basinModel } from './basin';
it('reproduces both levels of all thirteen placed silhouettes', async () => {
  const { glb, triangles } = await basinModel();
  expect(glb.equals(readFileSync('assets/models/placeholder/basin.glb'))).toBe(true);
  expect(triangles).toBe(4904);
});

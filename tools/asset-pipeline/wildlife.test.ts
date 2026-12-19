import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { wildlife } from './wildlife';

it('rebuilds both wildlife levels with matching footprint, height and pivot', async () => {
  for (const level of [0, 1] as const) {
    const { glb, name, min, max, triangles } = await wildlife(level);
    expect(glb.equals(readFileSync('assets/models/placeholder/' + name + '.glb'))).toBe(true);
    expect(triangles).toBe(level ? 256 : 384);
    expect(min.map((v) => Math.round(v * 1000))).toEqual([-175, 0, -225]);
    expect(max.map((v) => Math.round(v * 1000))).toEqual([175, 220, 225]);
  }
});

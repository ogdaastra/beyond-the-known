import { it, expect } from 'vitest';
import { groundHeight, meshTerrain } from '../../../src/world/terrain/mesh';
import { bake } from './basin';

const tiles = [-1, 0].flatMap((x) =>
  [-1, 0].map((z) => ({ x, z, data: meshTerrain(new Float32Array(bake(x, z).buffer), 'full') })),
);
function at(x: number, z: number) {
  const tile = tiles.find((t) => Math.floor(x / 128) === t.x && Math.floor(z / 128) === t.z);
  if (!tile) throw new Error('No tile');
  return groundHeight(tile.data, x - 128 * tile.x, z - 128 * tile.z);
}
it('leaves a dry walking circuit through the east passage and along the upper rim', () => {
  const path = [
    [16, 80],
    [34, 80],
    [54, 80],
    [64, 64],
    [58, 44],
    [58, 16],
    [58, -20],
    [60, -56],
    [62, -78],
    [44, -80],
    [16, -80],
    [16, 80],
  ] as const;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    if (!a || !b) throw new Error('Missing point');
    const dx = b[0] - a[0],
      dz = b[1] - a[1];
    const n = Math.ceil(Math.hypot(dx, dz) * 2);
    for (let k = 0; k <= n; k++) {
      const x = a[0] + (k * dx) / n,
        z = a[1] + (k * dz) / n;
      expect(at(x, z)).toBeGreaterThan(3);
      const slope =
        Math.hypot(at(x + 0.25, z) - at(x - 0.25, z), at(x, z + 0.25) - at(x, z - 0.25)) * 2;
      expect(slope, [x, z].join(',')).toBeLessThan(0.7);
    }
  }
});
it('grades the southern walk down to a wading exit between two outcrops', () => {
  for (const offset of [-1, 0, 1]) {
    let last = at(-58 + offset, 64);
    expect(last).toBeLessThan(-1);
    for (let i = 1; i <= 24; i++) {
      const x = -58 + offset + Math.max(0, i - 6);
      const z = 64 + Math.min(i, 6) + Math.max(0, i - 6) / 3;
      const h = at(x, z);
      expect(h - last).toBeGreaterThanOrEqual(0);
      expect(h - last).toBeLessThan(0.6);
      last = h;
    }
    expect(last).toBeGreaterThan(8);
  }
  expect(at(-34, 88)).toBeGreaterThan(24);
  expect(at(-46, 66)).toBeGreaterThan(9);
});

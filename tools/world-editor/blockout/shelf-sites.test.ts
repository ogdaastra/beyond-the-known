import { expect, it } from 'vitest';
import { shelfPatches, shelfStones } from '../../../src/world/shelf-sites';
import { shelfPassages } from '../../../src/world/shelf-passages';
import { bake } from './basin';
import { survey } from '../survey';
import { groundHeight, meshTerrain } from '../../../src/world/terrain/mesh';

const tiles = [-1, 0].map((x) => ({
  x,
  z: -2,
  file: 'shelf.bin',
  heights: new Float32Array(bake(x, -2).buffer),
}));
const { sample } = survey(tiles);
const floor = tiles.map((t) => ({ ...t, mesh: meshTerrain(t.heights, 'full') }));

it('roots all cover on its own tile, below the surface and outside the rocks', () => {
  const sites = new Set<string>();
  for (const patch of shelfPatches) {
    const tile = Math.floor(patch[0].foot[0] / 128);
    for (const {
      foot: [x, y, z],
      height,
    } of patch) {
      expect(Math.floor(x / 128)).toBe(tile);
      expect(sample(x, z)).toBeCloseTo(y, 2);
      expect(y + height).toBeLessThan(-2);
      expect(sites.has([x, z].join(','))).toBe(false);
      sites.add([x, z].join(','));
      for (const [[u, , v], [w, , d], a] of shelfStones) {
        const dx = (x - u) * Math.cos(a) - (z - v) * Math.sin(a);
        const dz = (x - u) * Math.sin(a) + (z - v) * Math.cos(a);
        if (Math.abs(dx) < w / 2 && Math.abs(dz) < d / 2)
          throw new Error('Overlap at ' + [x, z].join(','));
      }
    }
  }
});
it('keeps the seven approaches, the mouths and the central swim open', () => {
  const pads = [
    [0, -176],
    [18, -184],
    [-16, -192],
    [0, -206],
    [0, -224],
    [14, -218],
    [-18, -224],
  ] as const;
  for (const [[x, y, z], [w, h, d]] of shelfStones) {
    expect(Math.abs(x) - Math.hypot(w, d) / 2).toBeGreaterThan(2);
    const tile = floor.find((t) => Math.floor(x / 128) === t.x && Math.floor(z / 128) === t.z);
    if (!tile) throw new Error('Stone outside shelf');
    expect(groundHeight(tile.mesh, x - 128 * tile.x, z - 128 * tile.z)).toBeCloseTo(y, 2);
    expect(y + h).toBeLessThan(-2);
    for (const [u, v] of pads)
      expect(Math.hypot(x - u, z - v) - Math.hypot(w, d) / 2).toBeGreaterThan(1);
    for (const {
      position: [cx, , cz],
    } of shelfPassages)
      if (z > cz - 15 && z < cz + 4)
        expect(Math.abs(x - cx) - Math.hypot(w, d) / 2).toBeGreaterThan(1);
  }
  for (const {
    position: [cx, , cz],
  } of shelfPassages)
    for (const end of [cz, cz - 10]) {
      const near = (x: number, z: number) => Math.hypot(x - cx, z - end) <= 5;
      expect(shelfStones.some(([[x, , z]]) => near(x, z))).toBe(true);
      expect(
        shelfPatches.flat().filter(({ foot: [x, , z] }) => near(x, z)).length,
      ).toBeGreaterThanOrEqual(3);
    }
});

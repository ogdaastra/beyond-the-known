import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { regionDefinitionSchema } from '../../../src/contracts';
import definition from '../../../content/regions/arrival_basin.json';
import layout from '../../../public/streamed/world.json';
import { bake } from './basin';

const tiles = layout.tiles.map((t) => ({
  ...t,
  data: readFileSync(new URL('../../../public/streamed/' + t.file, import.meta.url)),
}));
function height(x: number, z: number) {
  const tile = tiles.find((t) => t.x === Math.floor(x / 128) && t.z === Math.floor(z / 128));
  if (!tile) throw new RangeError('No tile');
  return tile.data.readFloatLE(
    4 * (((z - 128 * tile.z) / 2 + 1) * 67 + (x - 128 * tile.x) / 2 + 1),
  );
}

it('reproduces all four authored tiles and agrees on every shared halo sample', () => {
  expect(tiles).toHaveLength(4);
  const lattice = new Map<string, number>();
  for (const tile of tiles) {
    expect(tile.data.equals(bake(tile.x, tile.z))).toBe(true);
    for (let j = -1; j <= 65; j++)
      for (let i = -1; i <= 65; i++) {
        const key = [tile.x * 64 + i, tile.z * 64 + j].join(',');
        const h = tile.data.readFloatLE(4 * ((j + 1) * 67 + i + 1));
        if (lattice.has(key)) expect(h).toBe(lattice.get(key));
        lattice.set(key, h);
      }
  }
  expect(lattice.size).toBe(131 ** 2);
});
it('starts on a level pad with a dry northward approach across a tile boundary', () => {
  const region = regionDefinitionSchema.parse(definition);
  expect(layout.start).toBe(region.id);
  expect(region.bounds).toEqual({ min: [-128, -512, -128], max: [128, 512, 128] });
  if (!region.spawn) throw new Error('Missing spawn');
  const [x, y, z] = region.spawn;
  for (let i = -4; i <= 4; i += 2)
    for (let j = -4; j <= 4; j += 2) expect(height(x + i, z + j)).toBe(y);
  for (let j = z; j >= -32; j -= 2) {
    expect(height(x, j)).toBeGreaterThan(0);
    expect(Math.abs(height(x, j) - height(x, j - 2))).toBeLessThan(1);
  }
});
it('keeps the wet bed inside the footprint with dry banks and no cut-off water', () => {
  const water = layout.water[0];
  if (!water) throw new Error('Missing water');
  expect(height(-48, -32)).toBeLessThan(water.surfaceY);
  for (let z = -128; z < 128; z += 2)
    for (let x = -128; x < 128; x += 2) {
      if (height(x, z) < water.surfaceY) {
        const [left, top] = water.min,
          [right, bottom] = water.max;
        if (left === undefined || top === undefined || right === undefined || bottom === undefined)
          throw new Error('Missing bound');
        expect(x > left && x < right && z > top && z < bottom).toBe(true);
      }
    }
});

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

it('reproduces all authored tiles and agrees on every shared halo sample', () => {
  expect(tiles).toHaveLength(8);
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
  expect(lattice.size).toBe(131 * 195 + 2 * 64 * 67);
});
it('starts on a level pad with a dry northward approach across a tile boundary', () => {
  const region = regionDefinitionSchema.parse(definition);
  expect(layout.start).toBe(region.id);
  expect(region.bounds).toEqual({ min: [-128, -40, -128], max: [128, 96, 128] });
  if (!region.spawn) throw new Error('Missing spawn');
  const [x, y, z] = region.spawn;
  for (let i = -4; i <= 4; i += 2)
    for (let j = -4; j <= 4; j += 2) expect(height(x + i, z + j)).toBe(y);
  for (let j = z; j >= -32; j -= 2) {
    expect(height(x, j)).toBeGreaterThan(0);
    expect(Math.abs(height(x, j) - height(x, j - 2))).toBeLessThan(1);
  }
});
it('covers every wet vertex exactly once through the shared water cut and keeps a dry rim', () => {
  let swimming = 0;
  for (const water of layout.water) expect(water.surfaceY).toBe(0);
  for (let z = -256; z < 128; z += 2)
    for (let x = -128; x < 128; x += 2) {
      const y = height(x, z);
      if (x === -128 || (z === -256 && (x < -44 || x > -20)) || x === 126 || z === 126)
        expect(y).toBeGreaterThan(0);
      if (y >= 0) continue;
      if (z >= -128 && y < -0.85) swimming++;
      const wet = layout.water.filter(
        ({ min: [l, t], max: [r, b] }) =>
          l !== undefined &&
          t !== undefined &&
          r !== undefined &&
          b !== undefined &&
          x >= l &&
          x < r &&
          z >= t &&
          z < b,
      );
      if (wet.length !== 1) throw new Error('Water gap or overlap at ' + [x, z].join(','));
    }
  expect(swimming * 4).toBeGreaterThan(12000);
});

it('connects the inlet across the current boundary with a shallow exit and two dive shelves', () => {
  for (let z = -74; z <= 56; z += 2) expect(height(-60, z)).toBeLessThan(-2);
  for (let z = -8; z < 12; z += 2) {
    expect(Math.abs(height(-20, z + 2) - height(-20, z)) / 2).toBeLessThan(Math.tan(Math.PI / 12));
  }
  expect(height(-46, -14)).toBe(-10);
  expect(height(-50, -22)).toBe(-11.5);
  expect(height(-68, -44)).toBe(-20);
  expect(height(-76, -32)).toBeLessThan(-25);
});
it('connects the wading apron to still swimming water and keeps the deeper current separate', () => {
  const [outer, inner] = layout.water;
  expect(outer?.current).toEqual([0, 0, -0.16]);
  expect(inner?.current).toBeUndefined();
  expect(height(-48, -32)).toBeLessThanOrEqual(-6);
  expect(height(-38, 48)).toBeCloseTo(-0.56);
  expect(height(-58, 56)).toBeLessThan(-3);
  for (let x = -58; x <= -38; x += 2) expect(height(x, 52)).toBeLessThan(0);
  for (let x = -38; x <= -22; x += 2)
    expect(Math.abs(height(x, 48) - height(x + 2, 48))).toBeLessThan(1.8);
});

it('returns both side approaches to the survey before the last triangle', () => {
  for (let z = -252; z <= 124; z += 2) {
    expect(height(-126, z) - height(-124, z)).toBeGreaterThan(2.5);
    expect(height(-128, z) - height(-126, z)).toBeGreaterThan(2.5);
    if (z < 16 || z > 32) expect(height(126, z) - height(124, z)).toBeGreaterThan(2.5);
  }
  for (let x = -124; x <= 124; x += 2) {
    if (x < -44 || x > -20) expect(height(x, -254) - height(x, -252)).toBeGreaterThan(2.5);
    expect(height(x, 126) - height(x, 124)).toBeGreaterThan(2.5);
  }
});

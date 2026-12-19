import { expect, it } from 'vitest';
import { regionDefinitionSchema } from '../../src/contracts';
import { sources, survey } from './survey';

const tile = (x: number) => ({
  x,
  z: 0,
  file: 'tile.bin',
  heights: Float32Array.from({ length: 67 ** 2 }, (_, i) => i / 16),
});
it('reads north-first padded signed tiles, omits holes and excludes outer edges', () => {
  const map = survey([tile(-1), tile(1)]);
  expect(map.sample(-128, 0)).toBe(68 / 16);
  expect(map.sample(-2, 126)).toBe((64 * 67 + 64) / 16);
  expect(map.sample(0, 0)).toBeNull();
  expect(map.sample(128, 0)).toBe(68 / 16);
  expect(map.sample(256, 0)).toBeNull();
  expect(map.sample(-1, 1)).toBeNull();
});
it('exports schema-valid region bounds and ground-level spawn without editor fields', () => {
  const map = survey([tile(-1), tile(0)]);
  const data = map.region('test_range', 'Test', 'rock', [0, 4.25, 0]);
  expect(regionDefinitionSchema.parse(JSON.parse(JSON.stringify(data)))).toEqual(data);
  expect(data.bounds.min).toEqual([-128, -512, 0]);
  expect(data.bounds.max).toEqual([128, 513, 128]);
  expect(() => map.region('', 'Test', 'rock', [0, 4.25, 0])).toThrow();
  expect(() => map.region('test', 'Test', 'rock', [0, 0, 0])).toThrow();
});
it('rejects malformed tiles and paths', () => {
  expect(() => survey([tile(0), tile(0)])).toThrow();
  expect(() => survey([{ ...tile(0), heights: new Float32Array(12) }])).toThrow();
  expect(() => sources.parse([{ x: 1, z: 0, file: '../file.bin' }])).toThrow();
});

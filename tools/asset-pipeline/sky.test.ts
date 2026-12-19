import { readFileSync } from 'node:fs';
import { ZSTDDecoder } from 'three/addons/libs/zstddec.module.js';
import { DataUtils } from 'three';
import { KHR_SUPERCOMPRESSION_ZSTD, read } from 'three/addons/libs/ktx-parse.module.js';
import { expect, it } from 'vitest';
import { bakeSky } from './sky';

it('retains HDR radiance, a closed zenith and one small level of linear half floats', async () => {
  const bytes = readFileSync('assets/textures/basin-sky.ktx2');
  expect(bytes.byteLength).toBeLessThan(50 * 1024);
  const sky = read(bytes);
  expect(sky.vkFormat).toBe(97); // VK_FORMAT_R16G16B16A16_SFLOAT
  expect([sky.pixelWidth, sky.pixelHeight]).toEqual([128, 64]);
  expect(sky.levels).toHaveLength(1);
  expect(sky.supercompressionScheme).toBe(KHR_SUPERCOMPRESSION_ZSTD);
  const level = sky.levels[0];
  if (!level) throw new Error('Missing sky');
  const decoder = new ZSTDDecoder();
  await decoder.init();
  const raw = decoder.decode(level.levelData, level.uncompressedByteLength);
  expect(raw.byteLength).toBe(level.uncompressedByteLength);
  expect(raw.byteLength).toBe(128 * 64 * 8);
  const rgba = new Uint16Array(raw.buffer, raw.byteOffset, raw.length / 2);
  const values = Array.from(rgba, (v) => DataUtils.fromHalfFloat(v));
  expect(values.every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
  expect(Math.max(...values)).toBeGreaterThan(1);
  for (let x = 1; x < 128; x++)
    expect(rgba.subarray(4 * x, 4 * x + 4)).toEqual(rgba.subarray(0, 4));
});

it('rejects an unreviewed panorama before parsing', async () => {
  await expect(bakeSky(new Uint8Array(64))).rejects.toThrow('Unreviewed');
});

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as zlib from 'node:zlib';
import {
  DataTexture,
  DataUtils,
  FloatType,
  HalfFloatType,
  LinearSRGBColorSpace,
  RGBAFormat,
} from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { KTX2Exporter } from 'three/addons/exporters/KTX2Exporter.js';
import { read, write, KHR_SUPERCOMPRESSION_ZSTD } from 'three/addons/libs/ktx-parse.module.js';

// Same reviewed CC0 original as coast.py. Keep only broad radiance here.
// The projected mask supplies fine cloud edges and the sky shader owns the disc.
const digest = 'fd94c84997b8a3c353b62c2125a9b44e19509956986a126e472684432a02d798';
const width = 128,
  height = 64;

function soften(rgb: Float32Array, dx: number, dy: number) {
  const out = new Float32Array(rgb.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (let channel = 0; channel < 3; channel++) {
        let sum = 0;
        for (let i = -4; i <= 4; i++) {
          const u = (x + i * dx + width) % width;
          const v = Math.min(height - 1, Math.max(0, y + i * dy));
          sum += (rgb[(v * width + u) * 3 + channel] ?? 0) * (5 - Math.abs(i));
        }
        out[(y * width + x) * 3 + channel] = sum / 25;
      }
    }
  }
  return out;
}

export async function bakeSky(bytes: Uint8Array) {
  if (createHash('sha256').update(bytes).digest('hex') !== digest)
    throw new Error('Unreviewed sky source. Verify the revision and licence.');
  const source = new HDRLoader().setDataType(FloatType).parse(Uint8Array.from(bytes).buffer);
  if (source.width !== 1024 || source.height !== 512 || !(source.data instanceof Float32Array))
    throw new Error('Expected the 1k linear panorama');
  const sampled = new Float32Array(width * height * 3);
  // Bring the brightest column (609) around to the daylight azimuth (329).
  // Limit the direct sun before averaging each eight-pixel square.
  for (let y = 0; y < source.height; y++) {
    for (let x = 0; x < source.width; x++) {
      const offset = (y * source.width + ((x + 280) % source.width)) * 4;
      const dst = (Math.floor(y / 8) * width + Math.floor(x / 8)) * 3;
      for (let c = 0; c < 3; c++) {
        const v = Math.min(3, source.data[offset + c] ?? 0);
        sampled[dst + c] = (sampled[dst + c] ?? 0) + v / 64;
      }
    }
  }
  const rgb = soften(soften(sampled, 1, 0), 0, 1);
  // All meridians meet at a pole. Blend each end row to one value so
  // a look straight up cannot expose a pinwheel or an azimuth seam.
  for (let y = 0; y < height; y++) {
    const blend = Math.max(0, 1 - Math.min(y, height - 1 - y) / 5);
    if (blend === 0) continue;
    for (let c = 0; c < 3; c++) {
      let mean = 0;
      const start = y * width * 3 + c;
      for (let i = start; i < start + width * 3; i += 3) mean += (rgb[i] ?? 0) / width;
      for (let i = start; i < start + width * 3; i += 3)
        rgb[i] = (rgb[i] ?? 0) * (1 - blend) + mean * blend;
    }
  }
  const data = new Uint16Array(width * height * 4);
  for (let p = 0; p < width * height; p++) {
    // Amber highlights over a cooler upper vault. Keep values above display white.
    const r = rgb[p * 3] ?? 0,
      g = rgb[p * 3 + 1] ?? 0,
      b = rgb[p * 3 + 2] ?? 0;
    const light = Math.min(1, r * 1.35);
    data[4 * p] = DataUtils.toHalfFloat(r * (0.58 + light * 1.76));
    data[4 * p + 1] = DataUtils.toHalfFloat(g * (0.68 + light * 0.44));
    data[4 * p + 2] = DataUtils.toHalfFloat(b * (0.74 - light * 0.34));
    data[4 * p + 3] = DataUtils.toHalfFloat(1);
  }
  const texture = new DataTexture(data, width, height, RGBAFormat, HalfFloatType);
  texture.colorSpace = LinearSRGBColorSpace;
  const container = read(await new KTX2Exporter().parse(texture));
  texture.dispose();
  container.supercompressionScheme = KHR_SUPERCOMPRESSION_ZSTD;
  for (const level of container.levels) level.levelData = zlib.zstdCompressSync(level.levelData);
  return write(container, { keepWriter: true });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const source = process.argv[2];
  if (!source) throw new Error('Pass the original 1k .hdr path');
  writeFileSync('assets/textures/basin-sky.ktx2', await bakeSky(readFileSync(source)));
}

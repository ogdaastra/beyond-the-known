import { DataTexture, LinearFilter, RedFormat, MathUtils, LinearMipmapLinearFilter } from 'three';
import type { Vec3 } from '../contracts';

export type Footprint = readonly [foot: Vec3, size: Vec3, yaw: number];
// One byte per 25 cm square in the 256 m basin. Keep a clean outer texel
// for clamp-to-edge sampling on neighbouring tiles.
const width = 1024;
const density = width / 256;
const { smoothstep } = MathUtils;

/** Bake only the short-range umbra and cool contact edge. The models already carry
 * the broader vertex shade. Static placements survive tile and LOD changes. */
export function contactShade(stones: readonly Footprint[]) {
  const pixels = new Uint8Array(width * width);
  for (const [[x, y, z], [w, h, d], yaw] of stones) {
    if (y < 0) continue;
    const reach = Math.min(3.6, h * 0.95);
    const penumbra = Math.min(0.75, 0.18 + h * 0.2);
    const radius = Math.max(w, d) * 0.6 + reach + penumbra;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const u = x * density + width / 2,
      v = z * density + width / 2;
    const bound = radius * density;
    for (let j = Math.max(1, Math.floor(v - bound)); j < Math.min(width - 1, v + bound); j++) {
      for (let i = Math.max(1, Math.floor(u - bound)); i < Math.min(width - 1, u + bound); i++) {
        const dx = (i + 0.5 - u) / density,
          dz = (j + 0.5 - v) / density;
        // The penumbra softens as the rock tapers away from its foot.
        let occlusion = 0;
        for (let k = 0; k <= 4; k++) {
          const t = k / 4;
          const a = dx + 0.433 * reach * t,
            b = dz - 0.902 * reach * t;
          const left = Math.abs(a * c - b * s) - w * (0.46 - 0.14 * t);
          const front = Math.abs(a * s + b * c) - d * (0.46 - 0.14 * t);
          const gap = Math.sqrt(Math.max(left, 0) ** 2 + Math.max(front, 0) ** 2);
          occlusion = Math.max(
            occlusion,
            (1 - 0.65 * t) * (1 - smoothstep(gap, 0, penumbra * (1 + t))),
          );
        }
        const index = j * width + i;
        pixels[index] = Math.max(pixels[index] ?? 0, Math.round(255 * occlusion));
      }
    }
  }
  const texture = new DataTexture(pixels, width, width, RedFormat);
  texture.name = 'basin-contact';
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

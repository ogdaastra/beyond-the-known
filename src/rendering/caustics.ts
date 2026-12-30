import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';

const SIZE = 256;
/** Rays along each side of the patch. Two to a pixel each way keeps the dark cells smooth. */
const RAYS = SIZE * 2;
const WAVES = 26;
/** Light this many times the average is pure white in the texture. */
export const CAUSTIC_PEAK = 6;

/**
 * Sunlight gathered by a rippled surface: rays are bent by a patch of waves that repeats, and
 * counted where they land. Red, green and blue bend by slightly different amounts, as they do in
 * water, so the brightest threads have coloured edges.
 */
export function causticLight(): Float32Array {
  let seed = 7;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const slopeX = new Float32Array(RAYS * RAYS);
  const slopeY = new Float32Array(RAYS * RAYS);
  const wrap = new Float32Array(RAYS);
  const acrossC = new Float32Array(RAYS);
  const acrossS = new Float32Array(RAYS);
  for (let i = 0; i < RAYS; i++) wrap[i] = (Math.PI * 2 * i) / RAYS;
  for (let wave = 0; wave < WAVES; wave++) {
    // Whole numbers of waves across the patch, so that its edges meet.
    const angle = random() * Math.PI * 2;
    const length = 2 + 7 * (wave / WAVES);
    const kx = Math.round(Math.cos(angle) * length);
    const ky = Math.round(Math.sin(angle) * length);
    const k = Math.hypot(kx, ky);
    if (k === 0) continue;
    const phase = random() * Math.PI * 2;
    const height = 0.0042 / k ** 1.25;
    for (let i = 0; i < RAYS; i++) {
      const a = kx * (wrap[i] ?? 0);
      acrossC[i] = Math.cos(a) * height;
      acrossS[i] = Math.sin(a) * height;
    }
    for (let j = 0, at = 0; j < RAYS; j++) {
      const b = ky * (wrap[j] ?? 0) + phase;
      const c = Math.cos(b);
      const s = Math.sin(b);
      for (let i = 0; i < RAYS; i++, at++) {
        const slope = (acrossC[i] ?? 0) * c - (acrossS[i] ?? 0) * s;
        slopeX[at] = (slopeX[at] ?? 0) + slope * kx;
        slopeY[at] = (slopeY[at] ?? 0) + slope * ky;
      }
    }
  }
  const light = new Float32Array(SIZE * SIZE * 3);
  const each = (SIZE * SIZE) / (RAYS * RAYS);
  const land = (x: number, y: number, channel: number, share: number) => {
    const to = ((y & (SIZE - 1)) * SIZE + (x & (SIZE - 1))) * 3 + channel;
    light[to] = (light[to] ?? 0) + share * each;
  };
  for (let channel = 0; channel < 3; channel++) {
    const bend = SIZE * Math.PI * (1 + 0.035 * channel);
    for (let j = 0, at = 0; j < RAYS; j++) {
      for (let i = 0; i < RAYS; i++, at++) {
        const x = (i * SIZE) / RAYS + bend * (slopeX[at] ?? 0);
        const y = (j * SIZE) / RAYS + bend * (slopeY[at] ?? 0);
        const x0 = Math.floor(x);
        const y0 = Math.floor(y);
        const fx = x - x0;
        const fy = y - y0;
        land(x0, y0, channel, (1 - fx) * (1 - fy));
        land(x0 + 1, y0, channel, fx * (1 - fy));
        land(x0, y0 + 1, channel, (1 - fx) * fy);
        land(x0 + 1, y0 + 1, channel, fx * fy);
      }
    }
  }
  return light;
}

/** Stored as a square root, which leaves enough steps for the dim cells. */
export function causticMap(): DataTexture {
  const light = causticLight();
  const pixels = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    for (let channel = 0; channel < 3; channel++)
      pixels[i * 4 + channel] = Math.round(
        255 * Math.sqrt(Math.min(1, (light[i * 3 + channel] ?? 0) / CAUSTIC_PEAK)),
      );
    pixels[i * 4 + 3] = 255;
  }
  const map = new DataTexture(pixels, SIZE, SIZE);
  map.name = 'sea-caustics';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  // Every step costs as much as another read, at nearly every point of the picture under water. With
  // more than two not one point in three hundred changes by more than two steps of colour.
  map.anisotropy = 2;
  map.needsUpdate = true;
  return map;
}

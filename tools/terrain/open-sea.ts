/**
 * Charts how much of a storm's waves gets to each part of the sea, and where they break on a shoal.
 * Reads the baked tiles and writes public/streamed/waves.bin: `npx tsx tools/terrain/open-sea.ts`.
 * Run it again after the shape of any shore or shallow sea bed has changed.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { CHART, SEAWARD } from '../../src/core/waves';
import { clamp, mix, smooth } from './noise';
import { readLand } from './scatter/survey';

const { min, pitch, size } = CHART;

/** Metres of water over a point, below 0 on land. Anything not charted is deep sea. */
export type Depth = (x: number, z: number) => number;

/** Waves are gone where there is less water than this, and whole where there is this much. */
const HOLDS = [0.6, 6.5] as const;
/** They come no closer than this to a rock or a beach, and are whole again this far out. */
const KEEPS_OFF = [4, 34] as const;
/** Metres upwind at which something still keeps the sea off, and from which it no longer does. */
const LEE = [50, 260] as const;
/** Radians to either side of the wind from which waves still come. */
const spread = Array.from({ length: 19 }, (_, i) => (i - 9) * 0.11);

/** Two numbers for each point: the share of their height that is left, and how much they break. */
export function openSea(depth: Depth): Uint8Array<ArrayBuffer> {
  const depths = new Float32Array(size * size);
  const at = (i: number, j: number) => clamp(j, 0, size - 1) * size + clamp(i, 0, size - 1);
  const place = (n: number) => min + (n + 0.5) * pitch;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      let least = Infinity;
      for (const [u, v] of [
        [-1, -1],
        [1, -1],
        [0, 0],
        [-1, 1],
        [1, 1],
      ] as const)
        least = Math.min(
          least,
          depth(place(i) + u * (pitch / 2 - 0.1), place(j) + v * (pitch / 2 - 0.1)),
        );
      depths[at(i, j)] = least;
    }

  // Metres to the nearest water that is too shallow for any of them, by passing it on.
  const off = Float32Array.from(depths, (deep) => (deep < HOLDS[0] ? 0 : 1e3));
  const pass = (i: number, j: number, from: readonly (readonly [number, number])[]) => {
    const n = at(i, j);
    for (const [u, v] of from) {
      if (i + u < 0 || j + v < 0 || i + u >= size || j + v >= size) continue;
      off[n] = Math.min(off[n] ?? 0, (off[at(i + u, j + v)] ?? 0) + pitch * Math.hypot(u, v));
    }
  };
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++)
      pass(i, j, [
        [-1, 0],
        [0, -1],
        [-1, -1],
        [1, -1],
      ]);
  for (let j = size - 1; j >= 0; j--)
    for (let i = size - 1; i >= 0; i--)
      pass(i, j, [
        [1, 0],
        [0, 1],
        [1, 1],
        [-1, 1],
      ]);

  const bearing = Math.atan2(SEAWARD[1], SEAWARD[0]);
  const reach = new Float32Array(size * size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const n = at(i, j);
      if (!off[n]) continue;
      let [sum, all] = [0, 0];
      for (const aside of spread) {
        const [u, v] = [-Math.cos(bearing + aside), -Math.sin(bearing + aside)];
        let kept = 1;
        for (let far: number = pitch; far < LEE[1] && kept > 0; far += 1.5 * pitch) {
          const [a, b] = [Math.round(i + (u * far) / pitch), Math.round(j + (v * far) / pitch)];
          if (a < 0 || b < 0 || a >= size || b >= size) break;
          const shut = 1 - smooth(depths[at(a, b)] ?? 0, 0.3, 3.5);
          kept = Math.min(kept, 1 - shut * (1 - smooth(far, ...LEE)));
        }
        const counts = Math.cos(aside) ** 2;
        sum += counts * kept;
        all += counts;
      }
      reach[n] = sum / all;
    }

  const points = new Uint8Array(2 * size * size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const n = at(i, j);
      // Evened out over the points beside it, so that no shadow has an edge.
      let open = 0;
      for (const u of [-1, 0, 1])
        for (const v of [-1, 0, 1]) open += (reach[at(i + u, j + v)] ?? 0) / 9;
      const deep = depths[n] ?? 0;
      const near = smooth(off[n] ?? 0, ...KEEPS_OFF);
      points[2 * n] = Math.round(255 * open * near * smooth(deep, ...HOLDS));
      // They break where it gets shallow under them, and not where there is hardly any water left.
      const shoal = smooth(deep, 1, 2.6) * (1 - smooth(deep, 3.6, 7.5));
      points[2 * n + 1] = Math.round(255 * mix(0, open, shoal) * smooth(off[n] ?? 0, 2, 9));
    }
  return points;
}

if (process.argv[1]?.endsWith('open-sea.ts')) {
  const land = await readLand();
  const packed = gzipSync(
    openSea((x, z) => -(land.heightAt(x, z) ?? -60)),
    { level: 9 },
  );
  writeFileSync(join(import.meta.dirname, '../../public/streamed/waves.bin'), packed);
  console.log(`charted the open sea: ${(packed.byteLength / 1024).toFixed(0)} kB`);
}

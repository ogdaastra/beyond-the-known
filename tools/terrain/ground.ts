import { clamp, mix } from './noise';

/** Metres along the ground, with the level it has all along it. */
export type Line = readonly (readonly [x: number, z: number, y: number])[];

/**
 * Open ground from a few surveyed lines: ridges, beds and shores. Between them it bends as little
 * as a sheet of spring steel would, held flat by a little tension.
 */
export function drape(
  lines: readonly Line[],
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  { tension = 0.3, finest = 4 }: { tension?: number; finest?: number } = {},
): (x: number, z: number) => number {
  let sheet = new Float64Array(0);
  let wide = 0,
    deep = 0,
    pitch = 0;
  const read = (s: Float64Array, w: number, d: number, p: number, x: number, z: number) => {
    const u = clamp((x - x0) / p, 0, w - 1.001),
      v = clamp((z - z0) / p, 0, d - 1.001);
    const i = Math.floor(u),
      j = Math.floor(v);
    const k = j * w + i;
    return mix(
      mix(s[k] ?? 0, s[k + 1] ?? 0, u - i),
      mix(s[k + w] ?? 0, s[k + w + 1] ?? 0, u - i),
      v - j,
    );
  };
  for (const step of [64, 32, 16, 8, 4].filter((s) => s >= finest)) {
    const w = Math.ceil((x1 - x0) / step) + 1,
      d = Math.ceil((z1 - z0) / step) + 1;
    const next = new Float64Array(w * d);
    const sums = new Float64Array(w * d),
      weights = new Float64Array(w * d);
    const pin = (x: number, z: number, y: number) => {
      const i = Math.round((x - x0) / step),
        j = Math.round((z - z0) / step);
      if (i < 0 || j < 0 || i >= w || j >= d) return;
      sums[j * w + i] = (sums[j * w + i] ?? 0) + y;
      weights[j * w + i] = (weights[j * w + i] ?? 0) + 1;
    };
    for (const line of lines)
      line.forEach(([x, z, y], n) => {
        const before = line[n - 1];
        if (!before) {
          pin(x, z, y);
          return;
        }
        const parts = Math.max(1, Math.ceil(Math.hypot(x - before[0], z - before[1]) / (step / 2)));
        for (let k = 1; k <= parts; k++) {
          const t = k / parts;
          pin(mix(before[0], x, t), mix(before[1], z, t), mix(before[2], y, t));
        }
      });
    const mean =
      sums.reduce((a, b) => a + b, 0) /
      Math.max(
        1,
        weights.reduce((a, b) => a + b, 0),
      );
    for (let j = 0; j < d; j++)
      for (let i = 0; i < w; i++) {
        const k = j * w + i;
        const held = weights[k] ?? 0;
        next[k] = held
          ? (sums[k] ?? 0) / held
          : wide
            ? read(sheet, wide, deep, pitch, x0 + i * step, z0 + j * step)
            : mean;
      }
    const v = (i: number, j: number) => next[clamp(j, 0, d - 1) * w + clamp(i, 0, w - 1)] ?? 0;
    for (let round = 0; round < 420; round++)
      for (let j = 0; j < d; j++)
        for (let n = 0; n < w; n++) {
          const i = round % 2 ? w - 1 - n : n;
          const k = j * w + i;
          if (weights[k]) continue;
          const near = v(i - 1, j) + v(i + 1, j) + v(i, j - 1) + v(i, j + 1);
          const corner = v(i - 1, j - 1) + v(i + 1, j - 1) + v(i - 1, j + 1) + v(i + 1, j + 1);
          const far = v(i - 2, j) + v(i + 2, j) + v(i, j - 2) + v(i, j + 2);
          next[k] = mix((8 * near - 2 * corner - far) / 20, near / 4, tension);
        }
    sheet = next;
    wide = w;
    deep = d;
    pitch = step;
  }
  return (x, z) => read(sheet, wide, deep, pitch, x, z);
}

import { spur } from './focus';

// Northern terrain. Rows run away from shore
// at 16 m intervals, columns west to east every 32 m.
// prettier-ignore
const depths = [
  [23, -3,-15,-14,  0,  2,  4, 10, 22],
  [21,  2,-13,-14, -6, -5,  0,  7, 24],
  [19,  5, -7,-12,-12, -8, -5,  4, 18],
  [16,  2, -9,-12,-13,-18, -9,  3, 15],
  [20,  4,-13,-24,-22,-19,-13,  4, 17],
  [24,  8,-18,-27,-26,-24,-16,  6, 21],
  [26, 12, -4,-11,-16,-12, -8,  7, 20],
  [29, 18, 12,  8,  7,  9, 11, 15, 24],
];

function row(i: number, x: number) {
  const profile = depths[i];
  const column = Math.min(7, Math.floor(x));
  const a = profile?.[column],
    b = profile?.[column + 1];
  if (a === undefined || b === undefined) throw new RangeError('Missing shelf control');
  return a + (b - a) * (x - column);
}

function floor(x: number, d: number, edge: number) {
  const u = (Math.min(128, Math.max(-128, x)) + 128) / 32;
  const v = Math.min(7, (d - 16) / 16);
  const i = Math.floor(v);
  const a = i < 0 ? edge : row(i, u);
  const b = row(Math.min(7, i + 1), u);
  const mix = i < 0 ? (d - 2) / 14 : v - i;
  const radius = Math.hypot((x + 30) / 18, (d - 92) / 16);
  const cut = 26 * Math.max(0, 1 - radius ** 4) ** 2;
  // A low western pair, a higher eastern blade and a broken back wall.
  // Keep the saddle between them open along the entire swimming line.
  const banks =
    35 * spur(x + 72, d - 88, 10, 19, 0.46) +
    22 * spur(x + 86, d - 66, 9, 18, 0.46) +
    43 * spur(x - 48, d - 80, 11, 26, -0.35) +
    20 * spur(x - 68, d - 94, 12, 18, -0.35);
  const back = Math.min(128, d) - 120;
  const rim =
    27 * spur(x + 48, back, 16, 12, -0.54) +
    12 * spur(x + 26, back - 6, 14, 12, -0.54) +
    8 * spur(x - 22, back, 22, 10, 0.44);
  let bed = a + mix * (b - a) + banks + rim - cut;
  // Level small landings around the survey points. Blend their outer
  // shoulders back into the section without filling the deeper cut.
  for (const [cx, cd, y] of landings) {
    const t = Math.min(1, Math.max(0, (Math.hypot(x - cx, d - cd) - 2) / 6));
    bed = y + (bed - y) * t * t * (3 - 2 * t);
  }
  return bed;
}

const landings = [
  [18, 56, -13],
  [-16, 64, -15],
  [14, 90, -24],
  [-18, 96, -26],
] as const;

export function bakeShelf(x: number, existing: Buffer) {
  const heights = Buffer.alloc(67 ** 2 * 4);
  for (let column = 0; column < 67; column++) {
    // Copy all three shared rows including both normal samples.
    const edge = existing.readFloatLE(column * 4);
    for (let j = -1; j <= 65; j++) {
      const d = 128 - 2 * j;
      const height =
        d <= 2
          ? existing.readFloatLE(((j - 63) * 67 + column) * 4)
          : floor(x * 128 + 2 * (column - 1), d, edge);
      heights.writeFloatLE(height, ((j + 1) * 67 + column) * 4);
    }
  }
  return heights;
}

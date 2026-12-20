import { entranceRelief } from './beacons';
import { terraceHeight } from './terraces';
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

// Lead swimmers between alternating crests. The long western faces
// shelter a diagonal lane to the first landing. The eastern pair also
// reads from the shallow shore, with open water between the two tips.
function crossing(x: number, d: number) {
  const west =
    20 * spur(x + 64, d - 16, 5, 10, 0.34) +
    14 * spur(x + 60, d - 21, 5, 9, 0.34) +
    23 * spur(x + 40, d - 32, 6, 11, 0.38) +
    9 * spur(x + 34, d - 35, 5, 8, 0.38);
  const beach =
    15 * spur(x + 24, d - 16, 5, 10, 0.44) +
    20 * spur(x + 16, d - 25, 4, 8, 0.33) +
    9 * spur(x + 10, d - 22, 6, 9, 0.33);
  const landing =
    19 * spur(x + 8, d - 54, 5, 7, -0.2) +
    9 * spur(x + 12, d - 57, 5, 7, -0.2) +
    24 * spur(x - 8, d - 48, 5, 11, -0.3) +
    14 * spur(x - 12, d - 43, 5, 8, -0.3);
  return west + beach + landing;
}

// The middle landing is on a slope. Lift the next two rows too, so the
// drop on its far side never exceeds 1.2 m per two-metre sample.
function middleLanding(x: number, d: number, bed: number) {
  const lift =
    Math.max(0, Math.min(1, (d - 74) / 4, (84 - d) / 4)) * Math.max(0, 1 - Math.abs(x) / 6);
  return bed + 0.875 * lift;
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
  let bed = middleLanding(x, d, a + mix * (b - a) + crossing(x, d) + banks + rim - cut);
  // Level small landings around the survey points. Blend their outer
  // shoulders back into the section without filling the deeper cut.
  for (const [cx, cd, y] of landings) {
    const t = Math.min(1, Math.max(0, (Math.hypot(x - cx, d - cd) - 2) / 6));
    bed = y + (bed - y) * t * t * (3 - 2 * t);
  }
  return terraceHeight(x, d, bed) + entranceRelief(x, -128 - d);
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

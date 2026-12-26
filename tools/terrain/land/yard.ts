import { lip } from '../../../src/world/fracture/plan';
import { clamp, mix, noise, smooth } from '../noise';
import { outline, type P2 } from '../shapes';

/**
 * The open ground round the hoops, on both sides of the cleft. What is not natural there is cut along
 * one plane (`parted.ts`), and that only shows against ground that is whole: level where the hoops
 * stand, up to the high sheet in the south-east at a walk, and down to the old trough in the north.
 */

const { hypot } = Math;

const north: readonly P2[] = [
  [17, 437],
  [30, 434],
  [44, 431],
  [56, 430.5],
  [69, 431],
  [80, 435],
  [85, 441],
  [84, 454],
  [80, 472],
  [66, 474],
  [30, 474],
  [22, 463],
  [20, 448],
];
/** Where the block ends, down to the sheets on the other side. */
const south: readonly P2[] = [
  [34, 486],
  [54, 486],
  [62, 494],
  [62, 508],
  [50, 511],
  [41, 503],
];

/** Which of the two a point is in, and how far, from 0 to 1. */
function share(edge: readonly P2[], x: number, z: number, wide: number): number {
  const off = outline(edge, x, z) + 1.4 * noise(x / 9, 171, z / 9);
  return 1 - smooth(off, 0, wide);
}
/** Metres over which the northern one runs into what is round it: a cliff, or a slope to walk. */
const edgeOf = (x: number, z: number) =>
  mix(3, 13, smooth(x, 48, 40) * smooth(x, 14, 22) * smooth(z, 446, 437));

const near = (x: number, z: number) => x > -14 && x < 104 && z > 412 && z < 520;

/** The rock west of it was one hole beside another on top. It is a table with a gentle lean now. */
function table(x: number, z: number, y: number): number {
  const on = smooth(x, -14, -2) * (1 - smooth(x, 30, 38)) * smooth(z, 434, 442);
  const level = 59.5 + 0.07 * x + 0.05 * (z - 456) + 0.9 * noise(x / 17, 174, z / 17);
  return mix(y, level + 0.12 * (y - level), on * smooth(y, 53, 57));
}

export function yard(x: number, z: number, raw: number): number {
  if (!near(x, z)) return raw;
  // The cliff behind the hoops is a block of its own (`fracture.ts`), and nothing stands higher there.
  const cliff = smooth(x, 40, 48) * smooth(z, 412, 418) * (1 - smooth(x, 88, 92));
  const y = table(x, z, mix(raw, Math.min(raw, 47), cliff * (1 - smooth(z, 438, 444))));
  const calm = smooth(hypot(x - lip.at[0], z - lip.at[2]), 15, 24);
  const waves = calm * (0.55 * noise(x / 15, 172, z / 15) + 0.2 * noise(x / 6, 173, z / 6));
  const up = (x - 62) * 0.8 + (z - 450) * 0.6,
    down = (x - 66) * 0.8 - (z - 440) * 0.6;
  const level =
    lip.at[1] +
    2 * smooth(x, 32, 14) +
    6.4 * smooth(up, 0, 24) -
    3 * smooth(down, 2, 17) * (1 - smooth(up, 4, 16));
  let out = mix(y, level + waves, share(north, x, z, edgeOf(x, z)));
  const far = 45.4 - 0.36 * clamp(z - 492, 0, 15.5) - 1.2 * smooth(z, 506, 516);
  out = mix(out, far + waves, share(south, x, z, 6));
  return out;
}
/** Whether a point is on the ground that has been laid open. */
export const inYard = (x: number, z: number): boolean =>
  near(x, z) && Math.min(outline(north, x, z), outline(south, x, z)) < 5;

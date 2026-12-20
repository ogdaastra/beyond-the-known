import { spur } from './focus';

// The western swim turns from the last landing onto a single bearing.
// Three uneven pairs of fins frame the first bank across the tile seam.
// Leave the centre and the return to air completely open.
export function crossingRelief(x: number, z: number) {
  if (x < -90 || x > -38 || z > -50 || z < -124) return 0;
  const first =
    31 * spur(x + 76, z + 62, 5, 10, 0.28) +
    10 * spur(x + 80, z + 66, 5, 10, 0.28) +
    19 * spur(x + 54, z + 62, 4.5, 8, -0.26) +
    9 * spur(x + 51, z + 59, 4, 7, -0.26);
  const middle =
    35 * spur(x + 54, z + 80, 5.5, 12, -0.34) +
    14 * spur(x + 49, z + 78, 5, 10, -0.34) +
    25 * spur(x + 74, z + 86, 5, 12, 0.28) +
    11 * spur(x + 78, z + 89, 5, 10, 0.28);
  const last =
    23 * spur(x + 70, z + 108, 4.5, 13, 0.21) +
    9 * spur(x + 74, z + 112, 6, 10, 0.21) +
    15 * spur(x + 52, z + 112, 4.5, 10, -0.22) +
    6 * spur(x + 48, z + 110, 4, 8, -0.22);
  return first + middle + last;
}

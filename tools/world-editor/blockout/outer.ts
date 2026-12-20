import { spur } from './focus';

// The four outer walks stay inside the existing region. Break the long
// sight lines with offset fins, keeping the passes and overlooks open.
export function outerRelief(x: number, z: number) {
  if (z > 60) {
    // Step down to the inlet through the gap between two windswept ridges.
    if (x < 0)
      return (
        6 * spur(x + 24, z - 89, 7, 8, -0.46) +
        12 * spur(x + 34, z - 88, 8, 7, -0.46) +
        4 * spur(x + 42, z - 86, 6, 6, -0.46) +
        9 * spur(x + 46, z - 66, 6, 6, -0.46) +
        5 * spur(x + 40, z - 68, 6, 5, -0.46) +
        9 * spur(x + 78, z - 78, 5, 9, 0.36) +
        6 * spur(x + 84, z - 76, 5, 9, 0.36)
      );
    // A warm southern saddle with two routes around the eastern shoulder.
    return (
      7 * spur(x - 18, z - 100, 13, 7, 0.6) +
      14 * spur(x - 42, z - 98, 9, 10, 0.6) +
      8 * spur(x - 48, z - 93, 7, 10, 0.6) +
      17 * spur(x - 78, z - 88, 8, 12, -0.4) +
      8 * spur(x - 84, z - 80, 6, 10, -0.4)
    );
  }
  if (x < 0) {
    // Stagger the far bank and leave the gap north of the offshore pair.
    return (
      10 * spur(x + 104, z - 26, 7, 12, 0.32) +
      7 * spur(x + 112, z - 19, 5, 10, 0.32) +
      8 * spur(x + 102, z + 97, 7, 11, -0.45) +
      12 * spur(x + 38, z + 84, 5, 10, -0.45) +
      6 * spur(x + 32, z + 80, 5, 10, -0.45)
    );
  }
  // The passage at X=58 opens into a winding valley leading to the
  // northern rim. Sloping blades run in pairs with unequal crowns.
  return (
    10 * spur(x - 74, z - 36, 7, 14, 0.45) +
    5 * spur(x - 80, z - 31, 6, 9, 0.45) +
    13 * spur(x - 43, z - 25, 6, 11, 0.45) +
    7 * spur(x - 44, z - 29, 6, 10, 0.45) +
    9 * spur(x - 70, z + 4, 6, 10, -0.3) +
    5 * spur(x - 74, z + 12, 5, 12, -0.3) +
    13 * spur(x - 46, z + 50, 7, 16, 0.4) +
    7 * spur(x - 50, z + 56, 7, 14, 0.4) +
    13 * spur(x - 74, z + 68, 7, 12, 0.4) +
    7 * spur(x - 78, z + 74, 7, 12, 0.4)
  );
}

// A short switchback replaces the steep face above the inlet. The lower
// stretch runs straight into the water so the player can wade out again.
export function inletWalk(x: number, z: number, ground: number) {
  if (x < -66 || x > -32 || z < 56 || z > 84) return ground;
  const t = Math.max(0, Math.min(1, (x + 58) / 18));
  const distance = Math.min(
    Math.hypot(x + 58, z - Math.min(70, Math.max(64, z))),
    Math.hypot(x + 58 - 18 * t, z - 70 - 6 * t),
  );
  if (distance >= 7.5) return ground;
  const u = Math.max(0, Math.min(1, (distance - 2.5) / 5));
  const grade =
    1.491790771484375 +
    0.39 * Math.max(0, x + 58) +
    0.1 * Math.max(0, z - 70) +
    0.49 * Math.min(0, z - 70);
  return grade + (ground - grade) * u * u * (3 - 2 * u);
}

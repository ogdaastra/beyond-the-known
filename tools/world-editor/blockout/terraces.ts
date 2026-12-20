import { shelfPassages } from '../../../src/world/shelf-passages';
import { spur } from './focus';

// Each step in the middle channel can be seen from the preceding one.
// Depths at the three survey marks are fixed. Ease the sides back into
// the old western trench and eastern bench without filling the cut.
function centralFloor(x: number, d: number, ground: number) {
  if (d < 48 || d > 96 || Math.abs(x) >= 6) return ground;
  const y = d <= 78 ? -12 - ((d - 48) * 8) / 30 : -20 - (d - 78) / 3;
  const t = Math.max(0, (Math.abs(x) - 2) / 4);
  // Fade into the cross-sections only outside the centre of the swim.
  const bank = Math.min(1, (d - 48) / 6, (96 - d) / 6);
  return ground + (y - ground) * (1 - t * t * (3 - 2 * t)) * bank;
}

// Rock shoulders descend in pairs. Keep a break between each pair for
// the side routes and leave the floor open above the survey marks.
function buttresses(x: number, d: number) {
  const upper =
    10 * spur(x - 8, d - 62, 5, 7, -0.27) +
    5 * spur(x - 11, d - 59, 5, 6, -0.25) +
    8 * spur(x + 9, d - 67, 5, 8, 0.2) +
    5 * spur(x + 12, d - 69, 4, 6, 0.2);
  const middle =
    13 * spur(x - 10, d - 76, 6, 8, -0.23) +
    8 * spur(x - 12, d - 79, 6, 5, 0.25) +
    10 * spur(x + 10, d - 80, 5, 9, 0.25) +
    6 * spur(x + 13, d - 77, 4, 6, 0.2);
  const lower =
    14 * spur(x - 7, d - 93, 5, 8, -0.21) +
    6 * spur(x - 10, d - 97, 4, 6, -0.2) +
    12 * spur(x + 8, d - 98, 5, 7, 0.2) +
    5 * spur(x + 12, d - 101, 5, 6, 0.2);
  return upper + middle + lower;
}

export function terraceHeight(x: number, d: number, bed: number) {
  // Two outer coves with a sheltered return on each side. The terrace
  // edges turn back towards the central gap rather than the survey rim.
  const west =
    13 * spur(x + 62, d - 46, 9, 15, -0.4) +
    8 * spur(x + 68, d - 51, 7, 14, -0.4) +
    14 * spur(x + 54, d - 70, 7, 15, 0.36) +
    9 * spur(x + 58, d - 76, 8, 12, 0.36);
  const east =
    11 * spur(x - 32, d - 36, 7, 12, 0.22) +
    6 * spur(x - 37, d - 39, 6, 12, 0.22) +
    12 * spur(x - 56, d - 58, 8, 16, -0.5) +
    9 * spur(x - 66, d - 52, 9, 18, -0.5);
  let y = centralFloor(x, d, bed) + buttresses(x, d) + west + east;
  for (const {
    position: [cx, cy, cz],
    lift,
  } of shelfPassages) {
    const across = Math.abs(x - cx);
    const along = Math.abs(-128 - d - cz + 5);
    // Bury the springing on both sides. Blend past the mouths to keep
    // the approaches clear for a horizontal swim in either direction.
    const t = Math.min(1, Math.max(0, across - 6, along - 8) / 5);
    const floor = cy + (y - cy) * t * t * (3 - 2 * t);
    // Bury each shell into two unequal spurs. Reverse the high side at the
    // second crossing and stagger the tips to frame either entrance.
    const u = (x - cx) * (cx < 0 ? 1 : -1);
    const v = -128 - d - cz;
    const rock =
      (lift + 3) * spur(u - 7, v + 7, 4.6, 9, 0.12) +
      (lift + 1) * spur(u + 7.5, v + 4, 4.8, 10, 0.08);
    y = floor + rock * Math.min(1, Math.max(0, across - 3) / 2);
  }
  return y;
}

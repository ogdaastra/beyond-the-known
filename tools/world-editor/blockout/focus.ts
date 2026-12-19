// Hand-drawn sections. Each gives Z, west bank X, east bank X and the maximum
// bed depth. The inlet narrows behind a spit before meeting the wading apron.
type Section = readonly [number, number, number, number];
const coast: readonly Section[] = [
  [-118, -84, -76, 0],
  [-106, -110, -42, 8],
  [-90, -116, -32, 16],
  [-74, -112, -18, 26],
  [-64, -116, -32, 28],
  [-50, -118, -34, 29],
  [-32, -116, -22, 31],
  [-16, -112, -20, 27],
  [0, -118, -26, 23],
  [12, -120, -36, 19],
  [26, -110, -40, 14],
  [38, -102, -50, 10],
  [48, -98, -46, 6],
  [56, -90, -46, 3.2],
  [62, -84, -60, 2],
  [68, -74, -66, 0],
];

function ramp(from: number, to: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

function sea(x: number, z: number, ground: number) {
  for (let i = 1; i < coast.length; i++) {
    const a = coast[i - 1],
      b = coast[i];
    if (!a || !b || z < a[0] || z > b[0]) continue;
    const t = (z - a[0]) / (b[0] - a[0]);
    const lerp = (k: 1 | 2 | 3) => a[k] + t * (b[k] - a[k]);
    const distance = Math.min(x - lerp(1), lerp(2) - x);
    const width = x < -80 ? 12 : 4;
    if (distance < -width) return ground;
    // A narrow beach, a broad shelf at snorkelling depth and two drops.
    const depth = lerp(3);
    const profile =
      0.32 * distance +
      4 * ramp(9, 15, distance) +
      9 * ramp(20, 28, distance) +
      6 * ramp(30, 38, distance);
    const bottom = -Math.min(depth, profile);
    return Math.min(ground, bottom + (ground - bottom) * ramp(0, -width, distance));
  }
  return ground;
}

// Tilt each outcrop in plan and taper the crown across a steep shoulder.
export function spur(x: number, z: number, rx: number, rz: number, lean: number) {
  const d = Math.hypot((x + lean * z) / rx, z / rz);
  return (1 - ramp(0.28, 1, d)) * (1 - Math.min(d, 1) * 0.42);
}

function reef(x: number, z: number, bed: number) {
  // The exposed end provides a bearing from the beach. Keep the gaps clear
  // between the three survey pads, with a free ascent above each one.
  const ribs =
    33 * spur(x + 64, z + 18, 6, 14, -0.35) +
    6 * spur(x + 40, z + 8, 4, 9, -0.35) +
    10 * spur(x + 64, z + 4, 5, 10, -0.35) +
    8 * spur(x + 76, z + 46, 6, 10, -0.35);
  const islets = 35 * spur(x + 104, z + 68, 9, 17, -0.5) + 32 * spur(x + 100, z + 36, 9, 15, 0.45);
  const pad = (y: number, target: number, d: number, inner: number, outer: number) =>
    target + (y - target) * ramp(inner, outer, d);
  // Alternate the lips across the descent. Each bank catches light above
  // the channel floor and leaves the opposing side open to deeper water.
  const first = pad(bed + ribs + islets, -11.75, Math.hypot(x + 58, z + 24), 2.25, 5.75);
  const middle = pad(first, -14, Math.hypot(x + 56, z + 34), 2.5, 6);
  const last = pad(middle, -16.5, Math.hypot(x + 68, z + 34), 2.5, 6);
  const deep = pad(last, -20, Math.hypot(x + 68, z + 44), 4, 13);
  const saddle = pad(deep, -10, Math.hypot(x + 46, z + 14), 4, 12);
  const flank = pad(saddle, -11.5, Math.hypot(x + 50, z + 22), 2, 6);
  // Preserve the old cross-water sightlines and the existing survey point.
  return pad(flank, -7, Math.hypot(x + 48, z + 32), 1, 9);
}

export function focusHeight(x: number, z: number, ground: number) {
  // Let the low western skyline break between two offshore stacks.
  const west = ramp(-90, -124, x) * ramp(-126, -100, z) * ramp(76, 36, z);
  const cove = 3.2 * spur(x + 14, z - 60, 23, 14, 0.3);
  const bed = sea(x, z, ground * (1 - 0.94 * west) - cove);
  if (x < -16 && z < 10) {
    const channel = 1.25 * spur(x + 30, z + 16, 7, 6, 0);
    const floor = reef(x, z, bed - channel);
    // A broad submerged pass. Keep both banks and the eastern outlook intact.
    const shoulder = ramp(-108, -88, x) * ramp(-16, -32, x);
    const cut = -12 - 6 * ramp(28, 0, Math.abs(x + 60));
    return floor + (Math.min(cut, floor) - floor) * shoulder * ramp(-94, -124, z);
  }
  // The gap lines up with the saddle on foot, then opens towards the fork.
  const left = 10 * spur(x + 32, z - 30, 5, 7, -0.34) + 6 * spur(x + 36, z - 28, 5, 7, -0.34);
  const right = 15 * spur(x - 32, z - 50, 6, 10, -0.34) + 10 * spur(x - 38, z - 50, 5, 7, -0.34);
  return bed + left + right;
}

import { clamp, mix, noise, smooth } from '../noise';

/**
 * The bed of the deep water. It has sagged slowly towards three long hollows, so the shelf goes down
 * into them by slopes that somebody can follow with a lamp, as low as the second suit goes. What is
 * deeper lies under rock: the bed has torn along the middle, and `rifts.ts` says where.
 */

const { abs, hypot, max, min } = Math;

type Bend = readonly [x: number, z: number, half: number, bed: number];

/** The middle of the deep water: how far it is from there to where the shelf ends, and its bed there. */
export const hollows: readonly (readonly Bend[])[] = [
  // North of the old works, and away to the north-east.
  [
    [-452, -452, 62, -84],
    [-352, -388, 84, -98],
    [-262, -402, 118, -112],
    [-164, -384, 116, -122],
    [-74, -404, 142, -126],
    [28, -412, 146, -130],
    [112, -486, 150, -128],
    [156, -590, 132, -118],
    [112, -712, 124, -108],
    [96, -860, 110, -100],
  ],
  // Off that to the west, and round the far side of the sea cliffs.
  [
    [-452, -452, 62, -84],
    [-566, -392, 104, -92],
    [-640, -286, 112, -98],
    [-618, -168, 96, -98],
    [-566, -66, 82, -88],
    [-604, 46, 90, -96],
    [-664, 150, 96, -100],
    [-618, 258, 74, -86],
    [-566, 330, 40, -58],
  ],
  // Behind the drowned mountain, back into the first.
  [
    [-262, -402, 96, -112],
    [-328, -520, 92, -98],
    [-262, -634, 100, -88],
    [-128, -704, 92, -84],
    [20, -690, 96, -92],
    [112, -712, 104, -108],
  ],
  // A deep by itself, between the city and the broken coast.
  [
    [214, 478, 66, -84],
    [276, 514, 92, -92],
    [326, 594, 98, -98],
    [292, 690, 84, -94],
    [320, 820, 70, -88],
  ],
  // Two gorges in the sea bed that lead up out of the deep, almost to land.
  [
    [-618, 258, 74, -86],
    [-528, 262, 50, -70],
    [-446, 300, 30, -44],
    [-402, 356, 9, -24],
  ],
  [
    [112, -486, 110, -128],
    [214, -452, 72, -100],
    [282, -412, 48, -68],
    [336, -372, 24, -44],
    [372, -354, 7, -35],
  ],
  // The narrow way into the southern deep from the strait.
  [
    [172, 402, 12, -28],
    [196, 440, 30, -58],
    [214, 478, 66, -84],
  ],
];

/** How far it is from here to the nearest edge of the shelf. Below zero is over the deep. */
function shore(x: number, z: number): number {
  let least = Infinity;
  for (const line of hollows)
    for (let i = 1; i < line.length; i++) {
      const [ax, az, ar] = line[i - 1] ?? [0, 0, 0],
        [bx, bz, br] = line[i] ?? [0, 0, 0];
      const dx = bx - ax,
        dz = bz - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
      least = min(least, hypot(x - ax - t * dx, z - az - t * dz) - mix(ar, br, t));
    }
  return least;
}
/** Metres past the edge of the shelf. */
export const beyond = (x: number, z: number) => -shore(x, z);

/** Where something large has come to rest and lies level: [x, z, metres, its level]. */
const rests: readonly (readonly [x: number, z: number, r: number, level: number])[] = [
  [-156, -444, 30, -81.1],
  [216, 474, 24, -81.2],
];

/** How far past its edge the shelf begins to bend down. Less beside the old works, which stand close to it. */
function shoulder(x: number, z: number): number {
  const works = smooth(z, -350, -285) * smooth(x, -400, -330) * (1 - smooth(x, 130, 230));
  // The mountain in the north keeps its head.
  const top = 1 - smooth(hypot((x + 118) / 1.5, z + 576), 60, 110);
  return mix(44 + 14 * noise(x / 150, 51, z / 150), 5, max(works, top));
}

/** The bed of the deep, where `shelf` is what the sea bed would be without it. */
export function deepen(x: number, z: number, shelf: number): number {
  if (shore(x, z) > 74) return shelf;
  const over = shoulder(x, z);
  // Broad spurs with bays between them, and nothing smaller.
  const bend = 1 + 0.17 * noise(x / 104, 52, z / 104) + 0.07 * noise(x / 47, 53, z / 47);
  let y = shelf;
  for (const line of hollows)
    for (let i = 1; i < line.length; i++) {
      const [ax, az, ar, ay] = line[i - 1] ?? [0, 0, 0, 0],
        [bx, bz, br, by] = line[i] ?? [0, 0, 0, 0];
      const [dx, dz] = [bx - ax, bz - az];
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
      const reach = mix(ar, br, t) + over * min(1, mix(ar, br, t) / 50);
      const off = (hypot(x - ax - t * dx, z - az - t * dz) / reach) * bend;
      if (off >= 1) continue;
      const bed = mix(ay, by, smooth(t, 0, 1));
      // Steepest half way, level at the bottom, and it leaves the shelf without an edge.
      const own = bed + (shelf - bed) * smooth(off, 0.1, 1);
      // Where two stretches meet there is no crease between them.
      const h = max(12 - abs(y - own), 0) / 12;
      y = min(y, own) - h * h * 3 * smooth(shelf - max(y, own), 0, 24);
    }
  if (y >= shelf) return shelf;
  const down = smooth(shelf - y, 4, 40);
  // Long low swells of silt, and nothing on the way that has an edge.
  y += down * (3.6 * noise(x / 71, 54, z / 71) + 1.3 * noise(x / 27, 55, z / 27));
  for (const [rx, rz, r, level] of rests) {
    const off = hypot(x - rx, z - rz);
    if (off < r + 46) y = mix(level, y, smooth(off, r - 6, r + 46));
  }
  return y;
}

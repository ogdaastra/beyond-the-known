import { clamp, mix, noise, roll, rough, smooth } from '../noise';
import { sunk, sunken } from './sunk';

/**
 * Open ground past the first three regions. Nothing here runs straight and nothing stands apart:
 * deep water winds in from the north, round the west and up again in the south-east, broken red
 * rock carries the first region's southern hills down to a cleft, and both come up to the old shores.
 * What once stood further out has sunk, and is written in `sunk.ts`.
 */

const { abs, atan2, cos, floor, hypot, max, min, sin, sqrt } = Math;

type Bend = readonly [x: number, z: number, half: number];

/** The middle of the deep water, with how far it is from there to the brink. */
export const trenches: readonly (readonly Bend[])[] = [
  // North of the old works, and away to the north-east.
  [
    [-452, -452, 62],
    [-352, -372, 80],
    [-262, -402, 118],
    [-164, -374, 112],
    [-74, -404, 142],
    [28, -412, 146],
    [112, -486, 150],
    [156, -590, 132],
    [112, -712, 124],
    [96, -860, 110],
  ],
  // Off that to the west, and round the far side of the sea cliffs.
  [
    [-452, -452, 62],
    [-566, -392, 104],
    [-640, -286, 112],
    [-618, -168, 96],
    [-566, -66, 82],
    [-604, 46, 90],
    [-664, 150, 96],
    [-618, 258, 74],
    [-566, 330, 40],
  ],
  // Behind the drowned mountain, back into the first.
  [
    [-262, -402, 96],
    [-328, -520, 92],
    [-262, -634, 100],
    [-128, -704, 92],
    [20, -690, 96],
    [112, -712, 104],
  ],
  // A deep by itself, between the city and the broken coast.
  [
    [214, 478, 66],
    [276, 512, 92],
    [326, 594, 98],
    [292, 690, 84],
    [320, 820, 70],
  ],
  // Two gorges in the sea bed that lead up out of the deep, almost to land.
  [
    [-618, 258, 74],
    [-528, 262, 50],
    [-446, 300, 30],
    [-402, 356, 9],
  ],
  [
    [112, -486, 110],
    [214, -452, 72],
    [282, -412, 48],
    [336, -372, 24],
    [372, -354, 7],
  ],
  // The narrow way into the southern deep from the strait.
  [
    [172, 402, 12],
    [196, 440, 30],
    [214, 478, 66],
  ],
];

/** How far it is from here to the nearest brink. Below zero is over the deep. */
function shore(x: number, z: number): number {
  let least = Infinity;
  for (const line of trenches)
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
const wind = (x: number, z: number, n: number) =>
  17 * noise(x / 83, n, z / 83) +
  9 * noise(x / 34, n + 1, z / 34) +
  3 * noise(x / 13, n + 2, z / 13);
/** Metres past the brink of the deep, before its edge is broken up. */
export const beyond = (x: number, z: number) => -shore(x, z);

/** Ledges on the way down. Each has an edge of its own, so they narrow, widen and run out. */
export const ledges = [
  { level: -81, at: 0, over: 8, n: 51 },
  { level: -160, at: 38, over: 9, n: 54 },
  { level: -244, at: 66, over: 9, n: 57 },
  { level: -318, at: 92, over: 10, n: 60 },
] as const;

/** Rock that comes up out of the deep from its floor: [x, z, radius at the top, level, lean]. */
export const mounts: readonly (readonly [number, number, number, number, number])[] = [
  // The drowned mountain, with a dip in its top like a saucer.
  [-104, -574, 40, -34, 0.3],
  [-70, -548, 22, -20, 0.27],
  [-146, -598, 20, -46, 0.4],
  // Lower ones, that only a vessel comes near.
  [-420, -388, 14, -118, 0.3],
  [-596, -250, 16, -92, 0.3],
  [-640, 60, 13, -128, 0.34],
  [206, -610, 18, -104, 0.3],
  [296, 604, 15, -86, 0.34],
];

/**
 * Where land came out of the sea: [x, z, radius]. The arms and all of the islands have sunk since,
 * but the bed of the sea still rises towards them, and the wall over the cleft is what they grew from.
 */
const mainland: readonly Bend[] = [
  [-350, 440, 66],
  [-262, 468, 92],
  [-150, 484, 96],
  [-34, 474, 98],
  [78, 446, 78],
  // Three arms, with a wide bay between each and the next.
  [-404, 498, 50],
  [-448, 566, 48],
  [-434, 640, 34],
  [-128, 572, 66],
  [-88, 644, 56],
  [-116, 706, 34],
  [98, 540, 52],
  [136, 620, 38],
  [104, 676, 24],
];
const islands: readonly Bend[] = [
  // Off the ends of the arms.
  [-486, 690, 20],
  [-300, 640, 26],
  [-268, 674, 17],
  [20, 700, 22],
  // South-east, past the deep.
  [456, 446, 58],
  [528, 480, 46],
  [472, 546, 50],
  [408, 500, 28],
  [604, 424, 38],
  [566, 592, 46],
  [452, 654, 36],
  [398, 412, 24],
  [652, 516, 24],
  [520, 684, 26],
  [648, 628, 20],
  // North-east, off the strand and under the city's crest.
  [446, -272, 58],
  [528, -318, 52],
  [380, -316, 36],
  [610, -258, 36],
  [474, -398, 36],
  [580, -410, 28],
  [322, -262, 24],
  [660, -336, 26],
  [398, -202, 18],
  [296, -338, 14],
  [520, -212, 20],
];
/**
 * Low green points that break up the old shores: [x, z, radius].
 */
const points: readonly Bend[] = [
  // West of the sea cliffs.
  [-376, 22, 24],
  [-404, 40, 23],
  [-432, 26, 12],
  [-446, 58, 8],
  [-376, 172, 24],
  [-402, 194, 25],
  [-394, 226, 18],
  [-430, 214, 10],
  [-372, 316, 18],
  [-398, 330, 12],
  [-452, 128, 11],
  // East of the gorge, into the strait.
  [152, 284, 22],
  [180, 300, 20],
  [206, 292, 11],
  [150, 352, 20],
  [168, 366, 12],
  [146, -40, 12],
  [148, 190, 9],
];
/** Rocks awash along the sides of the city that face the open sea: [x, z, radius]. */
const skerries: readonly Bend[] = [
  [196, 0, 13],
  [216, -14, 10],
  [262, -4, 12],
  [288, -17, 9],
  [304, -34, 6],
  [394, 158, 12],
  [404, 132, 8],
  [390, 206, 14],
  [408, 226, 8],
  [236, 252, 13],
  [262, 264, 9],
  [322, 250, 15],
  [346, 264, 10],
  [206, 238, 9],
];
const bays = (x: number, z: number) =>
  26 * noise(x / 92, 71, z / 92) + 13 * noise(x / 37, 72, z / 37) + 5 * noise(x / 15, 73, z / 15);
const blobs = (list: readonly Bend[], x: number, z: number) => {
  let least = Infinity;
  for (const [bx, bz, r] of list) {
    const d = hypot(x - bx, z - bz) - r;
    // Neighbours run into each other.
    const k = 34;
    const h = max(k - abs(least - d), 0) / k;
    least = min(least, d) - (least === Infinity ? 0 : h * h * k * 0.25);
  }
  return least;
};
/** Metres from one of the green points, below zero on it. */
export const green = (x: number, z: number) =>
  x > -300 && x < 130 ? Infinity : blobs(points, x, z) + 0.42 * bays(x, z);
/** Turf over low cliffs, with a beach wherever the shore bends in. */
function turf(x: number, z: number, sea: number, out: number, high = 11): number {
  const top =
    high +
    8 * smooth(-out, 4, 26) +
    5 * noise(x / 41, 76, z / 41) +
    1.4 * noise(x / 13, 77, z / 13) +
    0.4 * noise(x / 5, 78, z / 5);
  const cove = smooth(noise(x / 29, 79, z / 29), -0.02, 0.24);
  const cliff = mix(sea, top, smooth(-out, -2, 3));
  const beach = mix(mix(sea, 2.6, smooth(-out, -13, 5)), top, smooth(-out, 4, 20));
  return mix(cliff, beach, cove);
}
const arms = (x: number, z: number) => blobs(mainland, x, z) + bays(x, z);
const isles = (x: number, z: number) => blobs(islands, x, z) + 0.55 * bays(x, z);
/** Metres from the broken country, below zero on it, whether it still stands or has sunk. */
export const coast = (x: number, z: number) => min(arms(x, z), sunken(x, z));

/** Which way the sheets of rock lie, and how big they are. */
const LIE = 0.62;
const LONG = 74,
  SHORT = 43;
const lieC = cos(LIE),
  lieS = sin(LIE);
interface Sheet {
  i: number;
  j: number;
  u: number;
  v: number;
}
const found = { gap: 0, here: { i: 0, j: 0, u: 0, v: 0 }, next: { i: 0, j: 0, u: 0, v: 0 } };
/** The sheet of rock under a point, the nearest other one, and how far it is from there to that. */
function sheet(x: number, z: number): typeof found {
  const wx = x + 9 * noise(x / 41, 81, z / 41),
    wz = z + 9 * noise(x / 41, 82, z / 41);
  const u = (wx * lieC + wz * lieS) / LONG,
    v = (wz * lieC - wx * lieS) / SHORT;
  const a = floor(u),
    b = floor(v);
  let first = 9,
    second = 9;
  for (let i = a - 1; i <= a + 1; i++)
    for (let j = b - 1; j <= b + 1; j++) {
      const du = i + 0.18 + 0.64 * roll(i, j, 21) - u,
        dv = j + 0.18 + 0.64 * roll(i, j, 22) - v;
      const d = du * du + dv * dv;
      if (d >= second) continue;
      // The one that was nearest is written over in its turn.
      if (d < first) [found.here, found.next] = [found.next, found.here];
      const into = d < first ? found.here : found.next;
      second = d < first ? first : d;
      first = min(first, d);
      into.i = i;
      into.j = j;
      into.u = -du * LONG;
      into.v = -dv * SHORT;
    }
  found.gap = (sqrt(second) - sqrt(first)) * SHORT * 0.5;
  return found;
}

/** How far the top of one sheet is above or below the rest, out here. */
const plane = ({ i, j, u, v }: Sheet, main: number): number =>
  (roll(i, j, 23) - 0.42) * mix(16, 25, main) +
  u * (0.1 + 0.16 * roll(i, j, 24)) +
  v * 0.14 * (roll(i, j, 25) - 0.5);

/** The top of the broken land: sheets of rock that slid past each other, all tipped one way. */
function broken(x: number, z: number, inland: number): number {
  const { here, next, gap } = sheet(x, z);
  // High beside the first region's hills, and lower and lower out to sea.
  const main = 1 - smooth(x, 190, 300);
  const base = mix(13, mix(44, 20, smooth(z, 440, 660)), main) + 9 * smooth(inland, 12, 60);
  let top = plane(here, main);
  // In places the edge between two of them has slumped, and it can be walked from one to the other.
  const slump = smooth(noise(x / 33, 86, z / 33), -0.06, 0.16);
  if (slump > 0) {
    const other = plane(next, main);
    const wide = slump * max(2, 0.78 * abs(other - top));
    if (gap < wide) top = mix((top + other) / 2, top, gap / wide);
  }
  let y = base + top;
  y += 0.8 * noise(x / 11, 84, z / 11) + 0.3 * noise(x / 4, 85, z / 4);
  // Some of them have parted, and there is a crack between.
  const { i, j } = here;
  if (gap < 1.4 && roll(i, j, 26) > 0.5) {
    // Its floor goes up and down, so that whoever climbs in can walk out of it again.
    const deep = smooth(noise(x / 26, 87, z / 26), -0.1, 0.34) * (1 - slump);
    y -= (3.5 + 3.5 * roll(i, j, 23)) * deep * (1 - smooth(gap, 0.6, 1.4));
  }
  return max(y, 3.4);
}

/** Metres outside the old survey, with its corners taken off. */
const past = (x: number, z: number) => {
  const u = max(-430 - x, x - 470, 0),
    v = max(-215 - z, z - 330, 0);
  return hypot(u, v);
};
/** The bed of the open sea, where there is nothing else. */
function shelf(x: number, z: number): number {
  const away = smooth(past(x, z) + 60 * noise(x / 130, 90, z / 130), 10, 260);
  let y = -15 - 21 * away + mix(4, 9, away) * noise(x / 151, 91, z / 151);
  y += 4 * noise(x / 58, 92, z / 58);
  // It comes up towards the broken coast.
  y += 11 * away * (1 - smooth(min(arms(x, z), isles(x, z)), 6, 90));
  // A long bank behind the city, with a lane or two through it.
  const bank =
    1 -
    smooth(
      hypot((x - 604) / 0.7, z - 60 - 0.3 * (x - 604)) + 50 * noise(x / 60, 89, z / 60),
      60,
      190,
    );
  y += (13 * away + 4) * bank * smooth(abs(noise(x / 71, 88, z / 71)), 0, 0.3);
  y += 0.8 * rough(x / 19, 93, z / 19) + 0.5 * noise(x / 17, 94, z / 38);
  return min(y, -2.4);
}

/** How much of the older survey still counts here: 1 in its own regions, 0 out in the open. */
export function near(x: number, z: number): number {
  const edge = 46 * noise(x / 97, 95, z / 97) + 17 * noise(x / 39, 96, z / 39);
  const west = smooth(x + edge, -500, -400);
  const south = 1 - smooth(z + 0.2 * edge, 396, 428);
  const east = 1 - smooth(x + edge, 418, 520);
  // The strip of sea east of the works, and off the back of the crest.
  const north = mix(
    1,
    smooth(z + edge + 0.55 * max(0, x - 190), -262, -160),
    smooth(x + edge, 120, 230),
  );
  return west * south * east * north;
}

/** Everything out here, given what the older survey says. */
export function far(x: number, z: number, old: number): number {
  const share = near(x, z);
  const bed = share >= 1 ? old : share <= 0 ? shelf(x, z) : mix(shelf(x, z), old, share);
  let y = bed;
  if (share < 1) {
    const out = arms(x, z);
    if (out < 14) {
      const land = broken(x, z, -out);
      // Sheer in most places, and a beach where the coast bends in.
      const cove = smooth(noise(x / 47, 97, z / 47), 0.12, 0.34);
      const cliff = smooth(-out, -2.5, 2.5);
      const beach = mix(y, 3.6, smooth(-out, -14, 7));
      // Behind a beach the ground goes up no steeper than somebody can walk.
      const up = mix(cliff, clamp((-out - 5) / max(6, 1.5 * (land - 3.6))), cove);
      const low = mix(y, beach, cove);
      // It grows out of the old hills.
      y = mix(y, mix(low, land, up), 1 - share);
    }
  }
  // Rubble has filled the foot of the old hills, up to the level of the broken land behind them.
  const foot =
    smooth(z, 394, 408) *
    (1 - smooth(z, 434, 452)) *
    smooth(x, -334, -312) *
    (1 - smooth(x, 104, 122));
  if (foot > 0) {
    const heap = 40 + 4 * noise(x / 27, 100, z / 27) + 1.5 * noise(x / 9, 101, z / 9);
    y = max(y, mix(-60, heap, foot));
  }
  y = sunk(x, z, bed, y);
  if (x > 180 && x < 430 && z > -60 && z < 290 && y < 3) {
    const rock = blobs(skerries, x, z) + 0.34 * bays(x, z);
    if (rock < 14) y = max(y, turf(x, z, min(y, -4), rock, 1.5));
  }
  const point = green(x, z);
  if (point < 14) y = max(y, turf(x, z, min(y, -4), point));
  const inside = -shore(x, z);
  if (inside > -46) {
    // The old islands by the works stand right at the brink, so nothing is allowed to eat them.
    const held = 1 - smooth(hypot((x + 6) / 1.7, (z + 226) / 1), 26, 58);
    const before = y;
    for (const { level, at, over, n } of ledges) {
      const down0 = inside + wind(x, z, n) - at - 60 * held;
      const down = smooth(down0, 0, over);
      if (down <= 0) continue;
      const bed = level + 3 * noise(x / 33, n, z / 33) + 1.2 * noise(x / 12, n, z / 12);
      if (bed < y) y = mix(y, bed, down);
    }
    if (y < before) {
      const [top] = [mountain(x, z)];
      if (top > y) y = top;
    }
  }
  return y;
}
function mountain(x: number, z: number): number {
  let top = -Infinity;
  for (const [mx, mz, r, level, lean] of mounts) {
    const dx = x - mx,
      dz = z - mz;
    const off = hypot(dx, dz);
    if (off > 190) continue;
    // Ribs run down its sides.
    const rib = 5 * cos(5 * atan2(dz, dx) + mx) + 7 * noise(x / 23, 98, z / 23);
    const out = off - r + rib;
    const drop = max(0, out) / lean;
    const step = 27;
    const part = drop / step - floor(drop / step);
    const shelved = (floor(drop / step) + smooth(part, 0.3, 0.9)) * step;
    const dish = 5 * (1 - smooth(off, 0, r)) * (r > 40 ? 1 : 0.2);
    top = max(top, level - dish - shelved + 1.6 * noise(x / 14, 99, z / 14));
  }
  return top;
}

import { bowls } from '../../../src/world/descent/plan';
import { clamp, mix, noise, smooth } from '../noise';
import { curve } from './sounding-rock';

/**
 * The bed of the sea between the shelf and the deep, from about 28 m down to 75. It used to be a
 * plain and then one smooth slope, like a bowl turned over. Each part of it has worn in a way of its
 * own now:
 *
 * - In the north and north-east the shelf is old sand in level beds. The hard ones stand out as
 *   ledges, all round every spur and up every gully, and the soft ones under them have gone back.
 * - In the west, water ran under the plain once. Where it came out there are short steep valleys with
 *   a cave at the head.
 * - In the south-east the slope is sliding: whole blocks have come away and tipped back, and there is
 *   a trench behind each.
 * - Out on the plains gas has blown holes in the silt, one beside the other along a crack. And where
 *   the silt is thin, the broken edge of a hard bed stands out of it.
 *
 * All of it is told as metres more or less than the ground that was there, so it runs out into that
 * at its ends and never stands apart from it.
 */

const { abs, exp, hypot, max, min } = Math;

/** Along the middle of a valley or a spur: half its width, and metres down (or up) in the middle. */
type Knot = readonly [x: number, z: number, half: number, much: number];
interface Line {
  readonly box: readonly [number, number, number, number];
  readonly points: readonly (readonly number[])[];
  /** The part of the width that is level, 0 to 1. */
  readonly flat: number;
  readonly seed: number;
}
function line(knots: readonly Knot[], flat = 0.25): Line {
  const points = curve(
    knots.map(([x, z, half, much]) => [x, 0, z, half, much]),
    4,
  );
  const wide = max(...knots.map(([, , half]) => half)) * 1.4 + 8;
  const xs = knots.map(([x]) => x),
    zs = knots.map(([, z]) => z);
  return {
    box: [min(...xs) - wide, min(...zs) - wide, max(...xs) + wide, max(...zs) + wide],
    points,
    flat,
    seed: Math.round(abs((xs[0] ?? 0) * 7 + (zs[0] ?? 0))),
  };
}
/** How far out from the middle of one of them a point is, 1 at its edge, and how much it has there. */
function across({ box, points, seed }: Line, x: number, z: number): readonly [number, number] {
  if (x < box[0] || z < box[1] || x > box[2] || z > box[3]) return FAR;
  // The sides stray, and not by the same on both.
  const u = x + 5 * noise(x / 31, seed, z / 31) + 1.8 * noise(x / 11, seed + 1, z / 11),
    v = z + 5 * noise(x / 31, seed + 2, z / 31) + 1.8 * noise(x / 11, seed + 3, z / 11);
  let [least, much] = [Infinity, 0];
  for (let i = 1; i < points.length; i++) {
    const [ax = 0, , az = 0, ar = 0, am = 0] = points[i - 1] ?? [];
    const [bx = 0, , bz = 0, br = 0, bm = 0] = points[i] ?? [];
    const [dx, dz] = [bx - ax, bz - az];
    const t = clamp(((u - ax) * dx + (v - az) * dz) / (dx * dx + dz * dz || 1));
    const off = hypot(u - ax - t * dx, v - az - t * dz) / mix(ar, br, t);
    if (off < least) [least, much] = [off, mix(am, bm, t)];
  }
  return [least, much];
}
const FAR = [Infinity, 0] as const;
/** Metres that one of them has at a point. */
function amount(each: Line, x: number, z: number): number {
  const [out, much] = across(each, x, z);
  return out > 1.15 ? 0 : much * (1 - smooth(out, each.flat, 1.15));
}

/** Where sand runs off the shelf, or water once did. */
const valleys: readonly Line[] = [
  // ---- North of the old works, west of them ----
  line([
    [-256, -218, 6, 0],
    [-248, -232, 10, 6],
    [-241, -249, 13, 12],
    [-247, -268, 15, 13],
    [-238, -290, 17, 7],
    [-232, -306, 16, 0],
  ]),
  // One with two heads.
  line([
    [-138, -240, 6, 0],
    [-144, -252, 8, 7],
    [-153, -264, 10, 10],
    [-170, -277, 14, 11],
    [-180, -292, 16, 5],
    [-186, -306, 15, 0],
  ]),
  line([
    [-188, -243, 5, 0],
    [-188, -254, 8, 6],
    [-181, -267, 10, 10],
    [-172, -278, 13, 11],
  ]),
  // ---- East of them, under the dunes ----
  line([
    [140, -230, 6, 0],
    [149, -244, 10, 7],
    [159, -255, 12, 9],
    [168, -266, 14, 4],
    [177, -280, 14, 0],
  ]),
  line([
    [230, -226, 6, 0],
    [219, -238, 10, 7],
    [209, -250, 12, 8],
    [203, -262, 13, 4],
    [198, -276, 13, 0],
  ]),
  // ---- In the north-west, off the tables ----
  line([
    [-352, -290, 6, 0],
    [-358, -304, 10, 8],
    [-364, -321, 13, 12],
    [-366, -338, 14, 8],
    [-370, -356, 14, 0],
  ]),
  // ---- Down the west: short, and as steep at the head as at the sides ----
  line(
    [
      [-490, -170, 11, 0],
      [-499, -173, 14, 10],
      [-512, -179, 16, 14],
      [-526, -190, 17, 9],
      [-540, -204, 17, 0],
    ],
    0.4,
  ),
  line(
    [
      [-478, 46, 10, 0],
      [-487, 42, 13, 9],
      [-502, 37, 16, 14],
      [-518, 34, 18, 9],
      [-536, 32, 18, 0],
    ],
    0.4,
  ),
  line(
    [
      [-490, 16, 7, 0],
      [-495, 22, 9, 7],
      [-503, 31, 12, 11],
    ],
    0.4,
  ),
  line(
    [
      [-526, 124, 10, 0],
      [-535, 127, 13, 9],
      [-548, 130, 15, 13],
      [-564, 133, 16, 8],
      [-580, 136, 16, 0],
    ],
    0.4,
  ),
  line(
    [
      [-440, 240, 8, 0],
      [-451, 246, 12, 8],
      [-465, 256, 14, 12],
      [-480, 266, 15, 9],
      [-496, 274, 13, 0],
    ],
    0.35,
  ),
  // ---- The bed of a river in the north-east, from before the sea came in ----
  line(
    [
      [452, -640, 12, 0],
      [442, -612, 15, 6],
      [452, -580, 16, 9],
      [446, -548, 17, 10],
      [458, -520, 18, 10],
      [446, -490, 18, 11],
      [420, -476, 17, 11],
      [394, -466, 17, 11],
      [384, -444, 18, 12],
      [364, -428, 18, 11],
      [342, -432, 19, 7],
      [318, -440, 20, 0],
    ],
    0.5,
  ),
];

/** What was left standing between them. */
const spurs: readonly Line[] = [
  line([
    [-214, -232, 13, 0],
    [-213, -250, 17, 6],
    [-211, -268, 18, 10],
    [-213, -286, 17, 5],
    [-214, -302, 15, 0],
  ]),
  line([
    [-272, -234, 12, 0],
    [-275, -254, 16, 6],
    [-277, -272, 15, 6],
    [-280, -290, 13, 0],
  ]),
  line([
    [186, -224, 12, 0],
    [186, -240, 16, 7],
    [184, -256, 16, 10],
    [186, -272, 13, 0],
  ]),
  line([
    [-338, -300, 9, 0],
    [-342, -316, 12, 5],
    [-346, -334, 12, 4],
    [-350, -350, 10, 0],
  ]),
  line([
    [-388, -296, 11, 0],
    [-392, -314, 15, 7],
    [-394, -332, 14, 5],
    [-396, -350, 12, 0],
  ]),
  // Blocks in the south-east that came away, each with its long side along the slope.
  line(
    [
      [206, 431, 6, 0],
      [222, 429, 10, 11],
      [246, 432, 11, 13],
      [268, 435, 10, 9],
      [284, 438, 6, 0],
    ],
    0.45,
  ),
  line(
    [
      [367, 446, 6, 0],
      [375, 460, 10, 9],
      [381, 480, 11, 11],
      [389, 497, 10, 8],
      [396, 510, 6, 0],
    ],
    0.45,
  ),
  line(
    [
      [404, 546, 6, 0],
      [411, 560, 10, 9],
      [413, 580, 11, 10],
      [411, 600, 10, 8],
      [406, 614, 6, 0],
    ],
    0.45,
  ),
];
/** The trenches behind those. */
const trenches: readonly Line[] = [
  line(
    [
      [208, 418, 6, 0],
      [224, 416, 8, 7],
      [246, 418, 8, 9],
      [270, 421, 8, 6],
      [286, 426, 6, 0],
    ],
    0.4,
  ),
  line(
    [
      [379, 441, 6, 0],
      [388, 456, 8, 7],
      [394, 477, 8, 10],
      [402, 494, 8, 7],
      [408, 507, 6, 0],
    ],
    0.4,
  ),
  line(
    [
      [416, 541, 6, 0],
      [424, 557, 8, 7],
      [426, 580, 8, 9],
      [424, 602, 8, 6],
      [418, 616, 6, 0],
    ],
    0.4,
  ),
];

/** Holes that gas has blown in the silt, or that the ground has fallen into: middle, half as wide, deep. */
const holes: readonly (readonly [x: number, z: number, r: number, deep: number])[] = [
  // Out on the plain in the north-west, along one crack.
  [-552, -540, 16, 7],
  [-524, -528, 21, 10],
  [-500, -541, 14, 6],
  // Over the first cave under the shelf there.
  [-361, -268, 13, 9],
  // Over what comes out at the heads of the valleys in the west.
  [-468, -160, 11, 8],
  [-508, 116, 10, 9],
  // In the south-west.
  [-668, 520, 21, 10],
  [-640, 538, 15, 7],
  // Where the old river lost its water to the gorge, further west.
  [352, -478, 14, 11],
  // And far out in the east.
  [700, 352, 19, 9],
  [738, 384, 15, 7],
];

/**
 * Hard beds that stand out of the plains. All of them lean the same way, down to the north-west, so
 * each has its broken edge in the south-east and a long back behind it. With that edge on the right:
 * the line that it runs along, and metres that it stands up.
 */
const banks: readonly Line[] = [
  line([
    [-716, 508, 26, 0],
    [-702, 491, 26, 6],
    [-684, 478, 26, 8.5],
    [-664, 468, 26, 8],
    [-646, 451, 26, 0],
  ]),
  line([
    [-586, 541, 22, 0],
    [-568, 526, 22, 5],
    [-548, 517, 22, 6.5],
    [-532, 502, 22, 5],
    [-520, 488, 22, 0],
  ]),
  line([
    [682, -42, 24, 0],
    [693, -61, 24, 6],
    [705, -80, 24, 8.5],
    [720, -94, 24, 7.5],
    [738, -114, 24, 0],
  ]),
  line([
    [556, -572, 22, 0],
    [570, -585, 22, 5],
    [586, -594, 22, 6.5],
    [597, -609, 22, 4.5],
    [610, -624, 22, 0],
  ]),
];
/** Metres out from the broken edge of such a bed, less than nothing on its back, and how high it is. */
function edge(x: number, z: number): readonly [out: number, high: number, long: number] {
  let found: readonly [number, number, number] = [Infinity, 0, 1];
  for (const { box, points, seed } of banks) {
    if (x < box[0] || z < box[1] || x > box[2] || z > box[3]) continue;
    const u = x + 5 * noise(x / 29, seed, z / 29) + 2 * noise(x / 10, seed + 1, z / 10),
      v = z + 5 * noise(x / 29, seed + 2, z / 29) + 2 * noise(x / 10, seed + 3, z / 10);
    let least = Infinity;
    for (let i = 1; i < points.length; i++) {
      const [ax = 0, , az = 0, ar = 0, am = 0] = points[i - 1] ?? [];
      const [bx = 0, , bz = 0, br = 0, bm = 0] = points[i] ?? [];
      const [dx, dz] = [bx - ax, bz - az];
      const t = clamp(((u - ax) * dx + (v - az) * dz) / (dx * dx + dz * dz || 1));
      const [ox, oz] = [u - ax - t * dx, v - az - t * dz];
      const off = hypot(ox, oz);
      if (off >= least) continue;
      least = off;
      if (off < abs(found[0]))
        found = [oz * dx - ox * dz > 0 ? off : -off, mix(am, bm, t), mix(ar, br, t)];
    }
  }
  return found;
}
/** The plain with those in it, as metres more. The water turns at the foot of each, and digs there. */
function bank(x: number, z: number): number {
  const [out, high, long] = edge(x, z);
  if (high <= 0 || out > 16 || out < -long) return 0;
  const body = (1 - smooth(out, -1.4, 1.6)) * (1 - smooth(-out, 3, long));
  return high * (body - 0.2 * exp(-(((out - 5.5) / 3.6) ** 2)));
}
/** How much of the ground at a point is such a bed and not silt, 0 to 1. */
function bankRock(x: number, z: number): number {
  const [out, high] = edge(x, z);
  if (high <= 0) return 0;
  return smooth(high, 1, 3.5) * (1 - smooth(out, 3, 7)) * (1 - smooth(-out, 6, 16));
}

/**
 * The hard beds of the shelf, by the level of the top of each. No two are as thick as each other,
 * and what is under one of them is soft down to the next.
 */
const tops = [-23, -32.5, -37, -49, -54, -64.5, -70, -79] as const;
/** How far the beds lean, so that a ledge goes slowly down along a slope. */
export const lean = (x: number, z: number) =>
  0.022 * x + 0.03 * z + 6.5 + 1.8 * noise(x / 83, 401, z / 83);

/** How much of the slope is bare rock here, and not under silt that has slid over it: 0 to 1. */
const bare: readonly (readonly [x: number, z: number, r: number, share: number])[] = [
  [-222, -262, 62, 1],
  [-150, -262, 48, 1],
  [-104, -268, 34, 0.7],
  [150, -262, 46, 0.9],
  [205, -262, 58, 1],
  [252, -300, 44, 0.8],
  [-362, -318, 56, 1],
  [-292, -286, 40, 0.8],
  [-420, -330, 46, 0.6],
  [330, -420, 74, 1],
  [410, -470, 70, 0.7],
  [440, -560, 60, 0.6],
  [300, -356, 46, 0.8],
];
function bareness(x: number, z: number): number {
  let most = 0;
  for (const [bx, bz, r, share] of bare) {
    const off = hypot(x - bx, z - bz) + 14 * noise(x / 37, 402, z / 37);
    if (off < r + 14) most = max(most, share * (1 - smooth(off, r - 14, r + 14)));
  }
  if (most <= 0) return 0;
  // In places a tongue of silt has come down over all of them.
  return most * (1 - 0.92 * smooth(noise(x / 46, 403, z / 46), 0.04, 0.34));
}

/** The same slope, gone down in steps. */
function stepped(x: number, z: number, y: number): number {
  const share = bareness(x, z) * smooth(-y, 25, 31) * (1 - smooth(-y, 70, 78));
  if (share <= 0) return y;
  const off = lean(x, z);
  const level = y - off;
  let i = 0;
  while (i < tops.length - 1 && level < (tops[i + 1] ?? 0)) i++;
  const [top, foot] = [tops[i] ?? 0, tops[i + 1]];
  if (foot === undefined || level > top) return y;
  const t = (top - level) / (top - foot);
  // Down over the edge of the bed, and then out over what has crumbled off it to the next.
  const fall = 0.76 * smooth(t, 0, 0.26) + 0.24 * clamp((t - 0.13) / 0.87);
  return mix(y, top - fall * (top - foot) + off, share);
}

/**
 * The sea stood here for a long time once, and cut a level bench into the west with a low cliff behind
 * it. Along the coast as it was then: how much of the bench is left there, 0 to 1.
 */
const shore: readonly (readonly [z: number, share: number])[] = [
  [-150, 0],
  [-136, 0.7],
  [-112, 1],
  [-88, 0.9],
  [-72, 0.35],
  [-58, 0.9],
  [-30, 1],
  [-14, 0.55],
  [-2, 0],
  [66, 0],
  [84, 0.8],
  [100, 0.6],
  [112, 0],
  [152, 0],
  [168, 0.9],
  [190, 1],
  [206, 0.4],
  [222, 0.8],
  [236, 0],
];
/** The level of the bench at its back. */
export const SHORE = -49;
function benched(x: number, z: number): number {
  if (x > -430 || x < -600) return 0;
  for (let i = 1; i < shore.length; i++) {
    const [a, from] = shore[i - 1] ?? [0, 0];
    const [b, to] = shore[i] ?? [0, 0];
    if (z >= a && z <= b) return mix(from, to, smooth(z, a, b));
  }
  return 0;
}
function notched(x: number, z: number, y: number): number {
  if (y > -36 || y < -58) return y;
  const share = benched(x, z);
  if (share <= 0) return y;
  // The cliff was undercut and fell back further in some places than in others.
  const top = SHORE - 2.5 + 11.5 * share + 1.6 * share * noise(x / 23, 404, z / 23);
  const bench = SHORE - 0.13 * (top - y) + 0.7 * noise(x / 13, 405, z / 13);
  const to = mix(y, min(y, bench), smooth(top - y, 0, 2.6));
  // Its outer edge is worn off.
  return to > y - 0.01 ? y : mix(to, y, smooth(-y, 50, 57) * 0.5);
}

/** Things that stand on the slope already, and metres round each where it stays as it was. */
const kept: readonly (readonly [x: number, z: number, r: number])[] = [
  ...bowls.map(({ x, z }) => [x, z, 5] as const),
];
function free(x: number, z: number): number {
  let least = 1;
  for (const [kx, kz, r] of kept) {
    const off = hypot(x - kx, z - kz);
    if (off < r + 9) least = min(least, smooth(off, r, r + 9));
  }
  return least;
}

/** The sea bed with all of that in it, where `y` is what it would be without. */
export function worn(x: number, z: number, y: number): number {
  if (y > -14 || y < -92) return y;
  let to = y;
  for (const each of spurs) to += amount(each, x, z);
  to += bank(x, z);
  let down = 0;
  for (const each of valleys) down = max(down, amount(each, x, z));
  for (const each of trenches) down = max(down, amount(each, x, z));
  to -= down;
  for (const [hx, hz, r, deep] of holes) {
    const off = hypot(x - hx, z - hz);
    if (off > 1.7 * r) continue;
    const out = off / (r * (1 + 0.24 * noise(x / 13, hx, z / 13) + 0.1 * noise(x / 5, hz, z / 5)));
    // What was blown out lies round the edge.
    to += 0.9 * exp(-(((out - 1.12) / 0.2) ** 2)) - deep * (1 - smooth(out, 0.4, 1.05));
  }
  return mix(y, stepped(x, z, notched(x, z, to)), free(x, z));
}

/** How much of a cliff there is here that has ledges of its own, 0 to 1. */
export function open(x: number, z: number): number {
  return max(bareness(x, z), benched(x, z), bankRock(x, z));
}
/** Metres that such a cliff is worn back at a level, given what it would be anywhere else. */
export function eaten(x: number, y: number, z: number, usual: number): number {
  const ledge = bareness(x, z),
    old = benched(x, z);
  const share = max(ledge, old);
  // The beds that stand out of the plains are thin, and hard all through.
  if (share <= 0 || y > -20) return usual * (1 - 0.75 * bankRock(x, z));
  let deep = 0;
  if (ledge > 0) {
    // Right under the hard bed it is soft, and the sea has gone in there, here deeper and there less.
    const level = y - lean(x, z);
    for (const top of tops) {
      const under = top - level;
      if (under < 1.9 || under > 7) continue;
      const far = 2.1 + 2.9 * noise(x / 19, top, z / 19);
      deep = max(deep, ledge * far * smooth(under, 1.9, 3.5) * (1 - smooth(under, 4, 6.9)));
    }
  }
  if (old > 0) {
    // The waves went in at the foot of the cliff.
    const up = y - SHORE;
    const far = 2.6 + 2.2 * noise(x / 17, 406, z / 17);
    deep = max(deep, old * far * smooth(up, -1.5, 0.4) * (1 - smooth(up, 1.6, 4.6)));
  }
  return mix(usual, max(0, deep), min(1, 1.6 * share));
}

/** What the rock is that a valley, a block or a hole has been worn into here, and how much of it is. */
export function rockAt(x: number, z: number): readonly [of: 'sand' | 'water' | 'blocks', number] {
  const touches = (list: readonly Line[]) => {
    let most = 0;
    for (const each of list) most = max(most, 1 - smooth(across(each, x, z)[0], 1.1, 1.38));
    return most;
  };
  const slid = max(touches(trenches), touches(spurs.filter(({ flat }) => flat > 0.4)));
  const west = x < -430 && z > -240 && z < 300;
  let own = max(bareness(x, z), touches(valleys), touches(spurs), bankRock(x, z));
  if (west) own = max(own, benched(x, z));
  for (const [hx, hz, r] of holes) own = max(own, 1 - smooth(hypot(x - hx, z - hz) / r, 1.3, 1.7));
  return slid > 0 && slid >= own - 0.01 ? ['blocks', slid] : [west ? 'water' : 'sand', own];
}

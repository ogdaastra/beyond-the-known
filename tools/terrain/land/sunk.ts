import { clamp, mix, noise, smooth } from '../noise';
import type { P2 } from '../shapes';

/**
 * Shallows where the far land used to stand. Each has one reason for its shape, and nothing else:
 *
 * - South of the cleft the rock has slid off towards the open sea in four great steps. Each step tipped
 *   back as it went, so its outer edge stands highest and sand lies along the foot of the one before.
 * - In the south-east the sea has planed off a dome of bent beds. The hard ones are left as low rings
 *   with sand between them, and the middle has fallen in.
 * - In the north-east a bank of sand drains into the head of a gorge, by valleys that join on the way.
 */

const { abs, atan2, cos, hypot, max, min, sin } = Math;

type Knot = readonly [at: number, value: number];

/** A smooth line through points that are listed from the least to the most. */
function along(knots: readonly Knot[], at: number): number {
  let [a, from] = knots[0] ?? [0, 0];
  if (at <= a) return from;
  for (const [b, to] of knots) {
    if (at < b) return mix(from, to, smooth(at, a, b));
    [a, from] = [b, to];
  }
  return from;
}
/**
 * Metres to a line of points, each with a level and a width, and what those are beside it. They are
 * taken from the whole line, the nearest of it most, so that they never jump on the inside of a bend.
 */
type Course = readonly (readonly [x: number, z: number, y: number, half: number])[];
const met = { off: 0, y: 0, half: 0 };
function course(line: Course, x: number, z: number): typeof met {
  let [least, all, level, wide] = [Infinity, 0, 0, 0];
  for (let i = 1; i < line.length; i++) {
    const [ax, az, ay, ar] = line[i - 1] ?? [0, 0, 0, 0],
      [bx, bz, by, br] = line[i] ?? [0, 0, 0, 0];
    const [dx, dz] = [bx - ax, bz - az];
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const off = hypot(x - ax - t * dx, z - az - t * dz);
    least = min(least, off);
    const share = 1 / (off + 5) ** 5;
    all += share;
    level += share * mix(ay, by, t);
    wide += share * mix(ar, br, t);
  }
  met.off = least;
  met.y = level / all;
  met.half = wide / all;
  return met;
}

/** The same line, going round its bends instead of over their corners. */
function winding(line: Course): Course {
  const parts = 6;
  return line.flatMap((b, i) => {
    const c = line[i + 1];
    if (!c) return [b];
    const a = line[i - 1] ?? b,
      d = line[i + 2] ?? c;
    return Array.from({ length: parts }, (_, k) => {
      const t = k / parts;
      const at = (n: 0 | 1 | 2 | 3) =>
        b[n] +
        0.5 *
          t *
          (c[n] -
            a[n] +
            t * (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n] + t * (3 * (b[n] - c[n]) + d[n] - a[n])));
      return [at(0), at(1), at(2), at(3)] as const;
    });
  });
}

/** How bare the rock is where a floor was last worked out: 1 where the sea keeps it swept, 0 under sand. */
let swept = 0;

// ---- The south ----------------------------------------------------------------------------------

/** The southern edge of the land that is left: the far wall of the cleft, and its bed past the ends. */
const brink: readonly Knot[] = [
  [-560, 512],
  [-452, 486],
  [-398, 468],
  [-338, 478],
  [-282, 466],
  [-238, 496],
  [-206, 524],
  [-150, 538],
  [-92, 546],
  [-30, 536],
  [30, 532],
  [70, 520],
  [100, 502],
  [140, 512],
  [200, 512],
];
/** Metres south of what is left of the land, below zero on it. */
export const slid = (x: number, z: number): number =>
  z - along(brink, x) - 5 * noise(x / 43, 61, z / 43);

/**
 * The four steps: where each begins and where its edge is, how deep its foot and its edge lie, and
 * from where to where it goes. Not one of them runs the whole way.
 */
const steps = [
  { from: 0, to: 50, foot: -12, edge: -4.6, west: -470, east: 175 },
  { from: 50, to: 116, foot: -16, edge: -8, west: -395, east: 205 },
  { from: 116, to: 158, foot: -20.5, edge: -14, west: -330, east: 95 },
  { from: 158, to: 232, foot: -26, edge: -19.5, west: -225, east: 150 },
] as const;
/** Bays that each edge has broken back in: [x, half as wide, metres]. */
const bitten: readonly (readonly (readonly [x: number, half: number, deep: number])[])[] = [
  [
    [-395, 70, 20],
    [-120, 84, 17],
    [92, 48, 14],
  ],
  [
    [-318, 58, 26],
    [-168, 50, 15],
    [-48, 62, 30],
    [128, 60, 20],
  ],
  [
    [-262, 62, 18],
    [-92, 88, 24],
    [60, 44, 12],
  ],
  [
    [-150, 60, 30],
    [30, 90, 34],
  ],
];
const edgeOfStep = (n: number, x: number): number => {
  let at = (steps[n]?.to ?? 0) + 7 * noise(x / 140, n + 3.5, 0);
  for (const [bx, half, deep] of bitten[n] ?? []) {
    const t = abs(x - bx) / half;
    if (t < 1) at -= deep * (1 - t * t) ** 2;
  }
  return at;
};
/** Where the water of the cleft runs out over the steps. */
const gullies = (
  [
    [
      [-232, 494, -21, 8],
      [-246, 526, -19, 8],
      [-236, 562, -20, 7],
      [-262, 604, -22, 9],
      [-284, 640, -25, 13],
      [-276, 700, -30, 20],
    ],
    [
      [-2, 512, -21, 5],
      [8, 544, -17, 6],
      [-6, 582, -18.5, 6],
      [14, 622, -22, 9],
      [52, 664, -26, 13],
      [66, 740, -32, 22],
    ],
  ] satisfies Course[]
).map(winding);
function slide(x: number, z: number, open: number): number {
  const inland = slid(x, z);
  if (inland < -14 || inland > 290) return open;
  // The whole of it spread as it went, so the steps bow outwards in the middle.
  const u = (x + 130) / 300;
  const down = inland + 26 * u * u;
  let y = open;
  swept = 0;
  for (const [n, { foot, edge, west, east }] of steps.entries()) {
    const a = n ? edgeOfStep(n - 1, x) : 0,
      b = edgeOfStep(n, x);
    if (n && down < a - 10) break;
    // It lies lower and lower towards its ends, until it is one with the bed.
    const here = smooth(x, west - 45, west + 55) * (1 - smooth(x, east - 60, east + 40));
    const tilt = smooth(down, a + 7, b - 6);
    const own = mix(open, mix(foot, edge + 2 * noise(x / 96, n + 8.5, 1), tilt), here);
    y = n ? mix(y, own, smooth(down, a - 7, a + 3)) : own;
    // Sand gathers at the foot of each, and never stays on the edge.
    const clear =
      here * smooth(down, mix(a, b, 0.5), mix(a, b, 0.74)) * (1 - smooth(down, b + 3, b + 12));
    swept = max(swept, clear);
    y = mix(y, open, smooth(down, b - 2, b + (n === steps.length - 1 ? 34 : 11)));
  }
  for (const line of gullies) {
    const { off, y: bed, half } = course(line, x, z);
    const wide = half + 2.5 * noise(x / 31, 63, z / 31);
    if (bed < y && off < wide + 24) {
      const beside = smooth(off, wide * 0.4, wide + 18);
      y = mix(bed, y, beside);
      swept *= beside;
    }
  }
  return y;
}

// ---- The south-east -----------------------------------------------------------------------------

/** The middle of the dome. What hangs in the air over it came from here. */
export const dome = { at: [492, 518] as P2, turn: 0.75, long: 1.2 } as const;
/** Depth from the middle of the dome out, first where the hard beds stand and then where they are worn through. */
const ringed: readonly Knot[] = [
  [0, -13],
  [22, -9],
  [38, -11],
  [54, -16],
  [66, -14],
  [76, -5.2],
  [96, -9.5],
  [118, -17.5],
  [134, -16],
  [146, -8],
  [172, -14],
  [206, -22],
];
const worn: readonly Knot[] = [
  [0, -13],
  [22, -10],
  [54, -14.5],
  [96, -15.2],
  [146, -17.5],
  [206, -22.5],
];
/** Metres from the middle of the dome, as its beds run: crowded where they are steep, in the west, and wide apart where they lie flat. */
export function ring(x: number, z: number): number {
  const [dx, dz] = [x - dome.at[0], z - dome.at[1]];
  const [c, s] = [cos(dome.turn), sin(dome.turn)];
  const [u, v] = [(dx * c + dz * s) / dome.long, dz * c - dx * s];
  const a = atan2(v, u);
  const far = hypot(u, v);
  const bent = 1.32 - 0.24 * cos(a + 0.05) + 0.09 * sin(2 * a + 0.6) + 0.06 * sin(3 * a + 2.1);
  return (
    far * mix(1, bent, smooth(far, 10, 60)) + smooth(far, 25, 90) * 17 * noise(x / 92, 64, z / 92)
  );
}
/** Arcs along which a hard bed still stands: [ring, middle, half as wide], in radians. */
const stands: readonly (readonly [r: number, at: number, half: number])[] = [
  [76, 2.05, 0.95],
  [76, -0.2, 0.8],
  [76, -2.1, 0.62],
  [146, 1.05, 1.0],
  [146, -0.95, 0.72],
  [146, 2.75, 0.5],
];
function rings(x: number, z: number, open: number): number {
  const r = ring(x, z);
  if (r > 212) return open;
  const a = atan2(z - dome.at[1], x - dome.at[0]);
  let hard = 1 - smooth(r, 34, 50);
  for (const [at, middle, half] of stands) {
    const off = abs(atan2(sin(a - middle), cos(a - middle)));
    const beside = 1 - smooth(abs(r - at), 26, 44);
    hard = max(hard, beside * (1 - smooth(off, half - 0.3, half + 0.12)));
  }
  const [sand, rock] = [along(worn, r), along(ringed, r)];
  const y = mix(sand, rock, hard);
  swept = hard * smooth(rock - sand, 0.8, 4) * (1 - smooth(r, 164, 190));
  return mix(y, open, smooth(r, 164, 212));
}

// ---- The north-east -----------------------------------------------------------------------------

/** The bank, by the round patches that it is made of. */
const bank: readonly (readonly [x: number, z: number, r: number])[] = [
  [468, -286, 56],
  [548, -304, 74],
  [502, -374, 42],
  [610, -272, 38],
  [446, -246, 24],
];
/** From the gorge up on to the bank. */
const valleys = (
  [
    [
      [326, -378, -42, 14],
      [362, -360, -36, 13],
      [392, -338, -31, 12],
      [420, -336, -26.5, 11],
      [446, -318, -22.5, 9],
      [474, -320, -19, 8],
      [500, -304, -16, 6],
      [528, -306, -13, 5],
      [556, -286, -10.8, 4],
      [584, -286, -9, 3],
      [606, -272, -7.6, 2],
    ],
    [
      [446, -318, -22.5, 6],
      [462, -340, -18, 5.5],
      [488, -346, -14.5, 5],
      [504, -366, -11, 4],
      [528, -376, -8.6, 3],
      [538, -392, -7.4, 2],
    ],
    [
      [414, -336, -26.5, 6],
      [424, -308, -20.5, 6],
      [446, -290, -16, 5],
      [444, -264, -12, 4],
      [462, -246, -9, 3],
      [462, -228, -7.4, 2],
    ],
    [
      [528, -306, -13, 3],
      [548, -326, -10.6, 3],
      [574, -330, -8.8, 2.6],
      [592, -346, -7.4, 2],
    ],
  ] satisfies Course[]
).map(winding);
/** Metres from the edge of the bank, below zero on it. */
function edgeOf(x: number, z: number): number {
  let least = Infinity;
  for (const [bx, bz, r] of bank) {
    const d = hypot(x - bx, z - bz) - r;
    const h = max(60 - abs(least - d), 0) / 60;
    least = min(least, d) - (least === Infinity ? 0 : h * h * 15);
  }
  return least + 12 * noise(x / 86, 66, z / 86) + 5 * noise(x / 34, 69, z / 34);
}
function sands(x: number, z: number, open: number): number {
  const out = edgeOf(x, z);
  let y = open;
  if (out < 50) {
    // Long low waves that the swell has pushed up, steeper on the side that it runs to.
    const roll = (0.86 * x - 0.51 * z + 16 * noise(x / 97, 67, z / 97)) / 46;
    const part = roll - Math.floor(roll);
    const wave = smooth(part, 0, 0.72) * (1 - smooth(part, 0.76, 1));
    y = -7.6 + 1.5 * wave + 1.6 * noise(x / 120, 68, z / 120) - 2.5 * smooth(out, -40, 0);
    y = mix(y, open, smooth(out, -10, 50));
  }
  let floor = y;
  for (const line of valleys) {
    const { off, y: bed, half } = course(line, x, z);
    if (off > half + 60) continue;
    // Steep where the water has cut into rock near the gorge, and a soft fold further up.
    const lean = mix(0.55, 1.2, smooth(-bed, 14, 28));
    const side = max(0, off - half);
    const own = bed + (lean * side * side) / (side + 9);
    // Where two of them meet there is no corner left between them.
    const h = max(5 - abs(floor - own), 0) / 5;
    floor = min(floor, own) - h * h * 1.25;
  }
  return floor;
}

// ---- All of it ----------------------------------------------------------------------------------

/** A low bank of the same sand far off in the south-west: [x, z, half its length, half its width]. */
const shoal = [-592, 468, 74, 34] as const;

/** Metres past the edge of what sank here, below zero on it. It keeps the red rock of the south. */
export const sunken = (x: number, z: number): number =>
  min(
    max(-slid(x, z) - 6, slid(x, z) - 190, -480 - x, x - 176),
    ring(x, z) - 186,
    // Only the rock that the valleys have cut into shows there.
    edgeOf(x, z) + 4,
  );

/** Nothing outside of these is touched, so that the older sea bed round them stays just as it was. */
const within = (
  x: number,
  z: number,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  soft: number,
): number =>
  smooth(x, x0, x0 + soft) *
  (1 - smooth(x, x1 - soft, x1)) *
  smooth(z, z0, z0 + soft) *
  (1 - smooth(z, z1 - soft, z1));

/** What lies on the floor there. All three go from 0 to 1. */
export interface Lie {
  /** How much of what lies here belongs to what sank. */
  readonly share: number;
  /** Rock that the sea keeps swept. The rest is under sand. */
  readonly bare: number;
  /** Whether the sand is white, ground from shells, or red like the rock that it came from. */
  readonly white: number;
}
const NONE: Lie = { share: 0, bare: 0, white: 0 };
export function lieOf(x: number, z: number): Lie {
  if (x > 270) {
    const north = within(x, z, [270, -460, 700, -170], 24);
    if (north > 0) return { share: north * (1 - smooth(edgeOf(x, z), -4, 44)), bare: 0, white: 1 };
    const south = within(x, z, [370, 370, 720, 730], 24);
    if (south <= 0) return NONE;
    rings(x, z, -30);
    return { share: south * (1 - smooth(ring(x, z), 176, 212)), bare: swept, white: 0 };
  }
  if (z < 440 || x > 230) return NONE;
  const south = slid(x, z);
  const share =
    smooth(south, -2, 8) *
    (1 - smooth(south, 225, 275)) *
    smooth(x, -510, -400) *
    (1 - smooth(x, 170, 226));
  if (share <= 0) return NONE;
  slide(x, z, -30);
  return { share, bare: swept, white: 0 };
}

/** The sea floor where the far land was. `open` is the bed round it, and `old` what stands there now. */
export function sunk(x: number, z: number, open: number, old: number): number {
  if (x > 270) {
    const north = within(x, z, [270, -460, 700, -170], 24);
    if (north > 0) return mix(old, sands(x, z, open), north);
    const south = within(x, z, [370, 370, 720, 730], 24);
    return south > 0 ? mix(old, rings(x, z, open), south) : old;
  }
  if (z < 440 || x > 230) return old;
  // The wall over it is sheer, and rounded off at the foot.
  let y = mix(old, slide(x, z, open), smooth(slid(x, z), -5, 6));
  const [sx, sz, long, wide] = shoal;
  const off = hypot((x - sx) / long, (z - sz + 0.3 * (x - sx)) / wide);
  if (off < 1) y = max(y, mix(-8, open, smooth(off, 0.1, 1)));
  return y;
}

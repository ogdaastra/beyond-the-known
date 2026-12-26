import type { Vec3 } from '../../contracts';
import { old, pick } from '../basin/stone';
import type { Row, Surface } from '../city/laid';
import type { Mason } from '../city/mason';
import { outline, oval, upright } from '../city/upright';
import { fallen, posts, WHOLE, type Post } from './plan';

const { abs, cos, exp, floor, hypot, max, min, PI, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (from: number, to: number, x: number) => {
  const t = max(0, min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Metres of its outline round either end, and along either side. */
const [END, LONG] = [0.5, 1.7];
const HALF = 2 * END + LONG;
/** The eye takes this part of a side to each hand of the middle, before it is drawn to its shape. */
const EYE = 0.15;
const lids = [0.5 - EYE, 0.5 + EYE].map((t) => END + t * LONG);
const half = [...oval(END, LONG, 3, 4), ...lids].sort((a, b) => a - b);
/** How far from its foot the eye begins and ends in one that is this high. */
const eye = (high: number) => [high - 5.5, high - 1.9] as const;

/** Where the courses beside the eye end, as a part of its height. */
const CUTS = [0.22, 0.52, 0.77, 1];

const paints = [0x59636f, 0x65707b, 0x6f7a84, 0x7b858d];

/** A place in a post: along the road, up it, and towards the road. */
type Place = (x: number, y: number, z: number) => Vec3;

/**
 * A stone needle that makes a quarter turn on its way up. At its foot it lies across the road, so that
 * whoever comes along sees its broad side. Further up it looks at the road, and has an eye.
 */
function needle(high: number, turn: number) {
  const [low, top] = eye(high);
  /** Half of the eye's width here, as a part of a side. */
  const open = (y: number) => {
    const t = (y - low) / (top - low);
    if (t < 0 || t > 1) return mix(0.02, EYE, min(1, max(-t, t - 1) * 3));
    return 0.02 + 0.13 * sin(PI * t ** 0.8) ** 0.75;
  };
  const point = (t: number, side: number, nose: number, y: number, out: number): Vec3 => {
    const foot = exp(-max(0, y + 0.2) / 0.75);
    const wide = mix(1.18, 1, ease(1, low, y)) - 0.2 * ease(top - 0.6, high, y) + 0.55 * foot;
    const thick = mix(0.6, 0.42, ease(0, high, y)) + 0.5 * foot;
    // Drawn aside round the eye.
    const q = abs(t - 0.5);
    const g = open(y);
    const own = q < EYE ? (q * g) / EYE : g + ((q - EYE) * (0.5 - g)) / (0.5 - EYE);
    const l = 2 * own * (t < 0.5 ? -1 : 1);
    const [u, v] = [wide * (0.76 * l + 0.24 * nose), thick * side * (1 - 0.42 * l * l)];
    const [nu, nv] = [nose + 0.5 * l * abs(side), side];
    const much = out / (hypot(nu, nv) || 1);
    const a = turn * (PI / 2) * (1 - ease(-0.5, low + 0.4, y));
    const [x, z] = [u + nu * much, v + nv * much];
    return [x * cos(a) - z * sin(a), y, x * sin(a) + z * cos(a)];
  };
  return { point, open, low, top };
}

/** Lays the part of a needle from one height to another. Where it broke, its end is rough. */
function lay(
  { stones, metal, lights }: Masons,
  place: Place,
  { high, turn, from, to, seed, lit }: Part,
) {
  const { point, open, low, top } = needle(high, turn);
  const [whole, begun] = [to === high, from <= 0];
  const rough = (s: number, k: number) => 0.4 * (pick(floor(s / 0.45), seed, k) - 0.5);
  /** The head lies on the slant, and so does a break. */
  const level = (s: number, y: number, along: number) => {
    let up = y;
    const near = ease(to - 0.95, to, y);
    up += near * (whole ? 0.4 * along : -0.75 * along + rough(s, 1));
    if (!begun) up += ease(from + 0.95, from, y) * (-0.6 * along + rough(s, 2));
    return up;
  };
  const face: Surface = (s, y, out) => {
    const around = ((s % (2 * HALF)) + 2 * HALF) % (2 * HALF);
    const { t, side, nose } = outline(around, END, LONG);
    const [x, , z] = point(t, side, nose, y, out);
    return place(x, level(around, y, (2 * t - 1) * 0.8 + 0.2 * nose), z);
  };
  const levels = [-1.7, 0.5, 1.75, 2.75, 3.95, 4.8, 5.9, low];
  levels.push(...CUTS.map((t) => mix(low, top, t)), high - 0.95, high);
  const inside = levels.filter((y) => y > from + 0.5 && y < to - 0.5);
  const all = [from, ...inside, to];
  const courses = all.slice(1).map((next, i): Row => ({ low: all[i] ?? 0, high: next, bends: 1 }));
  const eyed = from < low && to > top;
  const gaps = eyed
    ? [0, HALF].map((on) => ({
        ...{ from: on + (lids[0] ?? 0), to: on + (lids[1] ?? 0) },
        ...{ low, high: top },
      }))
    : [];
  upright(stones, face, {
    ...{ half, rows: courses, gaps, wide: [0.9, 2.3], seed, wear: 0.1 },
    colour: (row, chance) =>
      paints[floor((0.7 * chance + 0.3 * pick(row, seed, 4)) * 4)] ?? old.slate,
    head: (i) => (whole ? 0x7b858d : [0x4d5862, 0x596570][i % 2]) ?? old.slate,
    sole: !begun,
  });
  if (!eyed) return;
  // The eye is lined with metal, and a leaf of light stands in it.
  // It bends where the rows of stones beside it do.
  const bends = [
    low,
    ...CUTS.flatMap((t, i) => [((CUTS[i - 1] ?? 0) + t) / 2, t]).map((t) => mix(low, top, t)),
  ];
  const many = bends.length - 1;
  // From behind the stones on one side over their edge, through, and over the edge on the other.
  const rim = [
    [-1, 0.05, -0.02],
    [-1, 0.045, 0.075],
    [-1, -0.045, 0.06],
    [1, -0.045, 0.06],
    [1, 0.045, 0.075],
    [1, 0.05, -0.02],
  ] as const;
  const lid = (n: number, hand: number, k: number): Vec3 => {
    const [side, by, out] = rim[k] ?? rim[0];
    const y = bends[n] ?? top;
    return place(...point(0.5 + hand * (EYE + by), side, 0, y, out));
  };
  for (let n = 1; n <= many; n++)
    for (const hand of [-1, 1])
      for (let k = 1; k < rim.length; k++) {
        const y = ((bends[n - 1] ?? low) + (bends[n] ?? top)) / 2;
        metal.outward(
          [lid(n - 1, hand, k - 1), lid(n, hand, k - 1), lid(n, hand, k), lid(n - 1, hand, k)],
          place(
            ...(k === 3
              ? point(0.5 + hand * 0.4, 0, 0, y, 0)
              : point(0.5 + hand * (EYE + 0.03), rim[k]?.[0] ?? 1, 0, y, -0.1)),
          ),
          old.bright,
        );
      }
  const heart = (n: number) => place(0, mix(low, top, n / many), 0);
  if (!lit) return;
  const leaf = (n: number, hand: number, side: number): Vec3 => {
    const y = mix(low + 0.35, top - 0.25, n / many);
    return place(hand * 1.35 * max(0, open(y) - 0.045), y, side * 0.05);
  };
  for (let n = 1; n <= many; n++)
    for (const side of [-1, 1])
      for (const hand of [-1, 1])
        lights.outward(
          [leaf(n - 1, 0, side), leaf(n, 0, side), leaf(n, hand, 0), leaf(n - 1, hand, 0)],
          heart(n - 0.5),
          0xbfe9ff,
          1,
          true,
        );
}
interface Part {
  readonly high: number;
  readonly turn: 1 | -1;
  readonly from: number;
  readonly to: number;
  readonly seed: number;
  readonly lit: boolean;
}
interface Masons {
  readonly stones: Mason;
  readonly metal: Mason;
  readonly lights: Mason;
}

/** One post. They all bow a little the way that the road goes, each as much as it has sunk. */
function layPost(masons: Masons, { at: [x, ground, z], high, inward }: Post, n: number) {
  const [bow, sunk] = [0.75 + 0.4 * pick(n, 3, 1), 0.05 * (pick(n, 5, 2) - 0.5)];
  lay(
    masons,
    (u, y, v) => [x + u + bow * (max(0, y) / WHOLE) ** 2, ground + y, z + inward * v + sunk * y],
    {
      ...{ high: max(high, WHOLE), turn: inward, from: -1.7, to: high, seed: n + 3, lit: true },
    },
  );
}

/** All that is left of the road. */
export function layRoad(masons: Masons) {
  posts.forEach((post, n) => {
    layPost(masons, post, n);
  });
  // What broke off lies beside its foot, on its broad side.
  fallen.forEach(({ from, to, broke, lit }, n) => {
    const way = [to[0] - from[0], to[1] - from[1], to[2] - from[2]] as const;
    const long = hypot(...way);
    const [a, b, c] = way.map((d) => d / long) as [number, number, number];
    const flat = hypot(a, c);
    // Across it on the ground, and up out of it.
    const [p, q] = [
      [-c / flat, 0, a / flat],
      [(-b * a) / flat, flat, (-b * c) / flat],
    ] as const;
    const roll = 0.14 * (n ? -1 : 1);
    lay(
      masons,
      (u, y, v) => {
        const [s, t] = [u * cos(roll) - v * sin(roll), u * sin(roll) + v * cos(roll)];
        return [0, 1, 2].map(
          (i) =>
            (from[i] ?? 0) + (y - broke) * ([a, b, c][i] ?? 0) + s * (p[i] ?? 0) + t * (q[i] ?? 0),
        ) as unknown as Vec3;
      },
      { high: WHOLE, turn: 1, from: broke, to: WHOLE, seed: 21 + n, lit },
    );
  });
}

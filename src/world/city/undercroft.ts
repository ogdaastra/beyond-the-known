import type { Vec2, Vec3 } from '../../contracts';
import { among, laid, type Row, type Surface } from './laid';
import { tone, roll, type Mason } from './mason';
import { channelPosts, quay, VAULT } from './plan';
import { upright } from './upright';

const { cos, exp, floor, hypot, max, min, PI, sin } = Math;
const paints = [tone.slate, 0x5f5a74, 0x69627e, 0x544f67] as const;
const paint = (chance: number) => paints[floor(chance * 3.99)] ?? tone.slate;

/** How thick its stem is. */
const STEM = 0.56;
/** How high its head is, and at which angle that meets the roof. */
const RISE = 3.9;
const STEEP = 1.24;
const TURNS = 18;

interface Lily {
  readonly at: Vec3;
  /** The way that its head leans, as a direction. */
  readonly way: Vec2;
  /** How far its head reaches out from the stem, and how far it has gone that way. */
  readonly reach: number;
  readonly lean: number;
  /** Where it has broken off. */
  readonly broken?: number;
}

/** A place on one, and which way is out of it: `up` are metres along its outline, from its bed. */
function outlined({ at: [x, y, z], way, reach, lean, broken }: Lily) {
  const neck = VAULT - RISE;
  const long = hypot(RISE, reach) * 1.06;
  const toward = Math.atan2(way[1], way[0]);
  return (a: number, up: number, out: number): Vec3 => {
    const t = broken ? 0 : max(0, (up - neck) / long);
    const bent = min(1.08, t) * STEEP;
    // It opens like a bell, and shallow folds run up into it.
    const fold = 1 + 0.07 * min(1, t * 1.6) * cos(9 * a);
    const foot = 0.42 * exp(-max(0, up - y) / 0.7);
    const r = STEM + foot + (reach * (1 - cos(bent)) * fold) / (1 - cos(STEEP));
    const [c, s] = [cos(a), sin(a)];
    const slant = Math.atan2(reach * sin(bent), RISE * cos(bent)) * min(1, t * 6);
    const own = r + out * cos(slant);
    const gone = lean * min(1.08, t) ** 1.5;
    const level = broken
      ? // It broke off on the slant.
        up + 0.55 * max(0, (up - broken + 2.4) / 2.4) * cos(a - toward)
      : up <= neck
        ? up
        : neck + ((RISE + 0.1) * sin(bent)) / sin(STEEP);
    return [
      x + way[0] * gone + own * c,
      level - (t > 0 ? out * sin(slant) : 0),
      z + way[1] * gone + own * s,
    ];
  };
}

function raise(m: Mason, lily: Lily, seed: number) {
  const { at, broken, reach } = lily;
  const y = at[1];
  const place = outlined(lily);
  const size = STEM + 0.14;
  const round = 2 * PI * size;
  const face: Surface = (s, up, out) => place(-s / size, up, out);
  const neck = VAULT - RISE;
  const top = broken ?? neck;
  const many = max(1, Math.round((top - y) / 1.7));
  const stem = Array.from({ length: many }, (_, i): Row => {
    const [low, high] = [i, i + 1].map((k) => y + ((top - y) * k) / many) as [number, number];
    return { low, high, bends: i ? 1 : 2 };
  });
  const places = Array.from({ length: TURNS + 1 }, (_, i) => (i / TURNS) * round);
  const look = {
    ...{ wide: [1.3, 2.3] as const, seed, joint: 0.014, edge: 0.04, deep: 0.05, proud: 0.03 },
    colour: (row: number, chance: number) =>
      row === 0 ? tone.deep : paint(0.7 * chance + 0.3 * roll(row, seed, 2)),
  };
  if (broken) {
    upright(m, face, {
      ...look,
      half: places.slice(0, TURNS / 2 + 1),
      rows: stem,
      head: () => tone.pale,
    });
    return;
  }
  const long = hypot(RISE, reach) * 1.06;
  laid(m, face, {
    ...look,
    ...{ from: 0, to: round, ring: true },
    bends: (a, b) => among(places, a, b),
    rows: [
      ...stem,
      { low: neck, high: neck + 0.09, line: true, wide: [4, 5] },
      // Its stones are as large in the head as in the stem, so there are more of them in a ring.
      { low: neck + 0.09, high: neck + 0.27 * long, bends: 2, wide: [1.1, 1.7] },
      { low: neck + 0.27 * long, high: neck + 0.52 * long, bends: 2, wide: [0.8, 1.3] },
      { low: neck + 0.52 * long, high: neck + 0.77 * long, bends: 2, wide: [0.55, 0.9] },
      { low: neck + 0.77 * long, high: neck + long, bends: 2, wide: [0.42, 0.7] },
    ],
    colour: (row, chance) =>
      row === stem.length
        ? tone.alloy
        : row > stem.length
          ? paint(chance)
          : look.colour(row, chance),
  });
}

/** Corners of the quay where one stands. */
export const quayPosts: readonly Vec2[] = [
  [-7.4, 6.8],
  [7.4, 6.8],
  [7.4, -7.4],
];

/**
 * What holds up the court over the channel and the quay: stems of stone that open into bells under
 * the roof. Those along the channel lean over the water, each a little further than the last one.
 */
export function buildLilies(m: Mason) {
  const [qx, qy, qz] = quay.at;
  quayPosts.forEach(([u, v], i) => {
    const off = hypot(u, v);
    raise(
      m,
      {
        at: [qx + u, qy - 0.2, qz + v],
        // Away from the shaft, that stays free.
        ...{ way: [u / off, v / off], reach: 3.1, lean: 0.5 },
      },
      31 + i,
    );
  });
  for (const [i, { at, turn }] of channelPosts().entries()) {
    const broken = at[0] < 172;
    raise(
      m,
      {
        at: [at[0], at[1] - 1.6, at[2]],
        way: [sin(turn), cos(turn)],
        reach: 2.5 + 0.5 * roll(at[0], 3, at[2]),
        lean: 1.2 + 0.7 * roll(at[2], 5, at[0]),
        // Outside of the rock they carry nothing any more, and each has broken off where it liked.
        ...(broken && { broken: 2.6 + 4 * roll(at[0], 1, at[2]) }),
      },
      50 + i,
    );
  }
}

/** Where the lights of the channel lie: on the side of every stem that looks at the water. */
export const channelLight = STEM + 0.01;

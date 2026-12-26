import type { Vec2, Vec3 } from '../../contracts';
import { hoop } from '../city/hoop';
import { among, corner, laid } from '../city/laid';
import { along, type Mason } from '../city/mason';
import { track, voussoirs, type Outline } from '../city/voussoirs';
import { dryChannel, hall, loggia, slab, stairNorth } from './plan';
import { ceiling, frame, onto, rib, walls, type Door } from './room';
import { flags, old, pick } from './stone';

const { abs, cos, exp, floor, hypot, max, min, PI, sin } = Math;

const TALL = hall.max[1] - hall.min[1];
const REACH = 1.2;
/** Where the four pillars stand, from the middle of the slab. */
const pillars: readonly Vec2[] = [
  [-7.4, -6.8],
  [7.4, -6.8],
  [-7.4, 6.4],
  [7.4, 6.4],
];
/** The tiers that a pillar opens in: from and to over the floor, and how far out at their head. */
const tiers = [
  [3.1, 3.62, 0.98],
  [3.62, 4.24, 1.42],
  [4.24, 4.94, 1.98],
  [4.94, 5.68, 2.62],
  [5.68, TALL + 0.04, 3.2],
] as const;
/** How thick a pillar is under them, and its lobes, which turn on the way up. */
const shaft = (turn: number, up: number) => {
  const waist = 0.6 + 0.26 * exp(-max(0, up - 0.5) / 0.55) + 0.1 * (up / 3.1) ** 3;
  return waist * (1 + 0.1 * cos(4 * (turn - 0.24 * up)) * min(1, max(0, 3.2 - up)));
};

/** A pillar that stands on a round foot, narrow over it, and opens in tiers under the roof. */
function pillar(m: Mason, [x, z]: Vec2, n: number) {
  const y = hall.min[1];
  /** Stones that go once round it. `r` is how far out they are cut for. */
  const drum = (
    r: number,
    size: (turn: number, up: number) => number,
    [low, high]: Vec2,
    look: { stones: number; sides: number; bends: number; colour: number; lost?: number },
  ) => {
    const shift = 6.28 * pick(n, r, 4);
    laid(
      m,
      (s, up, out) => {
        const a = shift + s / r;
        const far = size(a, up) + out;
        return [x + far * cos(a), y + up, z + far * sin(a)];
      },
      {
        ...{ from: 0, to: 2 * PI * r, ring: true, proud: 0.03, seed: n + low },
        rows: [{ low, high, bends: look.bends }],
        wide: [(5.4 * r) / look.stones, (7.4 * r) / look.stones],
        bends: (a, b) => among(corner(0, 2 * PI * r, look.sides), a, b),
        lost: look.lost ?? 0,
        colour: (_, chance) => [look.colour, 0x6c7b84, 0x77868f][floor(chance * 2.99)] ?? old.mid,
      },
    );
  };
  // Its foot has been knocked about, and swells out over the paving.
  drum(1.1, (_, up) => 1.12 - 0.42 * max(0, up / 0.5) ** 2.6, [-0.12, 0.5], {
    ...{ stones: 6, sides: 14, bends: 2, colour: old.deep },
  });
  const cuts = [0.5, 1.26 + 0.2 * pick(n, 1, 1), 2.1 + 0.2 * pick(n, 2, 2), 3.08];
  for (let i = 1; i < cuts.length; i++)
    drum(0.7, shaft, [cuts[i - 1] ?? 0, cuts[i] ?? 0], {
      ...{ stones: 3, sides: 16, bends: 2, colour: 0x65747d },
    });
  // One ring of metal, under the first tier.
  hoop(
    m,
    (turn, out, up) => {
      const far = shaft(turn, 3.02) + 0.03 + out;
      return [x + far * cos(turn), y + 3.02 + up, z + far * sin(turn)];
    },
    {
      ...{ parts: 20, thick: 0.05, wide: 0.075, bevel: 0.25 },
      colour: (i) => (i % 9 === 2 ? old.bright : old.alloy),
    },
  );
  tiers.forEach(([low, high, far], i) => {
    const from = i ? (tiers[i - 1]?.[2] ?? 0) - 0.07 : 0.68;
    drum(
      far,
      // Each swells out like the edge of a cushion, and is upright at its head.
      (_, up) =>
        from + (far - from) * sin((min(1, max(0, (up - low) / (high - low))) * PI) / 2) ** 1.25,
      [low, high],
      {
        ...{ stones: 5 + 2 * i, sides: 15 + 3 * i, bends: 3, colour: i % 2 ? 0x7c8b91 : 0x70808a },
        // One pillar has let go of some of them.
        lost: n === 2 ? 0.05 * i : 0,
      },
    );
  });
}

/** What fell from the roof lies where it came down. */
function fallen(m: Mason) {
  const y = hall.min[1];
  for (const [x, z, turn, size, tip] of [
    [-168.6, -66.9, 0.5, 0.5, 0.22],
    [-169.7, -66.2, 2.1, 0.36, -0.3],
    [-169.4, -67.7, 1.2, 0.26, 0.12],
    [-150.3, -84.2, 2.6, 0.34, 0.2],
  ] as const) {
    const run: Vec3 = [cos(turn) * cos(tip), sin(tip), sin(turn) * cos(tip)];
    const long = size * 2.3;
    const at = (k: number): Vec3 => [x + run[0] * k, y + size * 0.42 + run[1] * k, z + run[2] * k];
    const outline: Outline = (metres) => {
      const t = metres / long;
      return Array.from({ length: 7 }, (_, i): Vec2 => {
        const a = (i / 7) * 2 * PI;
        const r = size * (0.72 + 0.3 * pick(i, x, 1)) * (1 - 0.18 * t);
        return [r * cos(a), r * 0.75 * sin(a)];
      });
    };
    voussoirs(m, track([at(-long / 2), at(long / 2)], [0, 1, 0]), outline, {
      ...{ cuts: [0, long], broken: true, wear: 0.4, colour: () => 0x62717a },
    });
  }
}

/** The round of living rock, the kerb that holds it, and the ring in the roof that answers it. */
function hearth(m: Mason) {
  const [x, y, z] = slab.at;
  m.mark('basin_hollow_sounding');
  // The kerb is cut in lengths that are never the same.
  const joints = [0, 0.62, 1.05, 1.72, 2.2, 2.95, 3.4, 4.12, 4.7, 5.18, 5.86, 2 * PI];
  for (let i = 1; i < joints.length; i++) {
    const [a, b] = [joints[i - 1] ?? 0, joints[i] ?? 0];
    const chance = pick(i, 4, 1);
    hoop(
      m,
      (turn, out, up) => {
        const r = slab.r + 0.24 + out;
        // Rounded over by whoever stepped across it.
        return [x + r * cos(turn), y + 0.02 + up - 0.02 * chance, z + r * sin(turn)];
      },
      {
        ...{ from: a + 0.003, to: b - 0.003, parts: max(2, Math.round((b - a) / 0.17)) },
        ...{ thick: 0.26, wide: 0.2, bevel: 0.17 },
        colour: () => (i % 4 === 1 ? old.alloy : chance > 0.5 ? old.pale : 0x7b8886),
      },
    );
  }
  // The rock itself, polished by something heavy that was set down on it over and over.
  const sides = 32;
  const ring = (r: number, up: number): Vec3[] =>
    Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * 2 * PI;
      return [x + r * cos(a), y + up, z + r * sin(a)];
    });
  m.loft(
    [ring(slab.r + 0.12, -0.7), ring(slab.r + 0.05, 0.02), ring(2.2, 0.035), ring(1.2, 0.02)],
    [0x3f474d, 0x3f474d, 0x475058],
    { open: true },
  );
  for (const [r, w] of [
    [2.6, 0.03],
    [1.75, 0.03],
    [0.88, 0.05],
  ] as const)
    hoop(
      m,
      (turn, out, up) => [x + (r + out) * cos(turn), y + 0.035 + up, z + (r + out) * sin(turn)],
      {
        ...{ parts: sides, thick: w / 2, wide: 0.016, bevel: 0, loose: true },
        colour: () => old.bright,
      },
    );
  m.mark(null);
  // Over it hangs a ring of long stones with a round face, and a line of metal inside.
  const top = hall.max[1];
  const many = 13;
  for (let i = 0; i < many; i++) {
    const chance = pick(i, 2, 8);
    hoop(
      m,
      (turn, out, up) => {
        const r = slab.r + 0.15 + out;
        return [x + r * cos(turn), top - 0.13 + up - 0.05 * chance, z + r * sin(turn)];
      },
      {
        ...{ from: (i / many) * 2 * PI + 0.004, to: ((i + 1) / many) * 2 * PI - 0.004, parts: 3 },
        ...{ thick: 0.42, wide: 0.36, bevel: 0.2 },
        colour: () => (chance > 0.6 ? 0x6c7b80 : chance > 0.3 ? 0x5d6c75 : 0x64737a),
      },
    );
  }
  hoop(
    m,
    (turn, out, up) => {
      const r = slab.r - 0.3 + out;
      return [x + r * cos(turn), top - 0.3 + up, z + r * sin(turn)];
    },
    {
      ...{ from: 0.5, to: 5.6, parts: 26, thick: 0.03, wide: 0.05, bevel: 0.2, loose: true },
      colour: () => old.alloy,
    },
  );
}

/** Shelves of stone along the west wall, with nothing on them any more but a few lengths of bar. */
function shelves(m: Mason) {
  const [x, y] = hall.min;
  const mid = slab.at[2];
  /** Through a shape seen from the south, between two places along the wall. */
  const bar = (shape: readonly Vec2[], from: number, to: number, colour: number, sag = 0) => {
    const parts = sag ? 4 : 1;
    m.chain(
      Array.from({ length: parts + 1 }, (_, i) => {
        const t = i / parts;
        const down = sag * 4 * t * (1 - t);
        return shape.map(([u, up]): Vec3 => [x + u, y + up - down, from + (to - from) * t]);
      }),
      () => colour,
    );
  };
  for (const v of [-7.2, -3.4, 0.4, 4.2]) {
    const z = mid + v;
    const chance = pick(v, 1, 2);
    for (const [level, out] of [
      [0.62, 1.32],
      [1.42, 1.12],
    ] as const) {
      // One board has broken off short.
      const end = level > 1 && v === 0.4 ? 0.35 : 1.62;
      bar(
        [
          [0.05, level - 0.14],
          [out - 0.14, level - 0.13],
          [out, level - 0.07],
          [out, level - 0.02],
          [out - 0.05, level + 0.02],
          [0.05, level + 0.02],
        ],
        ...([z - 1.6 - 0.12 * chance, z + end] as const),
        level > 1 ? 0x65747b : 0x5a6971,
        0.025,
      );
      for (const w of [-1.25, 1.2]) {
        if (w > end) continue;
        bar(
          [
            [0.05, level - 0.62],
            [0.42, level - 0.54],
            [0.74 * out, level - 0.3],
            [0.88 * out, level - 0.13],
            [0.05, level - 0.13],
          ],
          ...([z + w - 0.09, z + w + 0.09] as const),
          old.slate,
        );
      }
    }
    if (chance > 0.35)
      m.rod([x + 0.62, y + 0.69, z - 1], [x + 0.95, y + 0.69, z + 0.7], 0.05, old.alloy);
  }
}

/** The big room. Living rock comes up through the middle of its floor, and four pillars open over it. */
export function buildHall(m: Mason) {
  const [x, y, z] = slab.at;
  const { min: low, max: high } = hall;
  const doors: Door[] = [
    {
      in: 'south',
      from: -160 - stairNorth.half,
      to: -160 + stairNorth.half,
      low: y,
      high: y + 3.5,
    },
    { in: 'east', from: -71.2, to: -67.6, low: y, high: y + 3.3 },
    {
      in: 'north',
      from: loggia.min[0] + 0.2,
      to: loggia.max[0] - 0.2,
      low: y,
      high: loggia.max[1],
    },
  ];
  walls(m, hall, { doors, reach: REACH, turn: 2.6, seed: 3 });
  ceiling(m, hall, false);
  frame(m, onto(hall, 'south'), {
    ...{ from: -160 - stairNorth.half, to: -160 + stairNorth.half, low: y, high: y + 3.5 },
    ...{ drop: 0.35, sweep: [0.5, 1.5], shut: 1.4 },
  });
  frame(m, onto(hall, 'east'), {
    ...{ from: -71.2, to: -67.6, low: y, high: y + 3.3, drop: -0.3, sweep: [1.6, 0.45], shut: 1.4 },
  });
  // The way out to the room without a wall is as broad as that is, and swept like an eyelid.
  frame(m, onto(hall, 'north'), {
    ...{ from: loggia.min[0] + 1, to: loggia.max[0] - 1, low: y, high: y + 4.3, drop: 0.75 },
    ...{ sweep: [2.1, 4.4], half: 0.5, deep: 0.55, long: [1, 1.9], brim: 0.4 },
    fill: loggia.max[1] + 0.12,
  });
  pillars.forEach(([u, v], n) => {
    pillar(m, [x + u, z + v], n);
  });
  // From pillar to pillar, and never over the ring in the middle.
  const top = high[1];
  const bones: readonly (readonly [Vec2, Vec2])[] = [
    [pillars[0] ?? [0, 0], pillars[1] ?? [0, 0]],
    [pillars[2] ?? [0, 0], pillars[3] ?? [0, 0]],
    [pillars[0] ?? [0, 0], pillars[2] ?? [0, 0]],
    [pillars[1] ?? [0, 0], pillars[3] ?? [0, 0]],
  ];
  bones.forEach(([[au, av], [bu, bv]], i) => {
    const wide = hypot(bu - au, bv - av);
    const [eu, ev] = [(bu - au) / wide, (bv - av) / wide];
    rib(m, (s, up, on) => [x + au + eu * s - ev * on, up, z + av + ev * s + eu * on], {
      ...{ wide, top, reach: 2.6, foot: [0.95, 0.95], half: 0.24, deep: 0.46, seed: i },
    });
  });
  hearth(m);
  shelves(m);
  fallen(m);
  const paving = { ...flags, size: 1 };
  // The floor of the room without a wall comes in as far as this.
  const from = loggia.max[2] + 1;
  m.floor(
    [low[0], from],
    [high[0], high[2]],
    y,
    (u, v) =>
      min(
        // As far as the middle of the kerb.
        hypot(u - x, v - z) - slab.r - 0.12,
        along(dryChannel, u, v)[0] - 0.56,
        max(abs(u - x) - 0.56, v - z),
      ),
    paving,
  );
  for (const [u0, u1] of [
    [low[0], loggia.min[0]],
    [loggia.max[0], high[0]],
  ] as const)
    m.floor([u0, low[2]], [u1, from], y, () => true, paving);
}

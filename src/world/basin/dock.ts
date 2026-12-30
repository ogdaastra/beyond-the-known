import type { Vec2, Vec3 } from '../../contracts';
import { hoop } from '../city/hoop';
import { laid, rows } from '../city/laid';
import { along, type Mason } from '../city/mason';
import { track, voussoirs, type Outline } from '../city/voussoirs';
import {
  basin,
  conduit,
  controls,
  dock,
  dryChannel,
  gateway,
  lip,
  plinth,
  stairEast,
} from './plan';
import { ceiling, course, frame, onto, rib, walls, type Door, type Side } from './room';
import { flags, marks, old, pick, steps } from './stone';

const { cos, floor, max, min, PI, sin } = Math;

const Y = dock.min[1];
const REACH = 1.45;
/** The edge of the quay is made of long stones of its own, this broad. */
const EDGE = 0.55;

/** The faces of the quay go straight down to the bed, course under course. */
function sides(m: Mason) {
  const { gate, half } = conduit;
  const [x0, x1] = [basin.min[0], basin.max[0]];
  const [z0, z1] = [basin.max[1], basin.min[1]];
  const top = Y - 0.3;
  const water = { min: [x0, basin.bed, z0] as Vec3, max: [x1, top, z1] as Vec3 };
  const levels = [basin.bed, -5.5, -4.6, -3.55, -2.5, -1.62, -0.6, top];
  const doors: readonly Door[] = [
    {
      ...{ in: 'east', from: gate[2] - half, to: gate[2] + half },
      ...{ low: gate[1] - half, high: gate[1] + half },
    },
    { in: 'west', from: -59, to: -55, low: -7, high: -3 },
    // Its frame is that of the wall over it.
    { in: 'north', from: gateway.from, to: gateway.to, low: -9, high: 3 },
  ];
  // The sill of the way out to the bay is as thick as the wall.
  m.block([x1 + 0.33, gate[1] - half - 0.47, gate[2]], [0.47, 0.52, half + 0.3], old.pale, {
    bevel: 0.05,
  });
  (['south', 'east', 'west', 'north'] as const).forEach((side: Side, i) => {
    const flat = side === 'north' || side === 'south';
    const place = onto(water, side);
    laid(m, (s, up, out) => place(s, up, 0.05 + out), {
      ...{ from: flat ? x0 : z0, to: flat ? x1 : z1, seed: 30 + i, wear: 0.14, lost: 0.01 },
      rows: rows(...levels.slice(0, -1), side === 'north' ? Y + 0.05 : top),
      gaps: doors.filter((door) => door.in === side),
      colour: (row, chance) => course(row, chance),
    });
    for (const door of doors)
      if (door.in === side && !flat)
        frame(m, place, {
          ...{ from: door.from, to: door.to, low: max(door.low, basin.bed), high: door.high },
          ...{ drop: side === 'east' ? 0 : 0.5, sweep: side === 'east' ? [1, 1] : [0.6, 1.5] },
          ...{ half: 0.34, deep: 0.36, shut: 0.6, metal: false },
        });
  });
}

/** Long stones along the edge of the quay. Ropes and hulls have worn their noses round. */
function edge(m: Mason) {
  const [x0, x1, z0, z1] = [basin.min[0], basin.max[0], basin.max[1], basin.min[1]];
  const over = 0.04;
  const top = Y + 0.12;
  const run = (from: Vec2, to: Vec2, out: Vec3, seed: number) => {
    const way = track(
      [
        [from[0] - 0.25 * out[0], top - 0.2, from[1] - 0.25 * out[2]],
        [to[0] - 0.25 * out[0], top - 0.2, to[1] - 0.25 * out[2]],
      ],
      [0, 1, 0],
    );
    // Which way the water lies.
    const sign = way.at(0.1).u[0] * out[0] + way.at(0.1).u[2] * out[2] > 0 ? 1 : -1;
    const outline: Outline = (metres) => {
      const dent = 0.05 * max(0, sin(metres * 1.9 + seed)) ** 8;
      const section: Vec2[] = [
        [over - dent, -0.44],
        [over - dent, -0.15],
        [over - 0.05 - dent, -0.05 - dent],
        [over - 0.16 - dent, 0.005 - dent * 0.6],
        [-EDGE + 0.03, 0],
        [-EDGE, -0.05],
        [-EDGE, -0.44],
      ];
      // Measured from the middle of the stone.
      const round = section.map(([u, v]): Vec2 => [(u + 0.25) * sign, v + 0.2]);
      return sign > 0 ? round : round.reverse();
    };
    const cuts = [0];
    while ((cuts.at(-1) ?? 0) < way.long - 2.6)
      cuts.push((cuts.at(-1) ?? 0) + 1.3 + 1.1 * pick(cuts.length, seed, 1));
    voussoirs(m, way, outline, {
      ...{ cuts: [...cuts, way.long], bends: 2, wear: 0.1 },
      colour: (k) => [0x74838a, 0x67767c, 0x7d8b8e][floor(pick(k, seed, 2) * 3)] ?? old.pale,
    });
  };
  // The dry channel comes over it on the west side.
  const ditch = dryChannel.at(-1)?.[2] ?? 0;
  run([x0, z0], [x0, ditch - 0.6], [1, 0, 0], 1);
  run([x0, ditch + 0.6], [x0, z1], [1, 0, 0], 2);
  run([x0, z1], [x1, z1], [0, 0, -1], 3);
  run([x1, z1], [x1, z0], [-1, 0, 0], 4);
}

/** A post for ropes: narrow in the middle, where they ran, with a head that leans away. */
function bollard(m: Mason, x: number, z: number, n: number) {
  const ring = (r: number, up: number, on: number): Vec3[] =>
    Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * 2 * PI;
      return [
        x + r * cos(a),
        Y + 0.08 + up - 0.06 * sin(a) * (up > 0.4 ? 1 : 0),
        z + on + r * sin(a),
      ];
    });
  m.loft(
    [
      ring(0.33, 0, 0),
      ring(0.3, 0.1, 0),
      ring(0.18, 0.2, 0.01),
      ring(0.165, 0.38, 0.03),
      ring(0.27, 0.52, 0.06),
      ring(0.28, 0.6, 0.07),
      ring(0.2, 0.68, 0.08),
    ],
    [old.deep, old.deep, 0x5a6971, 0x5a6971, n === 1 ? old.alloy : old.mid, old.mid],
  );
}

/** A pair of yokes, open above, that something long and narrow lay in. */
function cradle(m: Mason, u: number) {
  const z = dock.max[2] - 1.95;
  for (const s of [-1, 1]) {
    const x = u + s * 1.3;
    const r = 0.78;
    // One horn of one of them has gone.
    const end = u < -130 && s > 0 ? PI * 0.72 : PI * 1.02;
    const place =
      (far: number) =>
      (turn: number, out: number, up: number): Vec3 => [
        x + up,
        Y + 1.1 - (far + out) * sin(turn),
        z + (far + out) * cos(turn),
      ];
    hoop(m, place(r), {
      ...{ from: -0.05, to: end, parts: 9, thick: 0.14, wide: 0.17, bevel: 0.2 },
      colour: () => old.mid,
    });
    hoop(m, place(r - 0.15), {
      ...{ from: 0.06, to: min(end, PI * 0.95), parts: 8, thick: 0.02, wide: 0.12, bevel: 0.2 },
      colour: () => old.alloy,
    });
    const foot = (w: number, d: number, up: number): Vec3[] => [
      [x - w, Y + up, z - d],
      [x - w, Y + up, z + d],
      [x + w, Y + up, z + d],
      [x + w, Y + up, z - d],
    ];
    m.loft([foot(0.26, 0.62, 0), foot(0.24, 0.58, 0.2), foot(0.17, 0.34, 0.36)], [old.deep]);
  }
}

/** The way out: three gates one behind the other, each swept a little further than the last. */
function gates(m: Mason) {
  const [from, to] = [gateway.from + 0.6, gateway.to - 0.6];
  const [z0, z1] = gateway.z;
  for (const [z, drop, sweep, half, deep] of [
    [z0, 1.35, 5.6, 0.72, 0.85],
    [z0 + 5, 1, 4.6, 0.6, 0.6],
    [z1, 0.7, 3.8, 0.72, 0.6],
  ] as const)
    frame(m, (u, y, into) => [u, y, z + (z === z0 ? -into : into)], {
      ...{ from, to, low: gateway.bed - 0.9, high: gateway.top - 0.35, drop, sweep: [1.7, sweep] },
      ...{ half, deep, into: 0, long: [1.2, 2.3], fill: gateway.top + 0.75 },
      ...(z === z1 && { shut: 2.2 }),
    });
}

/** A low stone with a broad top, and the bars and points cut into its front. */
function table(m: Mason) {
  const [x, , z] = plinth;
  const ring = (w: number, d: number, up: number): Vec3[] => {
    const c = 0.11;
    return (
      [
        [-w, d - c],
        [c - w, d],
        [w - c, d],
        [w, d - c],
        [w, c - d],
        [w - c, -d],
        [c - w, -d],
        [-w, c - d],
      ] as const
    ).map(([u, v]) => [x + u, Y + up, z + v]);
  };
  m.mark('basin_coastal_glyphs');
  m.loft(
    [
      ring(0.86, 0.56, 0.05),
      ring(0.82, 0.52, 0.2),
      ring(0.71, 0.42, 0.29),
      ring(0.7, 0.42, 1.05),
      ring(0.83, 0.54, 1.16),
      ring(0.84, 0.55, 1.23),
      ring(0.79, 0.5, 1.28),
    ],
    [old.deep, old.deep, old.deep, old.mid, old.pale, old.pale],
  );
  marks(m, [x, Y + 0.72, z + 0.43], 0, 0.95);
  m.mark(null);
}

/**
 * Three waist-high pillars at the edge. Each has a flat face with a slide in it, and what slides
 * there, and how solid they are, is made where they are worked (gameplay/mechanism.ts).
 */
function pillars(m: Mason) {
  const [x0, y, z] = controls;
  for (const n of [-1, 0, 1]) {
    const x = x0 + n * 1.1;
    /** Half as wide, and from the back to the flat face. */
    const ring = (w: number, back: number, front: number, up: number, tip = 0): Vec3[] => {
      const slant = (v: number) => y + up - tip * ((v + back) / (front + back));
      return (
        [
          [-w, front - 0.05],
          [0.06 - w, front],
          [w - 0.06, front],
          [w, front - 0.05],
          [w * 0.94, -back * 0.45],
          [w * 0.6, -back * 0.9],
          [0, -back],
          [-w * 0.6, -back * 0.9],
          [-w * 0.94, -back * 0.45],
        ] as const
      ).map(([u, v]) => [x + u, slant(v), z + v]);
    };
    m.loft(
      [
        ring(0.3, 0.3, 0.29, -0.1),
        ring(0.295, 0.29, 0.285, 0.03),
        ring(0.255, 0.25, 0.245, 0.09),
        ring(0.215, 0.18, 0.245, 0.5),
        ring(0.235, 0.21, 0.245, 0.93),
        ring(0.27, 0.27, 0.275, 0.985 + 0.02 * n, 0.03),
        ring(0.24, 0.24, 0.245, 1.02 + 0.01 * n, 0.03),
      ],
      [old.mid, old.mid, 0x5d6c75, 0x687780, old.alloy, old.alloy],
      { loose: true },
    );
    // The slide is let into the face between two rails.
    const groove = (u: number, w: number, out: number, low: number, high: number): Vec3[][] =>
      [low, high].map((up) => [
        [x + u - w, y + up, z + 0.2],
        [x + u + w, y + up, z + 0.2],
        [x + u + w * 0.7, y + up, z + out],
        [x + u - w * 0.7, y + up, z + out],
      ]);
    m.chain(groove(0, 0.1, 0.2475, 0.14, 0.9), () => 0x26313a, { loose: true });
    for (const s of [-1, 1])
      m.chain(groove(s * 0.115, 0.017, 0.264, 0.12, 0.92), () => old.alloy, { loose: true });
  }
}

/** Water inside the rock, with a quay round three sides of it. */
export function buildDock(m: Mason) {
  const { min: low, max: high } = dock;
  const foot: Door = {
    ...{ in: 'west', from: stairEast.to[2] + 1.4, to: stairEast.to[2] + 4.6 },
    ...{ low: Y, high: Y + 3 },
  };
  const crawl: Door = { in: 'west', from: -50.6, to: -48.2, low: Y, high: Y + 2.4 };
  walls(m, dock, {
    ...{ turn: 2.2, reach: REACH, line: 2.45, seed: 12 },
    doors: [
      foot,
      crawl,
      { in: 'north', from: gateway.from, to: gateway.to, low: Y - 9, high: gateway.top },
    ],
  });
  // Behind the wall comes the foot of the stair, which sees the back of it.
  laid(m, (s, up, out) => [low[0] - 0.44 - out, Y + up, low[2] - 1.6 + s], {
    ...{ from: 0, to: 14.4, seed: 14, wide: [1.8, 3.2] },
    rows: rows(-0.6, 0.6, 1.7, 2.6, 3.7, 5, 6.4, 7.9),
    gaps: [{ from: foot.from - low[2] + 1.3, to: foot.to - low[2] + 1.9, low: -1, high: 3.2 }],
    colour: (row, chance) => course(row + 1, chance),
  });
  ceiling(m, dock, true);
  frame(m, onto(dock, 'west'), { ...foot, drop: 0.3, sweep: [0.5, 1.4], shut: 1 });
  frame(m, onto(dock, 'west'), { ...crawl, drop: -0.25, sweep: [1.2, 0.4], shut: 1, half: 0.26 });
  // Ribs over the water, from wall to wall. Over the gate they end in the curve of the roof.
  const wide = high[2] - low[2];
  for (const [i, x] of [-138.7, -134.4, -130.3, -126.1, -122, -117.6].entries()) {
    const over = x > gateway.from - 1.5 && x < gateway.to + 1.5;
    rib(m, (s, up, on) => [x + on, up, low[2] + s], {
      ...{ wide, top: high[1], reach: REACH, foot: [over ? 1.25 : 2.7, 2.7], seed: i + 40 },
      ...{ half: 0.24, deep: 0.55 },
    });
  }
  m.floor(
    [low[0], low[2]],
    [high[0], high[2]],
    Y + 0.12,
    (u, v) =>
      min(
        max(basin.min[0] - u, u - basin.max[0], v - basin.min[1]) - EDGE + 0.04,
        along(dryChannel, u, v)[0] - 0.56,
      ),
    { ...flags, size: 1, deep: 0.7 },
  );
  sides(m);
  edge(m);
  // Steps down into the water at the south-west corner, on a pier of their own.
  steps(
    m,
    [
      [basin.min[0], Y + 0.12, -53.92],
      [basin.min[0] + 6.8, -2.6, -53.92],
    ],
    0.92,
    { foot: 4.4 },
  );
  [-133, -124.6, -120].forEach((x, n) => {
    bollard(m, x, basin.min[1] + 0.95, n);
  });
  // A line of metal along the lip that has not aged a day.
  m.mark('basin_uncorroded_alloy');
  const bar = (x: number): Vec3[] =>
    (
      [
        [-0.08, -0.05],
        [0.08, -0.05],
        [0.08, 0.02],
        [0.05, 0.045],
        [-0.05, 0.045],
        [-0.08, 0.02],
      ] as const
    ).map(([v, up]) => [x, Y + 0.13 + up, basin.min[1] + 0.13 + v]);
  m.chain([bar(basin.min[0]), bar(basin.max[0])], () => 0xd9a878, { loose: true });
  m.block([lip[0], Y + 0.14, lip[2] + 0.1], [0.5, 0.05, 0.2], old.bright, { loose: true });
  m.mark(null);
  gates(m);
  table(m);
  pillars(m);
  // The plate that the three pillars stand on.
  m.block([controls[0], Y + 0.08, controls[2] + 0.4], [2.6, 0.1, 1.3], 0x505e68, { bevel: 0.06 });
  for (const u of [-137, -121.5]) cradle(m, u);
}

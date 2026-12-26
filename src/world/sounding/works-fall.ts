import type { Vec3 } from '../../contracts';
import { hoop } from '../city/hoop';
import { carved, Mason, tone, type CityServices } from '../city/mason';
import { relief, type Pen } from '../city/relief';
import { put } from '../city/stands';
import { limb, turned as carve } from '../city/turned';
import { beside, track } from '../city/voussoirs';
import { cone, LIP } from './plan';
import { footing, rope, round, standing, turned, type Piece } from './works-forms';
import { firstLine, horn, lead, reel, slab } from './works-plan';

const { cos, hypot, PI, sin } = Math;
const metal = () => carved(0x141a1e);

/** The drum that the first line was let down from, and the line as far as the hole. */
function layReel(services: CityServices) {
  const { world } = services;
  const m = new Mason();
  const { turn } = reel;
  const [x, y, z] = reel.at;
  const at: Vec3 = [x, footing(world, x, y, z), z];
  m.mark('expanse_long_line_reel');
  m.within([x, z], () => {
    for (const side of [-1, 1]) {
      // Its legs are one bent piece on either side, that spreads out into two feet.
      const lean = [
        [-1.05, -0.35],
        [-0.98, 0.1],
        [-0.72, 0.62],
        [-0.36, 1.2],
        [-0.14, 1.62],
        [0, 1.8],
        [0.14, 1.62],
        [0.36, 1.2],
        [0.72, 0.62],
        [0.98, 0.1],
        [1.05, -0.35],
      ] as const;
      limb(
        m,
        lean.map(([v, h]) => put(at, turn, side * (1.1 + 0.05 * v * v), h, v)),
        (t) => {
          const foot = Math.abs(2 * t - 1);
          return [0.085 + 0.1 * foot ** 4, 0.11 + 0.09 * (1 - foot) ** 2 + 0.07 * foot ** 4];
        },
        put([0, 0, 0], turn, side, 0, 0),
        () => tone.alloy,
      );
    }
  });
  const across: Vec3 = [cos(turn), 0, -sin(turn)];
  // Two wheels, and between them what is left of the line. Their spokes are bent the way it turned.
  for (const [n, u] of [-0.9, 0.9].entries()) {
    const wheel = (a: number, r: number, out = 0): Vec3 =>
      put(at, turn, u + out, 1.72 + r * sin(a), r * cos(a));
    hoop(m, (a, out, side) => wheel(a, 1.12 + out, side), {
      ...{ parts: 28, thick: 0.1, wide: 0.07, bevel: 0.3 },
      colour: () => tone.alloy,
    });
    hoop(m, (a, out, side) => wheel(a, 0.72 + out, side), {
      ...{ parts: 18, thick: 0.06, wide: 0.05, bevel: 0.3 },
      colour: () => tone.alloy,
    });
    for (let i = 0; i < 7; i++)
      limb(
        m,
        [0, 0.25, 0.5, 0.75, 1].map((t) =>
          wheel((i * 2 * PI) / 7 + n * 0.3 + 0.7 * t * t, 0.12 + 0.95 * t),
        ),
        (t) => [0.075 - 0.03 * sin(PI * t), 0.05],
        put([0, 0, 0], turn, 0, 0.3, 1),
        () => tone.alloy,
      );
  }
  turned(
    m,
    put(at, turn, -1.24, 1.72, 0),
    across,
    [
      [0, 0.13],
      [0.05, 0.17],
      [0.2, 0.17],
      [0.3, 0.1],
      [2.18, 0.1],
      [2.28, 0.17],
      [2.43, 0.17],
      [2.48, 0.13],
    ],
    tone.bright,
    { sides: 14 },
  );
  turned(
    m,
    put(at, turn, -0.83, 1.72, 0),
    across,
    // Turn beside turn of it.
    Array.from({ length: 35 }, (_, i) => [(i * 1.66) / 34, i % 2 ? 0.66 : 0.61] as const),
    0x8a6a4c,
    { sides: 18 },
  );
  // A band on it for every length: one, two, three, four, and then one again.
  for (let i = 0; i < 4; i++)
    for (let k = 0; k <= i; k++) {
      const along = -0.62 + i * 0.36 + k * 0.055;
      turned(
        m,
        put(at, turn, along, 1.72, 0),
        across,
        [
          [0, 0.67],
          [0.008, 0.7],
          [0.026, 0.7],
          [0.034, 0.67],
        ],
        tone.bright,
        { sides: 18, ends: false, loose: true },
      );
    }
  // A crank that has been put back where it belongs.
  limb(
    m,
    [
      [1.2, 1.72],
      [1.38, 1.7],
      [1.47, 1.6],
      [1.47, 1.42],
      [1.47, 1.24],
      [1.53, 1.13],
      [1.66, 1.1],
      [1.92, 1.1],
    ].map(([u = 0, h = 0]) => put(at, turn, u, h, 0)),
    (t) => [t > 0.7 ? 0.05 : 0.04, t > 0.7 ? 0.05 : 0.075 - 0.03 * t],
    put([0, 0, 0], turn, 0, 0, 1),
    (i) => (i > 4 ? tone.bone : tone.bright),
  );

  const [ex, ez] = firstLine.edge;
  const [hx, hz] = firstLine.hang;
  const line: Vec3[] = [put(at, turn, 0.1, 1.14, 0.5)];
  for (const t of [0.12, 0.3, 0.5, 0.7, 0.86, 0.97, 1]) {
    const [px, pz] = [x + (ex - x) * t, z + (ez - z) * t];
    line.push([px, footing(world, px, LIP - 5, pz, 9) + (t < 0.2 ? 0.5 : 0.12), pz]);
  }
  m.within([x, z], () => {
    rope(m, line);
    // Whoever is under the edge has not seen the drum.
    m.mark(null);
    rope(m, [
      line.at(-1) ?? firstLine.knee,
      firstLine.knee,
      [hx, firstLine.from, hz],
      [hx, firstLine.from - 9, hz],
    ]);
  });
  return m.build('sounding-reel', services, metal());
}

/** The end of that line, on the sand under the hole, and the weight that was on it. */
function layLead(services: CityServices) {
  const { world } = services;
  const m = new Mason();
  const [x, y, z] = lead;
  const at: Vec3 = [x, footing(world, x, y, z, 6), z];
  // It lies down the slope, with its hollow end up, as it was left.
  const [dx, dz] = [x - cone.x, z - cone.z];
  const out = hypot(dx, dz);
  const way: Vec3 = [(-dx / out) * 0.86, 0.62, (-dz / out) * 0.86];
  m.mark('sounding_lead');
  const foot: Vec3 = [
    at[0] + (dx / out) * 0.6,
    footing(world, at[0] + (dx / out) * 0.6, at[1], at[2] + (dz / out) * 0.6) + 0.2,
    at[2] + (dz / out) * 0.6,
  ];
  turned(
    m,
    foot,
    way,
    [
      [0, 0.07],
      [0.05, 0.12],
      [0.12, 0.13],
      [0.18, 0.09],
      [0.24, 0.09],
      [0.34, 0.17],
      [0.6, 0.23],
      [0.95, 0.25],
      [1.2, 0.235],
      [1.34, 0.265],
      [1.42, 0.25],
    ],
    tone.alloy,
    { sides: 18, ends: false },
  );
  const head = (d: number): Vec3 => [
    foot[0] + way[0] * d,
    foot[1] + way[1] * d,
    foot[2] + way[2] * d,
  ];
  turned(
    m,
    head(1.05),
    way,
    [
      [0, 0.09],
      [0.1, 0.16],
      [0.22, 0.21],
      [0.305, 0.25],
    ],
    0x7a5a40,
    { sides: 18, hollow: true, loose: true },
  );
  // Something pale is caught in the hollow end of it.
  const cup = head(1.3);
  m.within([x, z], () => {
    const lift = (u: number, v: number, w: number): Vec3 => [cup[0] + u, cup[1] + v, cup[2] + w];
    const scale = [
      lift(-0.1, -0.05, 0.04),
      lift(0.12, -0.03, -0.03),
      lift(0.1, 0.2, -0.06),
      lift(-0.03, 0.27, 0.02),
      lift(-0.13, 0.12, 0.05),
    ];
    // It is as thin as paper, and has two sides.
    for (const side of [scale, [...scale].reverse()]) m.face(side, 0xe9e4d2, [1.15], true);
    const [hx, hz] = firstLine.hang;
    const coil = Array.from({ length: 20 }, (_, i): Vec3 => {
      const a = i * 0.72;
      const r = 0.75 - i * 0.016;
      const [px, pz] = [hx + r * cos(a), hz + r * sin(a)];
      return [px, footing(world, px, at[1], pz, 6) + 0.07 + i * 0.012, pz];
    });
    const low: Vec3 = [hx, at[1] + 3, hz];
    rope(m, [low, ...coil, [foot[0], foot[1] + 0.02, foot[2]]]);
    m.mark(null);
    rope(m, [[hx, firstLine.from - 9, hz], low]);
  });
  return m.build('sounding-lead', services, metal());
}

/** Strokes in groups of one to four, and a space after them, row under row. */
function rows({ line }: Pen) {
  const wrong = [
    // How many there are in each group, and which of the groups was scored out.
    { groups: [1, 3, 2, 4], struck: [1, 2] },
    { groups: [1, 2, 4, 3], struck: [2, 3] },
    { groups: [1, 2, 3, 5], struck: [3] },
    { groups: [1, 2, 3, 4], struck: [] },
    { groups: [1, 2, 3, 4], struck: [] },
    { groups: [1, 2, 3, 4], struck: [] },
  ];
  wrong.forEach(({ groups, struck }, row) => {
    const v = 0.78 - row * 0.31;
    let u = -1.3;
    groups.forEach((count, g) => {
      const from = u;
      for (let i = 0; i < count; i++) {
        // The first rows were cut in a hurry, and the last by somebody sure of it.
        const lean = (row < 3 ? 0.03 : 0.004) * sin(i * 5.3 + row * 2.1 + g);
        line(
          [
            [u - lean, v - 0.1],
            [u + lean, v + 0.1],
          ],
          row < 3 ? 0xb9a287 : undefined,
          0.04,
        );
        u += 0.15;
      }
      if (struck.includes(g))
        line(
          [
            [from - 0.06, v - 0.07],
            [u - 0.09, v + 0.07],
          ],
          0x8fb0b4,
          0.03,
        );
      u += 0.2;
    });
  });
}

/** The slab on the ledge, and a horn that is turned to the way down. */
function layLedge(services: CityServices) {
  const { world } = services;
  const m = new Mason();
  const [sx, sy, sz] = slab.at;
  m.mark('sounding_first_slab');
  m.within([sx, sz], () => {
    relief(
      m,
      [sx, footing(world, sx, sy, sz), sz],
      slab.turn,
      { wide: 3.2, high: 2.35, stone: 0x3f4a5c },
      rows,
    );
  });
  m.mark('sounding_listening_horn');
  const [x, y, z] = horn.at;
  const at: Vec3 = [x, footing(world, x, y, z), z];
  const [dx, dy, dz] = [horn.aim[0] - x, horn.aim[1] - y, horn.aim[2] - z];
  const far = hypot(dx, dy, dz);
  const way: Vec3 = [dx / far, dy / far, dz / far];
  const ear: Vec3 = [at[0] - way[0] * 0.95, at[1] + 1.55, at[2] - way[2] * 0.95];
  const turn = Math.atan2(way[0], way[2]);
  const flank = put([0, 0, 0], turn, 1, 0, 0);
  /** From the ear so far on, so far up, and so far to one side. */
  const from = (on: number, up = 0, aside = 0): Vec3 => [
    ear[0] + way[0] * on + flank[0] * aside,
    ear[1] + way[1] * on + up,
    ear[2] + way[2] * on + flank[2] * aside,
  ];
  // Whoever listens hears it at the small end. From there it goes round once, like the inside of an
  // ear, and opens towards the way down.
  const curl = 0.4;
  const pipe = track(
    [
      from(-0.1),
      from(0.25),
      ...Array.from({ length: 17 }, (_, i) => {
        const a = (i * PI) / 8;
        return from(0.55 + curl * sin(a), curl * (1 - cos(a)), (0.3 * i) / 16);
      }),
      ...[0.85, 1.1, 1.4, 1.7, 1.95, 2.12].map((on) => from(on, 0, 0.3)),
    ],
    flank,
  );
  const sides = 20;
  /** Half of its width, by how far it still is to the mouth. */
  const wide = (left: number) =>
    0.075 + 0.075 * (1 - left / pipe.long) + 0.86 * Math.max(0, 1 - left / 1.5) ** 2.6;
  const cuts = [
    ...Array.from({ length: 27 }, (_, i) => ((pipe.long - 1.5) * i) / 26),
    ...[1.2, 0.9, 0.65, 0.45, 0.28, 0.14, 0.04, 0].map((left) => pipe.long - left),
  ];
  const ring = (metres: number, less = 0) => {
    const station = pipe.at(metres);
    const left = pipe.long - metres;
    const open = Math.max(0, 1 - left / 0.9) ** 2;
    return Array.from({ length: sides }, (_, k): Vec3 => {
      const a = (k * 2 * PI) / sides;
      const [c, s] = [cos(a), sin(a)];
      // Its lip is drawn out upwards and to one side.
      const { u, v } = station;
      const lift = Math.max(0, (u[1] * c + v[1] * s) * 0.9 + 0.35 * s);
      const r = (wide(left) - less) * (1 + 0.36 * open * lift);
      return beside(station, [r * c, r * s]);
    });
  };
  m.within([x, z], () => {
    cuts.forEach((metres, i) => {
      const next = cuts[i + 1];
      if (next === undefined) return;
      const middle = pipe.at((metres + next) / 2).at;
      const [a, b] = [ring(metres), ring(next)];
      const [c, d] = [ring(metres, 0.03), ring(next, 0.012)];
      a.forEach((p, k) => {
        const n = (k + 1) % sides;
        const outer = [p, a[n], b[n], b[k]].filter((p) => p !== undefined);
        m.outward(
          outer,
          [middle[0] - way[0], middle[1] - way[1], middle[2] - way[2]].map((v, e) =>
            i > 27 ? v + 1.4 * (way[e] ?? 0) : (middle[e] ?? 0),
          ) as unknown as Vec3,
          tone.alloy,
          0.95,
        );
        if (i < 25) return;
        // The same wall from inside.
        const inner = [c[k], c[n], d[n], d[k]].filter((p) => p !== undefined);
        const [q = p] = inner;
        m.outward(
          inner,
          [0, 1, 2].map(
            (e) => (q[e] ?? 0) + 9 * ((q[e] ?? 0) - (middle[e] ?? 0)) - 3 * (way[e] ?? 0),
          ) as unknown as Vec3,
          0xa57b57,
          0.45 + 0.05 * (i - 25),
          true,
        );
      });
    });
    m.outward(ring(cuts[0] ?? 0), pipe.at(1).at, tone.alloy);
  });
  // Where an ear goes: worn bright.
  turned(
    m,
    from(-0.16),
    way,
    [
      [0, 0.1],
      [0.015, 0.16],
      [0.05, 0.17],
      [0.09, 0.12],
      [0.12, 0.08],
    ],
    tone.bright,
    { sides: 16 },
  );
  // One stone carries it, with a waist, and leans the way that it listens.
  const [hx, hy, hz] = from(1.08, 0, 0.3);
  const base = footing(world, hx, y, hz);
  const tall = hy - 0.14 - base;
  carve(
    m,
    (u, h, v) => put([hx, base, hz], turn, u, h, v),
    [
      { wide: 0.52, deep: 0.62, up: -0.35, on: -0.24 },
      { wide: 0.46, deep: 0.55, up: 0.12, on: -0.2 },
      { wide: 0.25, deep: 0.3, up: 0.4 * tall, on: -0.13 },
      { wide: 0.17, deep: 0.23, up: 0.68 * tall, on: -0.04 },
      { wide: 0.22, deep: 0.32, up: 0.9 * tall, on: 0.02 },
      { wide: 0.25, deep: 0.36, up: 1.02 * tall, on: 0.03, tilt: [0, -0.05] },
    ],
    [0x33404f, 0x3f4a5c, 0x3f4a5c, 0x4a5568],
    { square: 3 },
  );
  // Somebody stood here for a long time.
  const [px, , pz] = put(at, turn, 0, 0, -1.5);
  standing(m, at, turn, footing(world, px, y, pz) - at[1] - 0.02, -1.5);
  return m.build('sounding-ledge', services, metal());
}

export const inTheFall: readonly Piece[] = [
  { at: reel.at, near: round(reel.at[0], reel.at[2], 130, -352, -200), lay: layReel },
  { at: lead, near: round(lead[0], lead[2], 120, -445, -300), lay: layLead },
  { at: horn.at, near: round(horn.at[0], horn.at[2], 130, -445, -345), lay: layLedge },
];

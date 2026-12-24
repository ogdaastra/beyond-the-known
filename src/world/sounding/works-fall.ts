import type { Vec3 } from '../../contracts';
import { Mason, stone, tone, type CityServices } from '../city/mason';
import { relief, type Pen } from '../city/relief';
import { put } from '../city/stands';
import { cone, LIP } from './plan';
import { footing, mix, rope, roll, round, turned, type Piece } from './works-forms';
import { firstLine, horn, lead, reel, slab } from './works-plan';

const { cos, hypot, PI, sin } = Math;
const metal = () => stone(0x141a1e);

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
      for (const [out, lean] of [
        [0.95, 0.35],
        [-0.95, -0.35],
      ] as const)
        m.beam(
          put(at, turn, side * 1.15, -0.4, out),
          put(at, turn, side * 1.15, 1.72, lean * 0.4),
          0.2,
          0.24,
          tone.alloy,
        );
      m.block(put(at, turn, side * 1.15, 1.75, 0), [0.17, 0.22, 0.3], tone.bright, { turn });
      m.block(put(at, turn, side * 1.15, 0.02, 0), [0.24, 0.12, 1.25], tone.deep, { turn });
    }
  });
  const across: Vec3 = [cos(turn), 0, -sin(turn)];
  // Two cheeks, and between them what is left of the line.
  for (const u of [-0.92, 0.8])
    turned(
      m,
      put(at, turn, u, 1.72, 0),
      across,
      [
        [0, 1.18],
        [0.12, 1.18],
      ],
      tone.alloy,
      { sides: 18 },
    );
  turned(
    m,
    put(at, turn, -0.8, 1.72, 0),
    across,
    Array.from({ length: 15 }, (_, i) => [(i * 1.6) / 14, i % 2 ? 0.66 : 0.58] as const),
    0x8a6a4c,
    { sides: 14, ends: false },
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
          [0, 0.69],
          [0.03, 0.69],
        ],
        tone.bright,
        { sides: 14, ends: false, loose: true },
      );
    }
  // A crank that has been put back where it belongs.
  m.rod(put(at, turn, 1.3, 1.75, 0), put(at, turn, 1.52, 1.75, 0), 0.07, tone.bright);
  m.rod(put(at, turn, 1.52, 1.75, 0), put(at, turn, 1.52, 1.12, 0), 0.06, tone.bright);
  m.rod(put(at, turn, 1.52, 1.12, 0), put(at, turn, 1.86, 1.12, 0), 0.05, tone.bone);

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
      [0, 0.09],
      [0.12, 0.13],
      [0.2, 0.1],
      [0.36, 0.2],
      [1.3, 0.27],
      [1.42, 0.25],
    ],
    tone.alloy,
    { sides: 10, ends: false },
  );
  const head = (d: number): Vec3 => [
    foot[0] + way[0] * d,
    foot[1] + way[1] * d,
    foot[2] + way[2] * d,
  ];
  turned(
    m,
    head(1.42 * 0.94),
    way,
    [
      [0, 0.12],
      [0.09, 0.22],
    ],
    tone.deep,
    { sides: 10, hollow: true, loose: true },
  );
  // Something pale is caught in the hollow end of it.
  const cup = head(1.42);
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
  turned(
    m,
    ear,
    way,
    [
      [0, 0.1],
      [0.5, 0.12],
      [1.05, 0.2],
      [1.5, 0.36],
      [1.85, 0.62],
      [2.05, 0.95],
      [2.1, 1.02],
    ],
    tone.alloy,
    { sides: 16, hollow: true },
  );
  // Where an ear goes: worn bright.
  turned(
    m,
    [ear[0] - way[0] * 0.08, ear[1] - way[1] * 0.08, ear[2] - way[2] * 0.08],
    way,
    [
      [0, 0.15],
      [0.09, 0.17],
    ],
    tone.bright,
    { sides: 12 },
  );
  const turn = Math.atan2(way[0], way[2]);
  const hold = mix(ear, [ear[0] + way[0], ear[1] + way[1], ear[2] + way[2]], 0.85);
  for (let i = 0; i < 3; i++) {
    const a = turn + PI / 6 + (i * 2 * PI) / 3;
    const [fx, fz] = [hold[0] + 0.72 * sin(a), hold[2] + 0.72 * cos(a)];
    m.beam([fx, footing(world, fx, y, fz) - 0.25, fz], hold, 0.09, 0.12, tone.deep);
  }
  // Somebody stood here for a long time.
  m.block(put(at, turn, 0, -0.03, -1.5), [0.62, 0.1, 0.45], 0x4a5568, { turn });
  for (const u of [-0.2, 0.2])
    m.block(put(at, turn, u, 0.075, -1.5), [0.1, 0.012, 0.24 + 0.02 * roll(u)], tone.basalt, {
      turn,
      bevel: 0,
      loose: true,
    });
  return m.build('sounding-ledge', services, metal());
}

export const inTheFall: readonly Piece[] = [
  { at: reel.at, near: round(reel.at[0], reel.at[2], 130, -352, -200), lay: layReel },
  { at: lead, near: round(lead[0], lead[2], 120, -445, -300), lay: layLead },
  { at: horn.at, near: round(horn.at[0], horn.at[2], 130, -445, -345), lay: layLedge },
];

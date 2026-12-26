import type { Vec3 } from '../../contracts';
import { hoop } from '../city/hoop';
import { rows, type Surface } from '../city/laid';
import { carved, Mason, roll, tone, type CityServices } from '../city/mason';
import { pierced } from '../city/pierced';
import { relief } from '../city/relief';
import { put } from '../city/stands';
import { limb, turned } from '../city/turned';
import { outline, oval, upright } from '../city/upright';
import { glowing } from '../glow';
import { anchor, bridge, choice, gallery, mast, outcomes, piers, release, ring } from './plan';

const { abs, cos, hypot, max, PI, sin, sqrt } = Math;
export const dark = {
  mass: 0x4c4944,
  deep: 0x25272f,
  face: 0x5f5b50,
  worn: 0x7d7862,
  sage: 0x899c68,
} as const;
const [x0, y0, z0] = ring.at;
const polar = (a: number, r: number, y = 0): Vec3 => [x0 + r * cos(a), y0 + y, z0 + r * sin(a)];

/** Ways off the ring that have to stay open: angle and half width. */
const gaps = [
  [PI / 2 - 0.13, 0.17],
  [0, 0.17],
  [PI - 0.34, 0.2],
] as const;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const apart = (a: number, b: number) => abs(((a - b + 5 * PI) % (2 * PI)) - PI);
const paving = [dark.mass, 0x565247, dark.face, 0x68624f] as const;

/** Rings of dressed stone round a well of light. Their joints curve as they do in an iris. */
function pavement(m: Mason, lights: Mason) {
  const bands = [
    [7.6, 10.4, 19],
    [10.45, 14.18, 23],
    [14.32, 18.4, 29],
    [18.45, 22.4, 34],
  ] as const;
  const swirl = (r: number) => 0.42 * ((r - 7.6) / 14.8) ** 1.25;
  for (const [k, [r0, r1, n]] of bands.entries()) {
    const edges = Array.from(
      { length: n },
      (_, i) => ((i + 0.46 * (roll(i, k, 3) - 0.5) + k * 0.37) * 2 * PI) / n,
    );
    edges.push((edges[0] ?? 0) + 2 * PI);
    for (let i = 0; i < n; i++) {
      const [a, b] = [edges[i] ?? 0, edges[i + 1] ?? 0];
      const drop = -0.03 * roll(i, k, 7);
      const at = (level: number, by: number): Vec3[] => {
        const [near, far] = [r0 + by, r1 - by];
        const across = [0, 1, 2].map((j) => mix(near, far, j / 2));
        const [left, right] = [(r: number) => a + by / r, (r: number) => b - by / r];
        const middle = (r: number, t: number) => mix(left(r), right(r), t) + swirl(r);
        return [
          ...across.map((r) => polar(middle(r, 0), r, level)),
          polar(middle(far, 1 / 3), far, level),
          polar(middle(far, 2 / 3), far, level),
          ...[...across].reverse().map((r) => polar(middle(r, 1), r, level)),
          polar(middle(near, 2 / 3), near, level),
          polar(middle(near, 1 / 3), near, level),
        ];
      };
      const own = roll(i, k, 11);
      m.loft(
        [at(k === 3 ? -2.6 : -0.3, 0.012), at(drop - 0.03, 0.012), at(drop, 0.045)],
        [own > 0.93 ? dark.worn : (paving[Math.floor(own * 4.2)] ?? dark.face)],
        { open: true },
      );
    }
  }
  // The bed under it.
  for (let i = 0; i < 40; i++) {
    const [a, b] = [(i * PI) / 20, ((i + 1) * PI) / 20];
    m.face(
      [polar(b, 7.3, -0.14), polar(b, 22.4, -0.14), polar(a, 22.4, -0.14), polar(a, 7.3, -0.14)],
      0x1d1c1e,
    );
    if (i % 2) continue;
    // A thin line of light lies in the joint between two rings.
    for (const [c, d] of [
      [a, (a + b) / 2],
      [(a + b) / 2, b],
    ] as const)
      lights.face(
        [
          polar(d, 14.19, -0.01),
          polar(d, 14.31, -0.01),
          polar(c, 14.31, -0.01),
          polar(c, 14.19, -0.01),
        ],
        0xdad691,
        [1],
        true,
      );
  }
  // The lip of the well.
  m.chain(
    Array.from({ length: 49 }, (_, i) =>
      (
        [
          [7.12, -1.7],
          [7.12, 0.24],
          [7.24, 0.4],
          [7.42, 0.42],
          [7.6, 0.32],
          [7.68, -0.1],
        ] as const
      ).map(([r, h]) => polar((i * PI) / 24, r, h)),
    ),
    (i) => (i % 8 < 7 ? tone.alloy : tone.bright),
  );
  // Light far down in the well.
  for (let i = 0; i < 32; i++) {
    const [a, b] = [(i * PI) / 16, ((i + 1) * PI) / 16];
    lights.face(
      [polar(a, 0, -1.6), polar(b, 7.2, -1.6), polar(a, 7.2, -1.6)],
      i % 2 ? 0xf0dc90 : 0xe2c878,
    );
    m.face([polar(a, 7.2, -1.62), polar(b, 7.2, -1.62), polar(b, 0, -1.62)], dark.deep);
  }
}

/** Radius of the low wall along the edge. */
const EDGE = 22.72;
/** The low wall between the ways in. It rises into the foot of every blade. */
function kerb(m: Mason) {
  const ends = [...gaps].sort(([a], [b]) => a - b);
  ends.forEach(([at, half], i) => {
    const [next, wide] = ends[i + 1] ?? [(ends[0]?.[0] ?? 0) + 2 * PI, ends[0]?.[1] ?? 0];
    const [from, to] = [at + half, next - wide];
    const middle = (from + to) / 2;
    pierced(m, (u, h, v) => polar(middle + u / EDGE, EDGE + v, h), {
      ...{ half: ((to - from) / 2) * EDGE, deep: 0.3, foot: -1.1, skirt: 0.16, seed: 3 + i },
      top: (u) => {
        const near = Math.min(...piers.map((pier) => apart(pier, middle + u / EDGE)));
        return 0.42 + 0.9 * Math.exp(-((near / 0.105) ** 2));
      },
      levels: [-1.1, -0.2, 0.42],
      ...{ wide: [2, 3.8], straight: 1.3, head: dark.face },
      paints: [dark.deep, 0x33343a, dark.mass],
    });
  });
}

/**
 * The blades that the outer threads are made fast to. They lean out against the pull, as whoever
 * holds a rope does, and all of them are swept to the same side. One has lost its head.
 */
function blades(m: Mason, lights: Mason) {
  for (const [i, turn] of piers.entries()) {
    const broken = i === 3;
    const full = 10.6 + 1.7 * roll(i, 4, 9);
    const top = broken ? 7.1 : full;
    const [end, long] = [0.8, 2.2];
    const place: Surface = (s, up, out) => {
      const all = 2 * (2 * end + long);
      const { t, side, nose } = outline(((s % all) + all) % all, end, long);
      const k = max(0, up) / full;
      const flare = Math.exp(-max(0, up) / 0.8);
      const thick = mix(0.6, 0.27, k ** 0.7) + 0.3 * flare;
      // Broadest above the middle, like the blade of an oar.
      const wide = 1.02 + 0.78 * sin(PI * Math.min(1, k * 0.92) ** 1.5) ** 1.4 + 0.5 * flare;
      const round = Math.min(thick, wide * 0.6);
      const across = (2 * t - 1) * (wide - round) + nose * (round + out);
      const on = 21.72 + 3.1 * k ** 2.3 - side * (thick + out);
      const aside = 1.7 * k ** 2;
      // Its head is cut on the slant.
      const lift = 1.05 * k ** 5 * (across / wide) + (broken ? 0.5 * k ** 3 * (across / wide) : 0);
      const [c, d] = [cos(turn), sin(turn)];
      const [r, w] = [on, aside + across];
      return [x0 + r * c - w * d, y0 + up + lift, z0 + r * d + w * c];
    };
    const courses = [-0.6, 0.75, 2.05, 3.5, 4.7, 5.9, 7.1, 8.5, full].filter((h) => h <= top);
    upright(m, place, {
      ...{ half: oval(end, long, 3, 3), rows: rows(...courses), seed: 20 + i, wide: [1.5, 2.8] },
      ...{ joint: 0.015, edge: 0.05, deep: 0.06, proud: 0.05, lost: 0 },
      colour: (row, chance) =>
        row === 0
          ? dark.deep
          : ([0x34353b, dark.mass, 0x403e40, 0x565247][Math.floor(chance * 3.99)] ?? 0),
      head: () => dark.worn,
    });
    // A line of light down the side that looks in.
    const inner = end + long / 2;
    const line = (h: number, w: number, out: number) => place(inner + w, h, out);
    lights.chain(
      Array.from({ length: 7 }, (_, k) => {
        const h = mix(1.2, 4.9, k / 6);
        return [
          line(h, -0.05, -0.05),
          line(h, -0.05, 0.05),
          line(h, 0.05, 0.05),
          line(h, 0.05, -0.05),
        ];
      }),
      () => 0xdad691,
      { loose: true },
    );
    // A bow of metal holds the threads clear of the stone.
    const bow = Array.from({ length: 11 }, (_, k): Vec3 => {
      const t = k / 5 - 1;
      return polar(turn + 0.036 * t, 21.4 + 0.75 * abs(t) ** 3.2, 5.4);
    });
    limb(
      m,
      bow,
      () => [0.09, 0.075],
      [0, 1, 0],
      (k) => (k % 9 ? tone.alloy : tone.bright),
    );
  }
}

/** A spine of metal that comes down through the roof, past what hangs there, to the ring. */
function spine(m: Mason, lights: Mason) {
  const { at, turn } = mast;
  const top = anchor.at[1] + 58;
  const high = top - at[1];
  const place = (u: number, h: number, v: number) => put(at, turn, u, h, v);
  const round = (wide: number, up: number) => ({ wide, deep: wide, up });
  // It stands in a foot of stone that spreads like the root of a tree.
  turned(
    m,
    place,
    [
      round(1.75, -0.3),
      round(1.72, 0.12),
      round(1.38, 0.42),
      round(1.02, 0.95),
      round(0.78, 1.6),
      round(0.66, 2.3),
    ],
    [dark.deep, dark.mass, 0x403e40, dark.mass, 0x403e40],
    { square: 2, sides: 20 },
  );
  for (let i = 0; i < 9; i++) {
    const [a, b] = [(i * high) / 9, ((i + 1) * high) / 9];
    const low = Math.max(2.2, a);
    m.post(put(at, turn, 0, low, 0), 0.46, 0.4, b - low, tone.alloy, 14);
    // A collar where two lengths of it meet.
    for (const h of i ? [b] : [2.3, b])
      turned(
        m,
        place,
        [
          round(0.44, h - 0.55),
          round(0.6, h - 0.3),
          round(0.74, h - 0.02),
          round(0.7, h + 0.1),
          round(0.44, h + 0.3),
        ],
        [tone.alloy, tone.bright, tone.bright, tone.alloy],
        { square: 2, sides: 16 },
      );
    for (const s of [-1, 1])
      lights.beam(
        put(at, turn, s * 0.47, a + 2, 0),
        put(at, turn, s * 0.43, b - 1, 0),
        0.05,
        0.07,
        0xcfe0e8,
        {
          loose: true,
        },
      );
  }
  m.mark('hollow_external_reference_port');
  // Its port: a sloping plate with a long row of notches, and one of them by itself at the end.
  const plate = (wide: number, deep: number, up: number) => ({ wide, deep, up, on: 1.785 - deep });
  turned(
    m,
    place,
    [
      plate(0.78, 0.6, -0.1),
      plate(0.76, 0.52, 0.3),
      plate(0.74, 0.34, 0.9),
      plate(0.8, 0.26, 1.2),
      { ...plate(0.84, 0.2, 1.8), tilt: [0.07, 0] },
    ],
    [dark.deep, dark.mass, dark.deep, dark.deep],
    { square: 12, sides: 28 },
  );
  for (let i = 0; i < 17; i++)
    m.block(
      put(at, turn, -0.62 + i * 0.066, 1.5, 1.79),
      [0.012, i % 4 ? 0.09 : 0.15, 0.02],
      tone.bright,
      { turn, bevel: 0, loose: true },
    );
  m.block(put(at, turn, 0.62, 1.5, 1.79), [0.026, 0.2, 0.024], 0x94fffa, {
    turn,
    bevel: 0,
    loose: true,
  });
}

/** Where the pale stalks grow, at the end of the way in. They lean to the light. */
export const bloomsAt: Vec3 = [-155, -197.8, 304];
function blooms(m: Mason, lights: Mason) {
  const [x, y, z] = bloomsAt;
  const away = hypot(anchor.at[0] - x, anchor.at[2] - z);
  const [ux, uz] = [(anchor.at[0] - x) / away, (anchor.at[2] - z) / away];
  for (let i = 0; i < 17; i++) {
    const a = i * 2.39996;
    const far = 0.25 + 1.35 * sqrt((i + 0.5) / 17);
    const high = 0.42 + 0.16 * sin(i * 5.3);
    const [px, pz] = [x + far * cos(a), z + far * sin(a)];
    const floor = y - 0.05 + 0.05 * (pz - z);
    const at = (h: number, out = 0, b = 0): Vec3 => [
      px + ux * 0.16 * h * h * 3 + out * cos(b),
      floor + h,
      pz + uz * 0.16 * h * h * 3 + out * sin(b),
    ];
    m.rod(at(-0.12), at(high * 0.6), 0.016, 0xc9c6ae, { sides: 5 });
    m.rod(at(high * 0.6), at(high), 0.013, 0xdedbc4, { sides: 5 });
    for (let k = 0; k < 9; k++) {
      const b = (k * 2 * PI) / 9 + i;
      lights.rod(at(high), at(high + 0.13, 0.075, b), 0.006, 0xf0e4b4, { sides: 3 });
      lights.rod(at(high + 0.13, 0.075, b), at(high + 0.18, 0.1, b), 0.004, 0xfff0c4, { sides: 3 });
    }
  }
}

/** A frame behind each row of stands: a shut hoop on one side, and one that is open on the other. */
function frames(m: Mason) {
  for (const [side, { latch, stands }] of [bridge, release].entries()) {
    const { at, turn } = latch;
    const place = (u: number, h: number, v: number) => put(at, turn, u, h, v);
    // One stone carries the hoop.
    turned(
      m,
      place,
      [
        { wide: 1.3, deep: 0.5, up: -0.2, on: -0.75 },
        { wide: 1.27, deep: 0.48, up: 0.1, on: -0.75 },
        { wide: 0.8, deep: 0.3, up: 0.28, on: -0.75 },
        { wide: 0.45, deep: 0.2, up: 0.55, on: -0.75 },
        { wide: 0.5, deep: 0.21, up: 0.8, on: -0.75 },
        { wide: 0.62, deep: 0.23, up: 0.95, on: -0.75 },
      ],
      [dark.deep, 0x403e40, dark.mass],
      { sides: 20 },
    );
    const parts = side ? 34 : 42;
    hoop(
      m,
      (a, out, off) =>
        put(at, turn, (1.25 + out) * cos(a), 2.1 + (1.25 + out) * sin(a), -0.75 + off),
      {
        ...{ from: side ? 1.44 : 0.3, to: 2 * PI + 0.3, parts, thick: 0.12, wide: 0.14 },
        colour: (i) => (i % 9 ? tone.alloy : tone.bright),
      },
    );
    for (const { at: foot, turn: way } of stands)
      turned(
        m,
        (u, h, v) => put(foot, way, u, h, v),
        [
          { wide: 0.84, deep: 0.8, up: -0.1, on: 0.1 },
          { wide: 0.83, deep: 0.79, up: 0.05, on: 0.1 },
          { wide: 0.76, deep: 0.72, up: 0.1, on: 0.1 },
        ],
        [dark.face],
        { sides: 22 },
      );
  }
}

const plinth = (m: Mason, at: Vec3, turn: number, wide = 2) => {
  turned(
    m,
    (u, h, v) => put(at, turn, u, h, v),
    [
      { wide: wide + 0.25, deep: 0.95, up: -2.2 },
      { wide: wide + 0.1, deep: 0.8, up: -0.6 },
      { wide, deep: 0.68, up: -0.04 },
      { wide: wide - 0.06, deep: 0.62, up: 0.02 },
    ],
    [dark.deep, 0x33343a, dark.mass],
    { square: 5, sides: 24 },
  );
};

function pictures(m: Mason, lights: Mason) {
  const dots = (
    pen: Parameters<Parameters<typeof relief>[4]>[0],
    u: number,
    n: number,
    v: number,
  ) => {
    for (let k = 0; k < n; k++) pen.ring(0.05, tone.bright, [u, v + k * 0.17], 6);
  };
  // Two circuits, side by side: one goes up in steps, and one down.
  m.mark('hollow_dual_choice_diagram');
  relief(m, choice.at, choice.turn, { wide: 4.4, high: 2.6, stone: dark.mass }, (pen) => {
    for (const s of [-1, 1]) {
      const at = s * 1.08;
      for (let i = 0; i < 4; i++) dots(pen, at - 0.54 + i * 0.36, s < 0 ? i + 1 : 4 - i, -0.3);
      pen.line([
        [at - 0.8, -0.52],
        [at + 0.8, -0.52],
      ]);
      if (s < 0) pen.ring(0.86, tone.pale, [at, -0.02], 26);
      else
        pen.line(
          Array.from({ length: 24 }, (_, i) => {
            const a = 0.75 + (i * (2 * PI - 0.9)) / 23;
            return [at + 0.86 * sin(a), -0.02 + 0.86 * cos(a)] as const;
          }),
          tone.pale,
        );
    }
  });
  // What comes of either. Neither is larger, or brighter, or first.
  m.mark('hollow_counterweight_inscription');
  relief(m, outcomes.at, outcomes.turn, { wide: 4.4, high: 2.8, stone: dark.mass }, (pen) => {
    pen.ring(0.86, tone.pale, [-1.08, 0], 26);
    pen.ring(0.3, tone.bright, [-1.08, 0], 6);
    for (let i = 0; i < 10; i++) {
      const a = (i * PI) / 5;
      pen.line(
        [
          [-1.08 + 0.42 * cos(a), 0.42 * sin(a)],
          [-1.08 + 0.72 * cos(a), 0.72 * sin(a)],
        ],
        tone.bright,
        0.035,
      );
    }
    for (let i = 0; i < 9; i++) {
      const [u, v] = [1.08 + 0.8 * sin(i * 2.4) * (0.4 + i / 14), 0.35 + 0.6 * cos(i * 2.4)];
      for (const [p, q] of [
        [0.08, 0],
        [0, 0.08],
      ] as const)
        pen.line(
          [
            [u - p, v - q],
            [u + p, v + q],
          ],
          tone.bright,
          0.028,
        );
    }
    for (let i = 0; i < 7; i++) {
      const u = 0.66 + i * 0.14;
      pen.line(
        [
          [u, -0.85],
          [u + 0.05 * sin(i * 2), -0.5],
          [u - 0.04, -0.15 + 0.1 * (i % 3)],
        ],
        tone.pale,
        0.035,
      );
    }
  });

  const { meter, table, lens, vigil } = gallery;
  // Four waves, each twice as quick as the last, and what goes with each of them.
  m.mark('hollow_binding_harmonic_table');
  plinth(m, table.at, table.turn, 2.4);
  relief(m, table.at, table.turn, { wide: 4.6, high: 3.2, stone: dark.face }, (pen) => {
    for (let i = 0; i < 4; i++) {
      const v = 1 - i * 0.62;
      pen.wave(-1.95, 0.6, (u) => v + 0.2 * sin((u + 1.95) * 2.46 * 2 ** i * 0.5));
      pen.line(
        [
          [0.8, v],
          [1.12, v],
        ],
        tone.pale,
      );
    }
    pen.line([
      [1.6, 1.24],
      [1.6, 0.8],
      [1.5, 0.92],
      [1.6, 0.8],
      [1.7, 0.92],
    ]);
    for (const [u, v] of [
      [-0.13, -0.13],
      [0.13, -0.13],
      [-0.13, 0.13],
      [0.13, 0.13],
    ] as const)
      pen.ring(0.08, tone.bright, [1.6 + u, 0.38 + v], 6);
    pen.line([
      [1.3, -0.1],
      [1.6, -0.24],
      [1.9, -0.52],
    ]);
    pen.ring(0.2, tone.bright, [1.6, -0.86], 12);
  });
  // Listeners in a ring who cannot see the line outside it, and one hand on that line.
  m.mark('hollow_vigil_harmony_glyphs');
  plinth(m, vigil.at, vigil.turn, 2.4);
  relief(m, vigil.at, vigil.turn, { wide: 4, high: 3, stone: dark.face }, (pen) => {
    pen.ring(0.95, tone.pale, [-0.45, 0], 28);
    for (let i = 0; i < 11; i++) {
      const a = (i * 2 * PI) / 11;
      pen.line([
        [-0.45 + 0.5 * cos(a), 0.5 * sin(a)],
        [-0.45 + 0.78 * cos(a), 0.78 * sin(a)],
      ]);
      pen.ring(0.05, tone.bright, [-0.45 + 0.42 * cos(a), 0.42 * sin(a)], 6);
    }
    pen.line(
      [
        [1.1, -1.15],
        [1.1, 1.15],
      ],
      tone.bright,
      0.07,
    );
    pen.line([
      [1.66, -0.5],
      [1.5, -0.1],
      [1.14, 0.02],
    ]);
    pen.ring(0.07, tone.bright, [1.7, -0.6], 8);
  });
  // A dial with two hands that do not agree.
  {
    const { at, turn } = meter;
    for (const part of [m, lights]) part.mark('hollow_internal_drift_meter');
    plinth(m, at, turn, 1.3);
    turned(
      m,
      (u, h, v) => put(at, turn, u, h, v),
      [
        { wide: 0.86, deep: 0.5, up: -0.1 },
        { wide: 0.84, deep: 0.48, up: 0.14 },
        { wide: 0.5, deep: 0.27, up: 0.45, aside: 0.03 },
        { wide: 0.4, deep: 0.2, up: 0.75, aside: 0.04 },
        { wide: 0.55, deep: 0.21, up: 1.02, aside: 0.02 },
        { wide: 0.78, deep: 0.19, up: 1.22 },
      ],
      [dark.mass, 0x565247, dark.mass],
      { sides: 20 },
    );
    // A rim that is thickest where it rests.
    m.chain(
      Array.from({ length: 41 }, (_, i) => {
        const a = (i * PI) / 20 - PI / 2;
        const thick = 0.12 + 0.1 * ((1 - sin(a)) / 2) ** 2;
        return (
          [
            [0, -0.11],
            [thick, -0.11],
            [thick + 0.05, 0],
            [thick, 0.11],
            [0, 0.11],
            [-0.04, 0],
          ] as const
        ).map(([out, side]) =>
          put(at, turn, (0.94 + out) * cos(a), 2.2 + (0.94 + out) * sin(a), side),
        );
      }),
      (i) => (i % 10 ? tone.alloy : tone.bright),
    );
    for (let i = 0; i < 24; i++) {
      const a = (i * PI) / 12;
      if (i % 2)
        lights.block(
          put(at, turn, 0.88 * cos(a), 2.2 + 0.88 * sin(a), 0.05),
          [0.02, 0.02, 0.02],
          0xdad691,
          {
            turn,
            loose: true,
            bevel: 0,
          },
        );
    }
  }
  // A cradle for the ball of glass.
  {
    const { at, turn } = lens;
    lights.mark(null);
    m.mark('hollow_metric_veil_projection');
    plinth(m, at, turn, 1.2);
    const round = (wide: number, high: number) => ({ wide, deep: wide, up: high });
    const place = (u: number, h: number, v: number) => put(at, turn, u, h, v);
    turned(
      m,
      place,
      [
        round(1.04, -0.05),
        round(1.02, 0.14),
        round(0.78, 0.24),
        round(0.6, 0.38),
        round(0.4, 0.42),
      ],
      [dark.mass, dark.face],
      { square: 2, sides: 22 },
    );
    turned(
      m,
      place,
      [round(0.36, 0.4), round(0.2, 0.55), round(0.15, 0.75), round(0.22, 0.98), round(0.12, 1.02)],
      [tone.alloy],
      { square: 2, sides: 16 },
    );
    // The glass is `up` over the ground, and a hoop holds it from below.
    const [up, r] = [2.2, 0.92];
    const under = -0.5;
    const held = sqrt(r * r - under * under) + 0.04;
    hoop(
      m,
      (a, out, side) =>
        put(at, turn, (held + out) * cos(a), up + under + side, (held + out) * sin(a)),
      { parts: 28, thick: 0.045, wide: 0.065, colour: () => tone.alloy, loose: true },
    );
    // And one that stands on edge all the way round, as on a globe.
    hoop(
      m,
      (a, out, side) => {
        const [c, d] = [(0.99 + out) * cos(a), (0.99 + out) * sin(a)];
        return put(at, turn, 0.42 * c + 0.9 * side, up + d, -0.9 * c + 0.42 * side);
      },
      {
        ...{ parts: 28, thick: 0.035, wide: 0.055, loose: true },
        colour: (i) => (i % 7 ? tone.alloy : tone.bright),
      },
    );
    // Three arms that open like the petals round the well.
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * PI) / 3 + 0.4;
      const arm = [
        [0.5, 0.3],
        [0.86, 0.62],
        [1.08, 1.06],
        [1.05, 1.46],
        [held + 0.04, up + under + 0.12],
      ] as const;
      limb(
        m,
        arm.map(([r, h]) => put(at, turn, r * cos(a), h, r * sin(a))),
        (t) => [0.11 - 0.05 * t, 0.06],
        [cos(turn) * sin(a) - sin(turn) * cos(a), 0, -sin(turn) * sin(a) - cos(turn) * cos(a)],
        () => dark.worn,
      );
      m.block(
        put(at, turn, (held + 0.02) * cos(a), up + under + 0.06, (held + 0.02) * sin(a)),
        [0.08, 0.13, 0.1],
        tone.bright,
        { turn: turn - a, loose: true, bevel: 0.03 },
      );
    }
  }
  m.mark(null);
}

export function buildRing(services: CityServices): (() => void)[] {
  const [m, lights] = [new Mason(), new Mason()];
  pavement(m, lights);
  kerb(m);
  blades(m, lights);
  for (const part of [m, lights]) part.mark('hollow_external_reference_mast');
  spine(m, lights);
  for (const part of [m, lights]) part.mark(null);
  blooms(m, lights);
  frames(m);
  pictures(m, lights);
  return [
    m.build('hollow-ring', services, carved(0x16140f)),
    lights.build('hollow-ring-lights', services, glowing({ base: 0.5, swing: 1.1 })),
  ];
}

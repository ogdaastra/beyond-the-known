import type { Vec3 } from '../../contracts';
import { hoop } from '../city/hoop';
import { Mason, stone, tone, type CityServices } from '../city/mason';
import { relief } from '../city/relief';
import { put } from '../city/stands';
import { glowing } from '../glow';
import { anchor, bridge, choice, gallery, mast, outcomes, release, ring } from './plan';

const { abs, cos, hypot, PI, sin, sqrt } = Math;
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
const open = (a: number, more = 0) =>
  gaps.some(([at, half]) => abs(((a - at + 3 * PI) % (2 * PI)) - PI) < half + more);

/** Rings of dressed stone round a well of light, with eight piers that lean in over it. */
function pavement(m: Mason, lights: Mason) {
  const bands = [
    [7.6, 10.4, 20, dark.face],
    [10.5, 14.2, 28, dark.mass],
    [14.3, 18.4, 36, dark.face],
    [18.5, 22.4, 40, dark.mass],
  ] as const;
  for (const [k, [r0, r1, n, colour]] of bands.entries())
    for (let i = 0; i < n; i++) {
      const a = ((i + (k % 2) * 0.5) * 2 * PI) / n;
      const b = a + (2 * PI) / n;
      const joint = 0.02 / r0;
      const drop = -0.012 * ((i * 7 + k * 3) % 4);
      const at = (level: number): Vec3[] => [
        polar(a + joint, r0, level),
        polar(a + joint, r1, level),
        polar((a + b) / 2, r1 + 0.03, level),
        polar(b - joint, r1, level),
        polar(b - joint, r0, level),
        polar((a + b) / 2, r0, level),
      ];
      m.loft([at(-2.6), at(drop)], [(i + k) % 5 ? colour : dark.worn], { open: true });
    }
  for (let i = 0; i < 40; i++) {
    const a = (i * PI) / 20;
    if (!(i % 2))
      lights.beam(polar(a, 14.25, 0.012), polar(a + PI / 20, 14.25, 0.012), 0.07, 0.02, 0xdad691, {
        loose: true,
      });
    if (!open(a + PI / 40, 0.04))
      hoop(m, (turn, out, side) => polar(turn, 22.7 + out, 0.24 + side), {
        ...{ from: a, to: a + PI / 20, parts: 1, thick: 0.35, wide: 0.475, bevel: 0.1 },
        colour: () => dark.deep,
      });
  }
  // The lip of the well.
  hoop(m, (turn, out, side) => polar(turn, 7.4 + out, 0.1 + side), {
    ...{ parts: 40, thick: 0.25, wide: 0.31, bevel: 0.12 },
    colour: (i) => (i % 5 ? tone.alloy : tone.bright),
  });
  // Light far down in the well.
  for (let i = 0; i < 16; i++) {
    const [a, b] = [(i * PI) / 8, ((i + 1) * PI) / 8];
    lights.face(
      [polar(a, 0, -1.6), polar(b, 7.2, -1.6), polar(a, 7.2, -1.6)],
      i % 2 ? 0xf0dc90 : 0xe2c878,
    );
    m.face([polar(a, 7.2, -1.62), polar(b, 7.2, -1.62), polar(b, 0, -1.62)], dark.deep);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4 + 0.02;
    if (open(a, 0.05)) continue;
    // Each of them is four stones, one on another, every one further in.
    const spine = [
      [21.6, -0.5, 1.5],
      [21.9, 2.6, 1.25],
      [21.4, 5.4, 1],
      [19.9, 8, 0.74],
      [17.6, 10, 0.4],
    ] as const;
    m.loft(
      spine.map(([r, y, w]) => [
        polar(a - w / 24, r + w * 0.7, y),
        polar(a + w / 24, r + w * 0.7, y),
        polar(a + w / 24, r - w * 0.7, y + 0.2),
        polar(a - w / 24, r - w * 0.7, y + 0.2),
      ]),
      [dark.deep, dark.mass, dark.deep, dark.mass],
    );
    lights.beam(polar(a, 20.6, 1.2), polar(a, 20.5, 5.2), 0.12, 0.08, 0xdad691, { loose: true });
    m.block(polar(a, 21.5, 5.4), [1.05, 0.16, 0.9], tone.alloy, { turn: -a });
  }
}

/** A spine of metal that comes down through the roof, past what hangs there, to the ring. */
function spine(m: Mason, lights: Mason) {
  const { at, turn } = mast;
  const top = anchor.at[1] + 58;
  const high = top - at[1];
  m.block(put(at, turn, 0, 0.6, 0), [1.5, 0.75, 1.5], dark.deep, { turn, taper: 0.16 });
  m.block(put(at, turn, 0, 1.75, 0), [1.05, 0.6, 1.05], tone.alloy, { turn, taper: 0.1 });
  for (let i = 0; i < 9; i++) {
    const [a, b] = [(i * high) / 9, ((i + 1) * high) / 9];
    m.post(put(at, turn, 0, Math.max(1.6, a), 0), 0.46, 0.4, b - Math.max(1.6, a), tone.alloy, 8);
    m.block(put(at, turn, 0, b, 0), [0.72, 0.4, 0.72], tone.bright, { turn: turn + i * 0.4 });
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
  m.block(put(at, turn, 0, 1.2, 1.5), [0.8, 0.62, 0.3], dark.deep, { turn, taper: 0.12 });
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
    m.block(put(at, turn, 0, 0.14, -0.2), [1.5, 0.16, 0.9], dark.deep, { turn });
    const parts = side ? 23 : 28;
    hoop(
      m,
      (a, out, off) =>
        put(at, turn, (1.25 + out) * cos(a), 2.1 + (1.25 + out) * sin(a), -0.75 + off),
      {
        ...{ from: side ? 1.44 : 0.3, to: 2 * PI + 0.3, parts, thick: 0.12, wide: 0.14 },
        colour: (i) => (i % 6 ? tone.alloy : tone.bright),
      },
    );
    for (const { at: foot, turn: way } of stands)
      m.block(put(foot, way, 0, 0.05, 0.1), [0.8, 0.07, 0.75], dark.worn, { turn: way });
  }
}

const plinth = (m: Mason, at: Vec3, turn: number, wide = 2) => {
  m.block(put(at, turn, 0, -1.1, 0), [wide, 1.12, 0.7], dark.deep, { turn, taper: 0.08 });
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
    m.block(put(at, turn, 0, 0.6, 0), [0.7, 0.65, 0.45], dark.mass, { turn, taper: 0.2 });
    hoop(
      m,
      (a, out, side) => put(at, turn, (1.05 + out) * cos(a), 2.2 + (1.05 + out) * sin(a), side),
      {
        ...{ parts: 30, thick: 0.15, wide: 0.12 },
        colour: (i) => (i % 6 ? tone.alloy : tone.bright),
      },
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
    m.post(put(at, turn, 0, 0, 0), 1.02, 0.94, 0.16, dark.mass, 14);
    m.post(put(at, turn, 0, 0.16, 0), 0.8, 0.66, 0.2, dark.face, 14);
    m.post(put(at, turn, 0, 0.36, 0), 0.34, 0.2, 0.62, tone.alloy, 10);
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
      for (let k = 1; k < arm.length; k++) {
        const [p, q] = [arm[k - 1], arm[k]];
        if (!p || !q) continue;
        m.beam(
          put(at, turn, p[0] * cos(a), p[1], p[0] * sin(a)),
          put(at, turn, q[0] * cos(a), q[1], q[0] * sin(a)),
          0.2 - 0.03 * k,
          0.1,
          dark.worn,
        );
      }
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
  for (const part of [m, lights]) part.mark('hollow_external_reference_mast');
  spine(m, lights);
  for (const part of [m, lights]) part.mark(null);
  blooms(m, lights);
  frames(m);
  pictures(m, lights);
  return [
    m.build('hollow-ring', services, stone(0x16140f)),
    lights.build('hollow-ring-lights', services, glowing({ base: 0.5, swing: 1.1 })),
  ];
}

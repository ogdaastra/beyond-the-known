import type { Vec2, Vec3 } from '../../contracts';
import type { Mason } from '../city/mason';
import { put } from '../city/stands';
import { strap, track, voussoirs, type Outline } from '../city/voussoirs';
import { marks } from '../marks';
import { pegs, seat } from './plan';
import { old, pick } from './stone';

const { cos, max, PI, sin } = Math;
const dark = 0x10171c;

/** A sloping stone where people went into the water, with a peg for each of the fifteen. */
export function buildPegs(m: Mason) {
  const { at, turn } = pegs;
  const [wide, deep, front, back] = [0.98, 0.62, 0.36, 1.14] as const;
  const tilt = Math.atan2(back - front, 2 * deep);
  // A corner of it, with the face `lift` below where it ends up.
  const ring = (inset: number, level: (v: number) => number): Vec3[] =>
    (
      [
        [-1, -1],
        [-1, 1],
        [1, 1],
        [1, -1],
      ] as const
    ).map(([u, v]) => {
      const z = v * (deep - inset);
      // One end has sunk a little, and nobody has set it straight.
      return put(at, turn, u * (wide - inset), level(z) - 0.03 * u, z);
    });
  const face = (v: number) => front + ((deep - v) / (2 * deep)) * (back - front);
  m.within([at[0], at[2]], () => {
    m.loft(
      [
        ring(-0.05, () => -0.7),
        ring(-0.03, () => 0.1),
        ring(0, (v) => face(v) - 0.05),
        ring(0.05, face),
      ],
      [old.deep, old.slate, old.mid],
    );
  });
  /** Across, up the slope from its middle, and out from it. */
  const on = (u: number, s: number, h: number): Vec3 =>
    put(
      at,
      turn,
      u,
      face(0) - 0.03 * (u / wide) + s * sin(tilt) + h * cos(tilt),
      h * sin(tilt) - s * cos(tilt),
    );
  const hole = (u: number, s: number, r: number) => {
    m.within([at[0], at[2]], () => {
      for (const [far, h, colour] of [
        [r + 0.022, 0.004, old.alloy],
        [r, 0.008, dark],
      ] as const)
        m.outward(
          Array.from({ length: 10 }, (_, i) => {
            const a = (i * PI) / 5;
            return on(u + far * cos(a), s + far * sin(a), h);
          }),
          on(u, s, -1),
          colour,
          1,
          true,
        );
    });
  };
  Object.values(marks).forEach((strokes, i) => {
    const [u, s] = [((i % 5) - 2) * 0.35, 0.52 - Math.floor(i / 5) * 0.32] as const;
    // No two stand quite as deep, or quite as straight.
    const high = 0.13 + 0.05 * pick(i, 2, 5);
    const lean = 0.03 * (pick(i, 7, 1) - 0.5);
    hole(u, s, 0.034);
    m.rod(on(u, s, -0.05), on(u + lean, s, high), 0.02, old.alloy);
    const r = 0.092;
    for (const stroke of strokes)
      stroke.forEach(([a, b], k) => {
        const next = stroke[k + 1];
        if (next)
          m.beam(
            on(u + lean + r * a, s + r * b, high),
            on(u + lean + r * next[0], s + r * next[1], high),
            0.026,
            0.026,
            old.bright,
            { loose: true },
          );
      });
  });
  // By itself below them, and worn wide: the hole beside the seat.
  hole(0.2, -0.5, 0.06);
  const cut = [
    [-0.2, -0.38],
    [-0.2, -0.5],
    [-0.02, -0.5],
    [-0.02, -0.61],
  ] as const;
  cut.forEach(([u, s], k) => {
    const next = cut[k + 1];
    if (next)
      m.beam(on(u, s, 0), on(next[0], next[1], 0), 0.026, 0.02, old.bright, { loose: true });
  });
}

/** The outline of a foot, longer than ours, with its toes towards `way`. */
const foot = (r: number, way: number) =>
  Array.from({ length: 20 }, (_, i) => {
    const a = (i * PI) / 10;
    const [across, along] = [sin(a), cos(a)];
    // Broad at the toes, and narrower at the heel.
    const wide = 0.38 + 0.08 * along;
    return [
      r * wide * Math.sign(across) * Math.abs(across) ** 0.55,
      way * r * Math.sign(along) * Math.abs(along) ** 0.8,
    ] as const;
  });

/** A seat for one over the pit, and the stone before it, where two at a time have stood. */
export function buildSeat(m: Mason) {
  const { at, turn } = seat;
  const p = (u: number, h: number, v: number) => put(at, turn, u, h, v);
  /** A block with round corners, `soft` metres of them, whose sides may belly out. */
  const round = (
    [u, v]: readonly [number, number],
    [half, deep]: readonly [number, number],
    soft: number,
    level: (a: number, b: number) => number,
  ) =>
    [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ].flatMap(([s = 1, t = 1], k) =>
      [0.12, 0.5, 0.88].map((part) => {
        const a = ((k + part) * PI) / 2;
        const [x, z] = [
          s * (half - soft) + soft * cos(a) * 1.02,
          t * (deep - soft) + soft * sin(a) * 1.02,
        ];
        return p(u + x, level(x / half, z / deep), v + z);
      }),
    );
  m.within([at[0], at[2]], () => {
    m.loft(
      [
        round([0, 0.02], [0.56, 0.28], 0.12, () => -0.3),
        round([0, 0], [0.5, 0.22], 0.12, () => 0.3),
        round([0, 0], [0.56, 0.27], 0.14, () => 0.41),
      ],
      [old.slate],
    );
    // Sat in until it was hollow, and its front edge is gone.
    const worn = (a: number, b: number) => 0.57 - 0.035 * (1 - a * a) - 0.03 * max(0, b);
    m.loft(
      [
        round([0, 0.01], [0.7, 0.34], 0.15, () => 0.42),
        round([0, 0.01], [0.72, 0.36], 0.16, () => 0.47),
        round([0, 0.01], [0.71, 0.35], 0.16, (a, b) => worn(a, b) - 0.04),
        round([0, 0], [0.64, 0.28], 0.14, worn),
      ],
      [old.pale],
    );
  });
  // The stone at its back bends round whoever sits there, and ends in a slant like the ribs.
  const bent: readonly Vec2[] = [
    [0, -0.1],
    ...[-0.4, -0.72].map((u): Vec2 => [u, -0.1 + 0.42 * u * u]),
    ...[-0.8, -0.8, -0.66].map((u, i): Vec2 => [u, [0.2, 0.28, 0.34][i] ?? 0]),
    ...[-0.36, 0, 0.36].map((u): Vec2 => [u, 0.2 + 0.3 * u * u]),
    ...[0.66, 0.8, 0.8].map((u, i): Vec2 => [u, [0.34, 0.28, 0.2][i] ?? 0]),
    ...[0.72, 0.4].map((u): Vec2 => [u, -0.1 + 0.42 * u * u]),
  ];
  const back = track([p(0, -0.6, -0.6), p(0, 2, -0.72)], [sin(turn), 0, cos(turn)]);
  // Up is along it. +U is one side, and +V the front.
  const outline: Outline = (metres) => {
    const k = 1.05 - 0.07 * metres;
    return [...bent].reverse().map(([u, v]) => [u * k, v * k]);
  };
  voussoirs(m, back, outline, {
    ...{ cuts: [0, 1.86, 2.4], slant: 0.24, bends: 1 },
    colour: (i) => (i ? old.mid : old.slate),
  });
  strap(m, back, outline, { at: 1.86, wide: 0.11, thick: 0.025, colour: old.alloy });
  const top = 0.12;
  m.within([at[0], at[2]], () => {
    m.loft(
      [
        round([0, 1.12], [0.76, 0.84], 0.2, () => -0.5),
        round([0, 1.12], [0.7, 0.8], 0.22, () => top - 0.05),
        round([0, 1.12], [0.65, 0.75], 0.2, () => top),
      ],
      [old.mid],
    );
  });
  m.within([at[0], at[2]], () => {
    for (const [v, way] of [
      [0.76, 1],
      [1.42, -1],
    ] as const)
      for (const u of [-0.17, 0.17])
        // Worn down in steps of shade, darkest where the weight was.
        for (const [r, h, colour] of [
          [0.27, 0.003, 0x4e5a61],
          [0.235, 0.006, 0x3d4950],
          [0.19, 0.009, 0x2d383f],
        ] as const)
          m.outward(
            foot(r, way).map(([a, b]) => p(u + a, top + h, v + b)),
            p(u, -1, v),
            colour,
            1,
            true,
          );
  });
}

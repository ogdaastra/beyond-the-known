import type { Vec3 } from '../../contracts';
import type { Mason } from '../city/mason';
import { put } from '../city/stands';
import { marks } from '../marks';
import { pegs, seat } from './plan';
import { old, pick } from './stone';

const { cos, PI, sin } = Math;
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
  m.block(p(0, 0.17, 0), [0.62, 0.27, 0.28], old.slate, { turn });
  m.block(p(0, 0.5, 0), [0.7, 0.07, 0.34], old.pale, { turn });
  // The stone at its back ends in a slant, like the heads of the ribs.
  const ring = (k: number, level: (u: number) => number): Vec3[] =>
    (
      [
        [-1, -1],
        [-1, 1],
        [1, 1],
        [1, -1],
      ] as const
    ).map(([u, v]) => p(u * 0.78 * k, level(u), -0.52 + v * 0.17 * k));
  m.within([at[0], at[2]], () => {
    m.loft(
      [
        ring(1.06, () => -0.5),
        ring(1, () => 1.3),
        ring(1.03, () => 1.3),
        ring(1.03, () => 1.4),
        ring(1, () => 1.4),
        ring(0.94, (u) => 2 + 0.26 * u),
      ],
      [old.slate, old.alloy, old.alloy, old.alloy, old.mid],
    );
  });
  const top = 0.12;
  m.block(p(0, top - 0.3, 1.12), [0.66, 0.3, 0.76], old.mid, { turn, bevel: 0.05 });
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

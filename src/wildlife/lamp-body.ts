import type { BufferGeometry } from 'three';
import { bump, dye, Flesh, smooth, soft } from './flesh';

type Triple = readonly [number, number, number];
const { abs, cos, max, PI, sin } = Math;
const TURN = PI * 2;

/** Flaps round its hem, each with a lamp at the end. */
const FLAPS = 16;

/** Down the outside from its crown to the hem, and up again underneath: how far along, and how far out. */
const OUTSIDE = [
  [0.335, 0.001],
  [0.328, 0.07],
  [0.3, 0.155],
  [0.245, 0.24],
  [0.165, 0.305],
  [0.09, 0.332],
  // A groove goes all the way round, and what hangs below that opens and shuts.
  [0.05, 0.325],
  [0.03, 0.326],
  [0, 0.35],
  [-0.07, 0.374],
  [-0.15, 0.374],
  [-0.225, 0.352],
] as const;
const INSIDE = [
  [-0.225, 0.352],
  [-0.2, 0.326],
  [-0.1, 0.3],
  [0.01, 0.245],
  [0.08, 0.15],
  [0.09, 0.06],
  [0.05, 0.001],
] as const;

/** Rides round and round at night: a bell like the roof of a merry-go-round, 1.4 m with its arms. */
export function lamp(fine = true): BufferGeometry {
  const step = fine ? 0.029 : 0.085;
  const [outside, inside] = [smooth(OUTSIDE, step), smooth(INSIDE, step * 1.6)];
  const rows = [...outside, ...inside.slice(1)];
  const hem = outside.length - 1;
  /** Folds of its flaps: 1 down the middle of one, and -1 in the cut between two. */
  const fold = (v: number) => 2 * abs(cos((v * TURN * FLAPS) / 2)) ** 0.62 - 1;
  const row = (u: number) => Math.round(u * (rows.length - 1));
  const flesh = new Flesh().patch(
    rows.length - 1,
    FLAPS * (fine ? 8 : 2),
    (u, v) => {
      const [z, half] = rows[row(u)] ?? [0, 0];
      const a = v * TURN;
      const low = soft(z, 0.03, -0.2);
      const out = half * (1 + (0.012 + 0.036 * low) * fold(v) * soft(half, 0.05, 0.25));
      // Every flap is longest down the middle, and round at the end.
      return [cos(a) * out, sin(a) * out, z - 0.05 * low ** 2 * (fold(v) - 0.4)];
    },
    (u, v) => {
      const n = row(u);
      const [z, half] = rows[n] ?? [0, 0];
      const mid = 0.5 + 0.5 * fold(v);
      if (n > hem) return [dye(0x9a7d9c, 0x3d3759, soft(z, -0.2, 0.05)), 0.32 + 0.3 * mid];
      // Striped like an awning. The stripes run together towards the crown.
      const stripe = soft(cos((v * TURN * FLAPS) / 2), -0.35, 0.35) * soft(half, 0.09, 0.27);
      const dome = dye(dye(0x54497a, 0x7d6c9c, soft(z, 0.05, 0.33)), 0xd8c0cb, 0.72 * stripe);
      const groove = bump(z, 0.043, 0.012);
      const seam = (1 - mid) ** 5 * soft(z, 0.05, -0.05);
      const edge = soft(n / hem, 0.93, 1);
      return [
        dye(dye(dome, 0x2f2a4c, max(0.75 * groove, 0.5 * seam)), 0xffe2bd, 0.8 * edge),
        0.07 + 0.22 * stripe * soft(z, 0.1, -0.1) + 0.5 * edge,
      ];
    },
    { closed: true },
  );
  flesh.grows(0);
  for (let i = 0; i < FLAPS; i++) {
    const a = (i / FLAPS) * TURN;
    flesh.bead(
      [cos(a) * 0.362, sin(a) * 0.362, -0.268],
      [0.0165, 0.0165],
      () => [0xfff3d8, 2.6],
      ...([[0, 0], fine ? 6 : 2, fine ? 8 : 4] as const),
    );
  }
  // Long arms, thin as string at the end.
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * TURN;
    const long = 0.82 + 0.16 * (i % 2);
    const steps = fine ? 18 : 7;
    flesh.tube(
      Array.from({ length: steps + 1 }, (_, n): Triple => {
        const t = n / steps;
        const out = 0.235 - 0.1 * soft(t, 0, 0.5);
        return [cos(a) * out, sin(a) * out, -0.02 - (long + 0.1) * t];
      }),
      (t) => 0.0135 * (1 - t) ** 0.8 + 0.0012 + 0.004 * bump(t, 0, 0.08),
      ...[fine ? 6 : 3, 1 + i],
      (t) => {
        const beads = fine ? soft(sin(t * 60), 0.5, 0.95) : 0.2;
        return [dye(dye(0x8a7ba4, 0xffd9a8, t), 0xfff0d6, 0.6 * beads), 0.25 + 0.7 * beads * t];
      },
    );
  }
  // Four of another kind hang from its mouth, broad and ruffled like lace.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TURN + 0.3;
    const [c, s] = [cos(a), sin(a)];
    flesh.patch(
      fine ? 22 : 6,
      fine ? 4 : 2,
      (u, v) => {
        const w = (v - 0.5) * 2;
        const wide = 0.055 * sin(PI * (0.12 + 0.86 * u)) ** 0.7;
        const ruffle = 0.02 * w * sin(u * 34 + i * 2) * (1 - 0.4 * u);
        const out = 0.05 + 0.035 * u + ruffle;
        const side = w * wide;
        return [c * out - s * side, s * out + c * side, 0.06 - 0.62 * u];
      },
      (u, v) => {
        const edge = abs(v - 0.5) * 2;
        return [dye(0x9a7d9c, 0xffe4d0, soft(edge, 0.3, 1)), 0.15 + 0.45 * edge * (1 - 0.5 * u)];
      },
      { limb: (u) => [max(0.001, 0.75 * u), 7 + i] },
    );
  }
  return flesh.build();
}

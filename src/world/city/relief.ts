import type { Vec3 } from '../../contracts';
import { tone, type Mason } from './mason';
import { put } from './stands';

type Points = readonly (readonly [across: number, up: number])[];
export interface Pen {
  /** A groove from point to point. The middle of the slab is the origin. */
  readonly line: (points: Points, colour?: number, wide?: number) => void;
  readonly ring: (r: number, colour?: number, at?: readonly [number, number], n?: number) => void;
  /** `height` of a wave at each point across, from `from` to `to`. */
  readonly wave: (from: number, to: number, height: (u: number) => number, colour?: number) => void;
}

/**
 * How far below its highest corner the crown of a slab is, from one end of it to the other. The
 * towers end in the same slanted sweep.
 */
const sweep = (t: number) => 0.26 * (1 - t) ** 1.7;

/** The slab itself: one stone with a swept crown, that a band of metal is let into, on two steps. */
function slab(
  m: Mason,
  at: Vec3,
  turn: number,
  wide: number,
  high: number,
  deep: number,
  stone: number,
) {
  const steps = 8;
  const half = wide / 2;
  const top = (t: number, inset = 0) => high * (1.06 - sweep(t)) - inset;
  // Round the edge, from the foot on one side up over the crown and down to the other.
  const edge = (inset: number, v: number): Vec3[] => [
    put(at, turn, -half + inset, -0.6, v),
    ...Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      return put(at, turn, (t - 0.5) * (wide - 2 * inset), top(t, inset), v);
    }),
    put(at, turn, half - inset, -0.6, v),
  ];
  const [face, brink, rear, back] = [
    edge(0.09, deep),
    edge(0, deep - 0.09),
    edge(0, 0.08 - deep),
    edge(0.1, -deep),
  ] as const;
  const heart = put(at, turn, 0, high / 2, 0);
  const n = face.length;
  m.within([at[0], at[2]], () => {
    // Out of upright strips, since the whole of it is not convex.
    for (const [side, light] of [
      [face, 1],
      [back, 0.85],
    ] as const)
      for (let i = 1; i < n - 2; i++) {
        const [a, b] = [side[i], side[i + 1]];
        if (!a || !b) continue;
        const foot = at[1] - 0.6;
        m.outward([a, b, [b[0], foot, b[2]], [a[0], foot, a[2]]], heart, stone, light);
      }
    for (const [near, far, metal] of [
      [face, brink, false],
      [brink, rear, true],
      [rear, back, false],
    ] as const)
      for (let i = 0; i < n - 1; i++) {
        const quad = [near[i], near[i + 1], far[i + 1], far[i]].filter((p) => p !== undefined);
        const crown = i > 0 && i < n - 2;
        m.outward(quad, heart, crown && metal ? tone.alloy : stone, crown ? 1.12 : 0.92);
      }
  });
  // Wider on the side that people stand on.
  m.block(put(at, turn, 0, -0.26, 0.1), [half + 0.16, 0.4, deep + 0.26], stone, {
    turn,
    bevel: 0.05,
  });
  m.block(put(at, turn, 0, -0.4, 0.18), [half + 0.36, 0.45, deep + 0.5], stone, {
    turn,
    bevel: 0.05,
  });
}

/**
 * An upright slab with a picture cut into it. It is read from its front, towards +Z before the turn,
 * and `at` is the middle of its foot.
 */
export function relief(
  m: Mason,
  at: Vec3,
  turn: number,
  { wide, high, stone }: { readonly wide: number; readonly high: number; readonly stone: number },
  draw: (pen: Pen) => void,
) {
  const deep = 0.26;
  slab(m, at, turn, wide, high, deep, stone);
  const middle = high * 0.52;
  const line: Pen['line'] = (points, colour = tone.bright, thick = 0.055) => {
    points.forEach(([u, v], i) => {
      const next = points[i + 1];
      if (!next) return;
      m.beam(
        put(at, turn, u, middle + v, deep),
        put(at, turn, next[0], middle + next[1], deep),
        thick,
        thick,
        colour,
        { loose: true },
      );
    });
  };
  draw({
    line,
    ring: (r, colour, [u, v] = [0, 0], n = 20) => {
      line(
        Array.from({ length: n + 1 }, (_, i) => {
          const a = (i * 2 * Math.PI) / n;
          return [u + r * Math.cos(a), v + r * Math.sin(a)] as const;
        }),
        colour,
      );
    },
    wave: (from, to, height, colour) => {
      line(
        Array.from({ length: 29 }, (_, i) => {
          const u = from + ((to - from) * i) / 28;
          return [u, height(u)] as const;
        }),
        colour,
      );
    },
  });
}

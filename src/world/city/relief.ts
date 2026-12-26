import type { Vec3 } from '../../contracts';
import { hoop } from './hoop';
import { roll, tone, type Mason } from './mason';
import { put } from './stands';

const { sin } = Math;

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

/**
 * The slab itself: one stone with a swept crown that a line of metal is let into. Its front was
 * dressed flat for the picture, its edges are worn, and its back was left as it came from the rock.
 */
export function slab(
  m: Mason,
  at: Vec3,
  turn: number,
  {
    wide,
    high,
    deep,
    stone,
  }: {
    readonly wide: number;
    readonly high: number;
    readonly deep: number;
    readonly stone: number;
  },
) {
  const steps = 10;
  const half = wide / 2;
  const foot = -0.6;
  const seed = at[0] + at[2];
  const top = (t: number) => high * (1.06 - sweep(t));
  /** It spreads a little towards the ground, and its shoulders are rounded off. */
  const side = (t: number, up: number) =>
    half + 0.05 + 0.1 * (1 - up) ** 2 + 0.012 * sin(9 * up + t);
  const levels = [0, 0.24, 0.5, 0.75, 0.93];
  // Round the edge, from the foot on one side up over the crown and down to the other.
  const edge = (inset: number, v: number, worn = 0): Vec3[] => {
    const wear = (i: number) => worn * roll(i, seed, v) ** 3;
    const flank = (s: number, up: number, i: number) => {
      const crown = top(s > 0 ? 1 : 0) - 0.05;
      return put(
        ...[at, turn, s * (side(s, up) - inset - wear(i))],
        ...[foot + (crown - inset - foot) * up, v],
      );
    };
    return [
      ...levels.map((up, i) => flank(-1, up, i)),
      ...Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps;
        const reach = side(t, 1) - 0.09 - inset;
        return put(at, turn, (2 * t - 1) * reach, top(t) - inset - wear(i + 9) * 0.7, v);
      }),
      ...levels.map((up, i) => flank(1, up, i + 30)).reverse(),
    ];
  };
  const rings = [
    edge(0.085, deep),
    edge(0.03, deep - 0.03, 0.12),
    edge(0, deep - 0.11, 0.07),
    edge(0, 0.04),
    edge(0, -0.04),
    edge(0.02, 0.06 - deep, 0.16),
    edge(0.14, -deep - 0.02, 0.22),
  ];
  const [face, back] = [rings[0] ?? [], rings.at(-1) ?? []];
  const heart = put(at, turn, 0, high / 2, 0);
  const n = face.length;
  m.within([at[0], at[2]], () => {
    // The front, out of strips from side to side and then upright ones under the crown.
    const flat = levels.length;
    const strip = (own: readonly Vec3[], light: number, bulge: number) => {
      const lift = (p: Vec3, k: number): Vec3 => {
        const by = bulge * (0.35 + 0.65 * roll(k, seed, 3));
        return [p[0] - by * Math.sin(turn), p[1], p[2] - by * Math.cos(turn)];
      };
      for (let i = 1; i < flat; i++) {
        const [a, b, c, d] = [own[i - 1], own[n - i], own[n - 1 - i], own[i]];
        if (!a || !b || !c || !d) continue;
        const [p, q] = [i - 1, i].map((k): Vec3 => {
          const [u, v] = k === i ? [c, d] : [a, b];
          return lift([0, 1, 2].map((e) => ((u[e] ?? 0) + (v[e] ?? 0)) / 2) as unknown as Vec3, k);
        }) as [Vec3, Vec3];
        m.outward([a, p, q, d], heart, stone, light);
        m.outward([p, b, c, q], heart, stone, light);
      }
      const [low, end] = [own[flat - 1], own[n - flat]];
      if (!low || !end) return;
      const middle = lift(
        [0, 1, 2].map((e) => ((low[e] ?? 0) + (end[e] ?? 0)) / 2) as unknown as Vec3,
        flat - 1,
      );
      for (let i = flat; i <= n - flat; i++) {
        const [a, b] = [own[i - 1], own[i]];
        if (a && b) m.outward([a, b, middle], heart, stone, light);
      }
    };
    strip(face, 1, 0);
    strip(back, 0.85, 0.12);
    rings.forEach((far, k) => {
      const near = rings[k - 1];
      if (!near) return;
      for (let i = 0; i < n - 1; i++) {
        const quad = [near[i], near[i + 1], far[i + 1], far[i]].filter((p) => p !== undefined);
        const crown = i >= flat - 1 && i < n - flat;
        const metal = crown && k === 4;
        m.outward(quad, heart, metal ? tone.alloy : stone, crown ? 1.12 : 0.92);
      }
    });
  });
  // A kerb of worn stones is packed round its foot.
  const [long, broad] = [half + 0.31, deep + 0.27];
  const round = (a: number, out: number): readonly [number, number] => {
    const [c, s] = [Math.cos(a), sin(a)];
    const r = (Math.abs(c) ** 4 + Math.abs(s) ** 4) ** -0.25;
    return [(long + out) * c * r, (broad + out) * s * r + 0.04];
  };
  const joints = [0.5, 1.25, 1.95, 2.72, 3.65, 4.5, 5.1, 5.9, 0.5 + 2 * Math.PI];
  joints.forEach((from, i) => {
    const to = joints[i + 1];
    if (to === undefined) return;
    const chance = roll(i, seed, 7);
    hoop(
      m,
      (a, out, up) => {
        const [u, v] = round(a, out);
        return put(at, turn, u, up - 0.22 - 0.06 * chance - 0.12 * Math.max(0, out), v);
      },
      {
        ...{ from: from + 0.012, to: to - 0.012, parts: 3, thick: 0.2, wide: 0.34, bevel: 0.2 },
        colour: () => stone,
      },
    );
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
  slab(m, at, turn, { wide, high, deep, stone });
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

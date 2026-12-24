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
  m.block(put(at, turn, 0, high / 2 - 0.3, 0), [wide / 2, high / 2 + 0.3, deep], stone, {
    turn,
    taper: 0.04,
    bevel: 0.09,
  });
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

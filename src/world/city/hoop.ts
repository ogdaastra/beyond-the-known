import type { Vec3 } from '../../contracts';
import type { Cut, Mason } from './mason';

/**
 * A bar that has been bent round something, in one piece. `place` says where a point lies: how far
 * round, how much further out than the middle of the bar, and how far to its side.
 */
export function hoop(
  m: Mason,
  place: (turn: number, out: number, side: number) => Vec3,
  {
    from = 0,
    to = 2 * Math.PI,
    parts,
    thick,
    wide,
    bevel = 0.18,
    colour,
    ...cut
  }: Cut & {
    readonly from?: number;
    readonly to?: number;
    readonly parts: number;
    /** Half of it from the inside to the outside. */
    readonly thick: number;
    /** Half of it from side to side. */
    readonly wide: number;
    readonly colour: (part: number) => number;
  },
) {
  const by = bevel * Math.min(thick, wide) * 2;
  const corners: readonly (readonly [number, number])[] = by
    ? [
        [-thick + by, -wide],
        [thick - by, -wide],
        [thick, -wide + by],
        [thick, wide - by],
        [thick - by, wide],
        [-thick + by, wide],
        [-thick, wide - by],
        [-thick, -wide + by],
      ]
    : [
        [-thick, -wide],
        [thick, -wide],
        [thick, wide],
        [-thick, wide],
      ];
  m.chain(
    Array.from({ length: parts + 1 }, (_, i) =>
      corners.map(([out, side]) => place(from + ((to - from) * i) / parts, out, side)),
    ),
    colour,
    cut,
  );
}

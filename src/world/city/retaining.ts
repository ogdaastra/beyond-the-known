import type { Vec2, Vec3 } from '../../contracts';
import { among, laid, type Row } from './laid';
import type { Mason } from './mason';

const { hypot, max, min } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * A wall of cut stone before rock or under a floor, along a line with corners. It is seen from the
 * right hand of whoever walks along it, with +X east and +Z south. The line may be another one at
 * every level, as long as it keeps as many corners.
 */
export function retaining(
  m: Mason,
  line: (level: number) => readonly Vec2[],
  {
    levels,
    wide = [1.5, 2.9],
    seed,
    colour,
    coping,
  }: {
    readonly levels: readonly number[];
    readonly wide?: readonly [number, number];
    readonly seed: number;
    readonly colour: (row: number, chance: number) => number;
    /** Flat stones along the top of it, up to this level and this far in over what is behind it. */
    readonly coping?: { readonly level: number; readonly back: number; readonly colour: number };
  },
) {
  const plan = line(levels.at(-1) ?? 0);
  const ends = plan.map(() => 0);
  for (let i = 1; i < plan.length; i++) {
    const [[a, b], [c, d]] = [plan[i - 1] ?? [0, 0], plan[i] ?? [0, 0]];
    ends[i] = (ends[i - 1] ?? 0) + hypot(c - a, d - b);
  }
  const long = ends.at(-1) ?? 1;
  const turns = ends.slice(1, -1);
  laid(
    m,
    (s, level, out) => {
      const own = line(level);
      const look = (i: number): Vec2 => {
        const [[a, b], [c, d]] = [own[i - 1] ?? [0, 0], own[i] ?? [0, 0]];
        const run = hypot(c - a, d - b) || 1;
        return [(b - d) / run, (c - a) / run];
      };
      const i = max(
        1,
        min(
          plan.length - 1,
          ends.findIndex((end) => end > min(s, long) - 1e-6),
        ),
      );
      const [from, to] = [ends[i - 1] ?? 0, ends[i] ?? 1];
      const t = max(0, min(1, (s - from) / (to - from)));
      const [[a, b], [c, d]] = [own[i - 1] ?? [0, 0], own[i] ?? [0, 0]];
      const [u, v] = look(i);
      // On a corner it looks out between both sides.
      const [p, q] = t > 1 - 1e-6 && i < plan.length - 1 ? look(i + 1) : [0, 0];
      return [mix(a, c, t) + (u + p) * out, level, mix(b, d, t) + (v + q) * out];
    },
    {
      ...{ from: 0, to: long, wide, seed, lost: 0, colour },
      rows: levels.slice(1).map((high, i): Row => ({ low: levels[i] ?? 0, high })),
      bends: (from, to) => among(turns, from, to),
    },
  );
  if (!coping) return;
  // Cut where the wall turns, and into lengths that somebody could have carried.
  const looks = plan.slice(1).map(([c, d], i): Vec2 => {
    const [a, b] = plan[i] ?? [0, 0];
    const run = hypot(c - a, d - b) || 1;
    return [(b - d) / run, (c - a) / run];
  });
  looks.forEach(([u, v], i) => {
    const [[a, b], [c, d]] = [plan[i] ?? [0, 0], plan[i + 1] ?? [0, 0]];
    const [before, after] = [looks[i - 1] ?? [0, 0], looks[i + 1] ?? [0, 0]];
    const many = max(1, Math.round(hypot(c - a, d - b) / 2.6));
    const cut = (k: number, gap: number) => {
      const t = (k + gap) / many;
      const [p, q] = k === 0 ? before : k === many ? after : [0, 0];
      return [
        [-coping.back, -0.24],
        [0.09, -0.24],
        [0.09, -0.03],
        [0.06, 0],
        [-coping.back, 0],
      ].map(([out = 0, up = 0]): Vec3 => [
        mix(a, c, t) + (u + p) * out,
        coping.level + up,
        mix(b, d, t) + (v + q) * out,
      ]);
    };
    for (let k = 0; k < many; k++)
      m.chain([cut(k, k ? 0.004 : 0), cut(k + 1, 0)], () => coping.colour);
  });
}

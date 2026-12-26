import { among, laid, type Surface } from './laid';
import type { Mason } from './mason';

/**
 * Something that stands by itself and is dressed all the way round, with a head. The stones go round
 * its corners. `half` are the places where its outline bends, from the middle of one end along one
 * side to the middle of the other end. The other side is the same, so the head is closed across.
 */
export function upright(
  m: Mason,
  face: Surface,
  {
    half,
    head,
    sole = false,
    ...look
  }: Omit<Parameters<typeof laid>[2], 'from' | 'to' | 'bends' | 'ring'> & {
    readonly half: readonly number[];
    /** The colour of its head, from one end to the other. */
    readonly head: (part: number) => number;
    /** Its foot can be seen too. */
    readonly sole?: boolean;
  },
) {
  const round = 2 * (half.at(-1) ?? 0);
  const once = [...half, ...[...half].reverse().map((s) => round - s)];
  // A course that begins further on also ends there.
  const places = look.shift ? [...once, ...once.map((s) => s + round)] : once;
  const gaps = look.gaps?.flatMap((gap) =>
    (look.shift ? [0, round] : [0]).map((on) => ({ ...gap, from: gap.from + on, to: gap.to + on })),
  );
  laid(m, face, {
    ...look,
    ...{ from: 0, to: round, ring: true },
    ...(gaps && { gaps }),
    bends: (a, b) => among(places, a, b),
  });
  // The joint over the last course ends a little further in and up, so nothing gapes round the head.
  const rim = -(look.deep ?? 0.06) - 0.02;
  /** Across it at this height, looking away from what lies `into` it. */
  const close = (up: number, into: number) => {
    const near = half.map((s) => face(s, up, rim));
    const far = half.map((s) => face(round - s, up, rim));
    // It may lie on the slant, so each part looks away from its own.
    const inside = half.map((s) => face(s, up + into, 0));
    const first = near[0];
    if (!first) return;
    m.within([first[0], first[2]], () => {
      for (let i = 1; i < half.length; i++) {
        const [a, b, c, d] = [near[i - 1], near[i], far[i], far[i - 1]];
        if (!a || !b || !c || !d) continue;
        const quad = i === 1 ? [a, b, c] : i === half.length - 1 ? [a, b, d] : [a, b, c, d];
        m.outward(quad, inside[i] ?? first, head(i - 1), 1.06);
      }
    });
  };
  close((look.rows.at(-1)?.high ?? 0) + 0.035, -1);
  if (sole) close((look.rows[0]?.low ?? 0) - 0.035, 1);
}

/** The places round an end with this much outline: for one that is `long` from side to side. */
export const oval = (end: number, long: number, many = 3, parts = 1): number[] => [
  ...Array.from({ length: many + 1 }, (_, i) => (end * i) / many),
  ...Array.from({ length: parts - 1 }, (_, i) => end + (long * (i + 1)) / parts),
  ...Array.from({ length: many + 1 }, (_, i) => end + long + (end * i) / many),
];

/**
 * Where a place on such an outline lies, and which way is out of it: `t` runs from 0 to 1 between
 * the ends, `side` from -1 to 1 across, and `nose` from -1 to 1 along the ends.
 */
export function outline(s: number, end: number, long: number) {
  const half = 2 * end + long;
  const side = s > half ? -1 : 1;
  const own = s > half ? 2 * half - s : s;
  if (own < end) {
    const a = (own / end) * (Math.PI / 2);
    return { t: 0, side: side * Math.sin(a), nose: -Math.cos(a) };
  }
  if (own > end + long) {
    const a = ((own - end - long) / end) * (Math.PI / 2);
    return { t: 1, side: side * Math.cos(a), nose: Math.sin(a) };
  }
  return { t: (own - end) / long, side, nose: 0 };
}

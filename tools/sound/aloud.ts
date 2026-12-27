import type { Blend, Layer } from './source';
import { usc } from './source';

const men = 'ia601600.us.archive.org/27/items/Red_Library_Voices_Men_1';
const heavy = usc(men, 'R15-30-Man Breathing Heavily', []);
const spent = usc(men, 'R15-33-Man Out of Breath', []);
const sighs = usc(men, 'R15-42-Man Sighing', []);
const breathing = usc(men, 'R15-52-Man Breathing In and Out', []);
const valve = usc(
  'ia601600.us.archive.org/10/items/GOLD_TAPE_39_Miscellaneous',
  'G39-02-Underwater Breathing',
  [],
);

type Origin = Layer['from'];
type Span = readonly [from: number, to: number];

/** Breaths with a voice in them that falls and gives out: a "hoh" that nobody meant to say. */
const hohs: readonly (readonly [from: Origin, at: Span])[] = [
  [heavy, [4.76, 5.72]],
  [heavy, [7.67, 8.55]],
  [sighs, [17.1, 17.88]],
  [heavy, [32.35, 33.38]],
  [heavy, [1.83, 2.95]],
];
/** The breath before it, which stops as soon as they have seen what it is. */
const caught: readonly Span[] = [
  [1.74, 2.4],
  [5.2, 5.84],
  [8.42, 9.1],
];

/** Seconds that each piece of a shaking breath comes too early or too late. */
const uneven = [0, 0.014, -0.01, 0.02, 0.004, -0.014, 0.01] as const;

/**
 * A breath that shakes. It is one breath from beginning to end, but it catches several times on the
 * way, as it does when the chest will not do what it is told.
 */
function shaking(
  from: Origin,
  [first, last]: Span,
  after: number,
  levels: readonly number[],
  below: number,
): readonly Layer[] {
  const each = (last - first) / levels.length;
  return levels.map((level, i) => {
    const start = first + i * each;
    return {
      ...{ from, level, below, above: 110 },
      at: [start, Math.min(last, start + 1.5 * each)] as const,
      after: Math.max(0, after + 1.12 * i * each + (uneven[i % uneven.length] ?? 0)),
      fade: [0.42 * each, 0.55 * each] as const,
    };
  });
}

/** In by little sips, and out on a long tremble. */
const sips = [0.42, 0.6, 0.8] as const;
const tremble = [1, 0.86, 0.74, 0.58, 0.44, 0.3] as const;

/** What gets out of the explorer without a word: wonder, and a fright that is over. */
export const aloud: readonly Blend[] = [
  {
    name: 'awe',
    takes: hohs.map(([from, at], i) => [
      {
        ...{ from: breathing, at: caught[i % caught.length] ?? [1.74, 2.4], level: 0.3 },
        ...{ above: 130, below: 6500, fade: [0.12, 0.1] },
      },
      { from, at, after: 0.86, above: 75, below: 6500, fade: [0.03, 0.25] },
    ]),
  },
  {
    // Held in behind the mask, on top of the bubbles that the same breath makes.
    name: 'awe-mask',
    takes: hohs.map(([from, at]) => [{ from, at, above: 75, below: 900, fade: [0.03, 0.25] }]),
  },
  {
    name: 'shaken',
    takes: [
      [
        ...shaking(breathing, [1.74, 2.5], 0, sips, 6500),
        ...shaking(breathing, [2.82, 3.9], 1.05, tremble, 6500),
      ],
      [
        ...shaking(breathing, [5.2, 5.95], 0, sips, 6500),
        ...shaking(breathing, [6.15, 7.25], 1.02, tremble, 6500),
      ],
      [
        ...shaking(breathing, [8.42, 9.25], 0, sips, 6500),
        ...shaking(sighs, [25.12, 26.2], 1.1, tremble, 6500),
      ],
    ],
  },
  {
    // The valve of the mask opens and shuts with every sip.
    name: 'shaken-draw',
    takes: [
      [...shaking(valve, [3.78, 4.8], 0, sips, 5200)],
      [...shaking(valve, [9.16, 10.2], 0, sips, 5200)],
      [...shaking(valve, [14.45, 15.5], 0, sips, 5200)],
    ],
  },
  {
    name: 'shaken-mask',
    takes: [
      [...shaking(breathing, [2.82, 3.9], 0, tremble, 1100)],
      [...shaking(breathing, [6.15, 7.25], 0, tremble, 1100)],
      [...shaking(spent, [7.5, 8.3], 0, tremble, 1100)],
    ],
  },
];

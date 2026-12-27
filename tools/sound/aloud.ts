import type { Blend, Layer } from './source';
import { judy, usc } from './source';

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

/** A man humming Auld Lang Syne to himself, on New Year's Day of 2008. */
const hummed: Origin = {
  page: 'https://archive.org/details/AuldLangSyne_Solo_Hummed',
  file: 'https://ia903201.us.archive.org/18/items/AuldLangSyne_Solo_Hummed/auldlangsyne001.mp3',
  author: 'Simon Bowes',
  licence: 'Public domain',
};

/**
 * Notes that he holds, by their place in the scale that the music is written in, and how loud each is
 * beside the others. The highest is an octave down, as it is for anybody without the voice for it.
 */
const held: Readonly<Record<number, readonly [level: number, ...at: Span[]]>> = {
  0: [0.8, [8.5, 9.5], [3.2, 4.16]],
  2: [0.9, [44.42, 45.1], [53.82, 54.45]],
  3: [1, [34.2, 34.9], [43.44, 44.1]],
  4: [1, [31.3, 32.6], [11.15, 12.45]],
  5: [0.95, [33.42, 34], [52.27, 52.84]],
  7: [0.9, [53.82, 54.45], [44.42, 45.1]],
};

/** A phrase of the game's own music, in his voice and at his pace. Every note in it is as he hummed it. */
const tune = (notes: readonly number[]): readonly Layer[] => {
  let after = 0;
  return notes.map((note, i) => {
    const [level, ...ways] = held[note] ?? [0];
    const at = ways[i % ways.length] ?? [0, 0];
    const layer: Layer = {
      ...{ from: hummed, at, after, level, above: 70, below: 5000 },
      fade: [0.07, i === notes.length - 1 ? Math.min(0.5, 0.5 * (at[1] - at[0])) : 0.16],
    };
    // The next one begins while this one closes.
    after += at[1] - at[0] - 0.1;
    return layer;
  });
};

/** Teeth that clack one at a time, slowly enough to pick each of them out. */
const teeth = judy(
  'ia600908.us.archive.org/5/items/Designers-Choice-Collection-Cartoon',
  'CARTOON/SHAKE/TOONShake-Samsung Galaxy Smartphone, CU_Teeth Chattering',
  [],
);
const clacks = [
  ...[13.577, 13.677, 13.857, 14.026, 14.196, 14.43, 15.299, 15.4, 15.566, 16.672, 16.865],
  ...[17.047, 17.233, 17.426, 17.616, 17.805, 18.006, 18.21, 18.62, 18.811, 19.206, 19.619],
] as const;

/**
 * Teeth that knock together in the cold. They do it in fits, never in step, and it is heard through the
 * jaw: the clack itself, and the bone that it goes into.
 */
const chatter = (first: number, ...fits: readonly number[]): readonly Layer[] => {
  const layers: Layer[] = [];
  let [at, n] = [0, first];
  for (const [fit, count] of fits.entries()) {
    for (let i = 0; i < count; i++, n++) {
      const from = clacks[(5 * n) % clacks.length] ?? clacks[0];
      // It comes on, and then the jaw gives up.
      const force = Math.sin((Math.PI * (i + 1)) / (count + 1.6)) * (n % 3 ? 1 : 0.62) * 0.8 ** fit;
      const after = at + (uneven[n % uneven.length] ?? 0) + 0.02;
      layers.push(
        {
          ...{ from: teeth, at: [from, from + 0.07], after, speed: 0.8, level: force },
          ...{ above: 300, below: 3600, fade: [0.002, 0.04] },
        },
        {
          ...{ from: teeth, at: [from, from + 0.05], after, speed: 0.4, level: 0.5 * force },
          ...{ above: 90, below: 900, fade: [0.002, 0.03] },
        },
      );
      at += 0.092 + 0.022 * (i / count);
    }
    at += 0.3 + 0.12 * ((first + fit) % 3);
  }
  return layers;
};

/** What gets out of the explorer without a word: wonder, a fright that is over, cold, and content. */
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
  {
    name: 'teeth',
    takes: [
      chatter(0, 9, 6),
      chatter(4, 12),
      chatter(9, 7, 8),
      chatter(15, 5, 9, 4),
      chatter(2, 10, 5),
    ],
  },
  {
    // The whole song, a verse to a visit.
    name: 'hum-song',
    takes: (
      [
        [2.3, 22.72],
        [23.14, 42.45],
        [42.76, 61.5],
      ] as const
    ).map((at) => [{ from: hummed, at, above: 70, below: 7000, fade: [0.05, 0.35] }]),
  },
  // In the order of the phrases in music-moods.ts.
  {
    name: 'hum-tune',
    takes: [
      tune([0, 3, 2, 5, 4]),
      tune([0, 2, 3, 5, 7]),
      tune([2, 3, 0, 4, 5]),
      tune([3, 2, 5, 4, 7]),
    ],
  },
];

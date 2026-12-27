import type { Blend, Layer } from './source';
import { usc } from './source';

const bar = usc(
  'ia600404.us.archive.org/6/items/Red_Library_Bells_Horns_Whistles',
  'R04-40-Department Store Chimes',
  [],
);
const glass = usc(
  'ia600709.us.archive.org/23/items/SSE_Library_BELLS',
  'HANDBELL/BELLHand_Glass bell; medium size_CS_USC',
  [],
);
const banged = usc(
  'ia600101.us.archive.org/35/items/Red_Library_Metal',
  'R16-34-Banging Metal Pipe',
  [],
);
const door = usc(
  'ia601602.us.archive.org/25/items/GOLD_TAPE_31_Doors',
  'G31-01-Metal Rattling Door',
  [],
);

/** Hertz of the notes that the bar and the bell hold on their tapes. */
const BAR = 503;
const BELL = 804;
/** A tube that hangs free sounds a second note above its own, this many times as high. */
const OVER = 2.76;
/** Hertz of the five pipes, longest first. Any two of them go together. */
const PIPES = [392, 440, 493.9, 587.3, 659.3] as const;

/** Strikes of the bar that nothing follows, and how long each rings on. */
const strikes = [
  [2.88, 2.6],
  [11.62, 2.3],
  [20.06, 2.5],
] as const;

/** One pipe is struck: the knock on the metal, its own low note, and the brighter one that dies first. */
const pipe = (hertz: number, take: number, after = 0, level = 1, rings = 1): readonly Layer[] => {
  const [from, long] = strikes[take % strikes.length] ?? strikes[0];
  const over = (hertz * OVER) / BELL;
  return [
    {
      ...{ from: bar, at: [from, from + long * rings], speed: hertz / BAR, after, level },
      ...{ above: 200, below: 2600, fade: [0.004, (0.8 * long * rings * BAR) / hertz] },
    },
    {
      ...{ from: glass, at: [0.15, 0.15 + 1.1 * over * rings], speed: over, after },
      ...{ level: 0.28 * level, above: 500, below: 2200, fade: [0.003, 0.9 * rings] },
    },
    {
      ...{ from: banged, at: [6.08, 6.3], after, level: 0.16 * level },
      ...{ above: 250, below: 2000, fade: [0.002, 0.14] },
    },
  ];
};

/** When each pipe is struck while the whole thing thrashes, in seconds, and which one it is. */
const thrash = (start: number): readonly Layer[] =>
  Array.from({ length: 21 }, (_, i) => {
    // Crowded at first, and then further and further apart.
    const at = 0.085 * i + 0.0042 * i * i + 0.022 * ((i * 7 + start) % 4);
    const hertz = PIPES[(i * 3 + start + (i % 4 === 3 ? 1 : 0)) % PIPES.length] ?? PIPES[0];
    const force = (0.65 + 0.35 * (((i * 5 + start) % 7) / 6)) * (1 - i / 34);
    return pipe(hertz, i + start, at, force, 0.62);
  }).flat();

/** A loose pane chatters in its frame. Twice as fast as the door on the tape, it is smaller and buzzes. */
const chatter = (from: number, long: number, after: number, level = 1): Layer => ({
  ...{ from: door, at: [from, from + long], speed: [2.1, 1.7], after, level },
  ...{ above: 220, below: 1400, fade: [0.05, 0.5] },
});

/** Where the door on the tape rattles, and for how long. */
const rattles = [
  [7.46, 2],
  [18.1, 2.1],
  [23.88, 2.3],
] as const;
/** For as long as a roar goes on: one rattle runs into the next, each weaker than the last. */
const buzz = (first: number): readonly Layer[] =>
  [0, 0.05, 0.6, 1.05, 1.6].map((after, i) => {
    const [from, long] = rattles[(first + i) % rattles.length] ?? rattles[0];
    return chatter(from, long, after, [0.8, 0.6, 1, 0.7, 0.42][i]);
  });

/** Pipes that hang outside a home, and what a roar does to its windows. */
export const chime: readonly Blend[] = [
  ...PIPES.map((hertz, i) => ({
    name: `pipe-${'abcde'[i] ?? ''}`,
    takes: [pipe(hertz, i), pipe(hertz, i + 1)],
  })),
  { name: 'pipes-mad', takes: [thrash(0), thrash(3)] },
  { name: 'pane-buzz', takes: [buzz(0), buzz(1), buzz(2)] },
];

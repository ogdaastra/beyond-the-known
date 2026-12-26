import type { Blend, Layer } from './source';
import { usc } from './source';

const pick = usc(
  'ia601605.us.archive.org/2/items/Red_Library_Tools',
  'R28-57-Dig Tunnel with Pick and Shovel',
  [],
);
const nuts = usc(
  'ia601601.us.archive.org/21/items/Red_Library_Foley_Props_4',
  'R21-39-Nut Shells Breaking',
  [],
);
const slaps = usc(
  'ia600404.us.archive.org/14/items/Red_Library_Fights',
  'R17-50-Slaps or Smacks',
  [],
);
const rubble = usc(
  'ia601603.us.archive.org/26/items/SSE_Library_DIRT_SAND',
  'MOVEMENT/DIRTMvmt_Falling rock & dirt debris_CS_USC',
  [],
);
const swimmer = usc(
  'ia601604.us.archive.org/22/items/GOLD_TAPE_53_54_Water',
  'G54-25-Swimmer Diving',
  [],
);
const splashes = usc(
  'ia601600.us.archive.org/12/items/Red_Library_Water_1',
  'R23-15-Several Water Splashes',
  [],
);

/** A block strikes the ground. */
const blow = (from: number, speed = 1): Layer => ({
  from: pick,
  at: [from, from + 0.5],
  speed,
  above: 45,
  fade: [0.003, 0.3],
});
/** Something hard lands on a shell as thick as a hand: the crack of it, and the dull ring under that. */
const shell = (crack: number, thud: number): readonly Layer[] => [
  { from: pick, at: [crack, crack + 0.32], above: 160, below: 4200, fade: [0.002, 0.2] },
  { from: pick, at: [thud, thud + 0.45], above: 60, below: 700, level: 0.8, fade: [0.003, 0.3] },
];
/** A nut as large as a table. */
const crunch = (from: number, to: number, speed: number, after = 0, level = 1): Layer => ({
  ...{ from: nuts, at: [from, to], speed, after, level },
  ...{ above: 90, below: 3600, fade: [0.002, 0.16] },
});
/** What broke off with it comes down after it. */
const pieces = (from: number, long: number, level = 0.65): Layer => ({
  from: rubble,
  at: [from, from + long],
  after: 0.03,
  level,
  above: 80,
  below: 3200,
  fade: [0.01, 0.4],
});
/** A foot as heavy as a car goes through the water, and pushes it aside. */
const foot = (from: number, long: number, speed: number): readonly Layer[] => [
  { from: swimmer, at: [5.02, 5.9], speed, above: 40, below: 440, fade: [0.01, 0.6] },
  {
    from: splashes,
    at: [from, from + long],
    above: 60,
    below: 2200,
    fade: [0.01, 0.4],
  },
];

/**
 * Stone that breaks, and a heavy foot in water. The recordings that they were cut from before are
 * pressed flat against the limit of their tapes, so every one of them sounded crushed.
 */
export const knocks: readonly Blend[] = [
  {
    name: 'stone-fall',
    takes: [
      [blow(14.29), pieces(5.96, 1.1)],
      [blow(26.63), pieces(10.76, 1.2)],
      [blow(31.73), pieces(19.98, 1.1)],
    ],
  },
  { name: 'seam-free', takes: [[blow(23.19, 0.85), pieces(0.7, 1.4)]] },
  {
    name: 'shell-bite',
    takes: [
      [crunch(21.45, 21.95, 0.5), blow(29.96, 0.8), crunch(14.7, 15.2, 0.62, 0.07, 0.7)],
      [crunch(15.74, 16.18, 0.5), blow(17.77, 0.8), crunch(21.45, 21.95, 0.62, 0.06, 0.7)],
    ],
  },
  { name: 'shell-blow', takes: [shell(11, 29.96), shell(33.6, 31.74), shell(39.46, 17.77)] },
  {
    name: 'shell-slap',
    takes: [6.4, 12.75, 24.8].map((from): readonly Layer[] => [
      { from: slaps, at: [from, from + 0.3], above: 90, below: 2200, fade: [0.002, 0.18] },
    ]),
  },
  {
    name: 'shell-pry',
    takes: [
      [crunch(14.7, 15.1, 0.9), { ...blow(39.46), level: 0.5, below: 2600 }],
      [crunch(15.74, 16.1, 0.9), { ...blow(11), level: 0.5, below: 2600 }],
    ],
  },
  { name: 'footfall-wet', takes: [foot(2.08, 1, 1), foot(4.93, 1, 0.92), foot(7.85, 1, 1.08)] },
];

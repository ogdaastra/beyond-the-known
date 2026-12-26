import type { Blend, Layer } from './source';
import { usc } from './source';
import { dirt, stone } from './zoo';

const pick = usc(
  'ia601605.us.archive.org/2/items/Red_Library_Tools',
  'R28-57-Dig Tunnel with Pick and Shovel',
  [],
);
const rubble = usc(
  'ia601603.us.archive.org/26/items/SSE_Library_DIRT_SAND',
  'MOVEMENT/DIRTMvmt_Falling rock & dirt debris_CS_USC',
  [],
);
const thuds = usc(
  'ia601607.us.archive.org/25/items/Red_Library_Doors',
  'R09-12-Wooden Thuds and Slams',
  [],
);
const clanks = usc('ia600101.us.archive.org/35/items/Red_Library_Metal', 'R08-55-Metal Clanks', []);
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
/** Something hollow is struck. Slower than it was, it is something far larger. */
const thud = (from: number, speed: number): readonly Layer[] => [
  { from: thuds, at: [from, from + 0.5], speed, above: 60, below: 5000, fade: [0.003, 0.5] },
];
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
    // A suit of steel comes down on the bed, with all of its weight.
    name: 'slab',
    takes: [
      [
        dirt([4.62, 5.6], { speed: 0.8, above: 120, level: 0.45 }),
        ...stone(3, 1.2, { speed: 0.8 }),
        ...stone(1, 0.9, { after: 0.05, speed: 0.7, level: 0.7 }),
        { from: clanks, at: [4.15, 5.05], speed: 0.6, level: 0.5, below: 2400, fade: [0.01, 0.6] },
      ],
    ],
  },
  { name: 'thump', takes: [thud(3.425, 0.7), thud(9.7, 0.66), thud(16.51, 0.74)] },
  {
    name: 'footfall',
    takes: [thud(12.45, 0.5), thud(14.92, 0.47), thud(13.11, 0.52), thud(17.97, 0.49)],
  },
  { name: 'footfall-wet', takes: [foot(2.08, 1, 1), foot(4.93, 1, 0.92), foot(7.85, 1, 1.08)] },
];

const settled = (which: 1 | 2 | 3 | 4, speed: number): readonly Layer[] => [
  ...stone(which, 1.3, { speed, below: 2200 }),
  ...stone(which, 0.9, { speed: speed * 0.94, after: 0.31, level: 0.5, below: 1600 }),
];
/** A block shifts on the one under it, and comes to rest. */
export const settles: readonly Blend[] = [
  { name: 'toll', takes: [settled(1, 0.9), settled(2, 0.8), settled(3, 0.95), settled(4, 0.86)] },
];

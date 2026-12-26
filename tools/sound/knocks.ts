import type { Blend, Layer } from './source';
import { usc } from './source';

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
  { name: 'footfall-wet', takes: [foot(2.08, 1, 1), foot(4.93, 1, 0.92), foot(7.85, 1, 1.08)] },
];

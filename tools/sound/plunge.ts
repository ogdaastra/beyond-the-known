import type { Blend, Layer } from './source';
import { usc } from './source';

const swimmer = usc(
  'ia601604.us.archive.org/22/items/GOLD_TAPE_53_54_Water',
  'G54-25-Swimmer Diving',
  [],
);
const tub = usc(
  'ia600800.us.archive.org/16/items/Red_Library_Water_2',
  'R27-11-Water Splash Into and Out of Tub.',
  [],
);

/** Somebody dives in: the water closes over them, and the air they took along comes up. */
const dive = (speed: number, long: number): Layer => ({
  from: swimmer,
  at: [5.02, 5.02 + long],
  speed,
  above: 40,
  below: 440,
  fade: [0.01, 1.5],
});
/** The slap of the water, so that no two dives begin alike. */
const slap = (from: number, speed: number): Layer => ({
  from: tub,
  at: [from, from + 0.75],
  speed,
  level: 0.6,
  above: 40,
  below: 480,
  fade: [0.01, 0.45],
});

/**
 * Going under. The recording that it was cut from before is pressed flat against the limit of its
 * tape, which sounds crushed once the top of it is gone. In this one the peaks still stand out.
 */
export const plunge: readonly Blend[] = [
  {
    name: 'plunge',
    takes: [
      [dive(1, 2.2)],
      [dive(0.92, 1.9), slap(4.12, 0.85)],
      [dive(1.06, 2.1), slap(4.12, 1.1)],
    ],
  },
];

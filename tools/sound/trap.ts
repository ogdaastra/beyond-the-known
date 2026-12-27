import type { Blend, Layer } from './source';
import { judy, usc } from './source';

const men = 'ia601600.us.archive.org/27/items/Red_Library_Voices_Men_1';
/** Somebody who can't get their breath and screams on every bit of it that they do get. */
const panic = usc(men, 'R15-49-Man Hyperventilating and Screaming', []);
const struggle = usc(men, 'R21-14-Man Grunts and Struggles', []);
const rush = usc(
  'ia601604.us.archive.org/22/items/GOLD_TAPE_53_54_Water',
  'G54-06-Bubbles and Splashes',
  [],
);
/** Air out of a mouth and into water, which is what a scream down here is. */
const blown = usc(
  'ia600800.us.archive.org/16/items/Red_Library_Water_2',
  'R25-04-Blow Bubbles with Straw',
  [],
);
const boil = judy(
  'ia600804.us.archive.org/31/items/Designers-Choice-Collection-Water',
  'WATER/BUBBLES/WATRBubl-Samsung Galaxy Smartphone_Bubbling, Large',
  [],
);

/** Hertz above which a voice stays behind the glass. */
const GLASS = 620;

const voice = (from: number, to: number, after = 0, level = 1): Layer => ({
  ...{ from: panic, at: [from, to], after, level: 0.42 * level, speed: 0.9 },
  ...{ above: 140, below: GLASS, fade: [0.012, 0.14] },
});
/** All the air that they had goes up past both ears. */
const torrent = (first: number, second: number, mouth: number, deep: number): readonly Layer[] => [
  { from: rush, at: [first, first + 1.05], level: 0.8, above: 70, fade: [0.01, 0.4] },
  {
    ...{ from: rush, at: [second, second + 1.05], after: 0.72, level: 0.7 },
    ...{ above: 70, fade: [0.12, 0.5] },
  },
  {
    ...{ from: blown, at: [mouth, mouth + 1.6], after: 0.02, level: 1.15, speed: 0.85 },
    ...{ above: 120, below: 5000, fade: [0.03, 0.5] },
  },
  {
    ...{ from: boil, at: [deep, deep + 2.1], level: 0.8 },
    ...{ above: 110, fade: [0.05, 0.9] },
  },
];

/** One more mouthful of air that is pressed out of them. */
const gulp = (from: number, long: number, crack: number, level = 1): readonly Layer[] => [
  {
    ...{ from: blown, at: [from, from + long], level, speed: 0.8 },
    ...{ above: 120, below: 5000, fade: [0.02, 0.6 * long] },
  },
  {
    ...{ from: rush, at: [crack, crack + long], level: 0.7 * level },
    ...{ above: 70, fade: [0.01, 0.7 * long] },
  },
];
const effort = (from: number, to: number, level = 0.6): Layer => ({
  ...{ from: struggle, at: [from, to], after: 0.02, level },
  ...{ above: 110, below: GLASS, fade: [0.012, 0.1] },
});

/**
 * A clam has their hand. Their mouth is under water and behind glass, so what is heard of it is
 * mostly the air that it costs them. One throat can't scream and strain at once, so a heave during
 * the scream has bubbles of its own and no voice.
 */
export const trap: readonly Blend[] = [
  {
    name: 'trap-scream',
    takes: [
      [voice(10.57, 11.98), ...torrent(1.4, 24, 3.4, 4.2)],
      [
        ...[voice(12.49, 13.16, 0, 1.2), voice(11.03, 11.47, 0.74, 0.6), voice(4.67, 5.1, 1.2)],
        ...torrent(3.6, 26.9, 5, 0.2),
      ],
      [voice(4.66, 5.96), ...torrent(6.6, 1.4, 2.1, 11.8)],
    ],
  },
  { name: 'trap-strain', takes: [[...gulp(0.2, 0.62, 3.6)], [...gulp(9.5, 0.62, 6.6)]] },
  {
    name: 'trap-grunt',
    takes: [
      [effort(1.7, 2.02), ...gulp(2.3, 0.42, 1.5)],
      [effort(31.85, 32.18), ...gulp(6.9, 0.42, 24.1)],
      [effort(34.55, 34.88, 0.42), ...gulp(4.1, 0.42, 27)],
    ],
  },
];

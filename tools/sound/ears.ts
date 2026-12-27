import type { Blend, Layer } from './source';
import { usc } from './source';

const water1 = 'ia601600.us.archive.org/12/items/Red_Library_Water_1';
const water2 = 'ia600800.us.archive.org/16/items/Red_Library_Water_2';
const tape54 = 'ia601604.us.archive.org/22/items/GOLD_TAPE_53_54_Water';

/** Air that goes through water in a narrow tube, which is just what happens in an ear. */
const straw = usc(water2, 'R25-04-Blow Bubbles with Straw', []);
const bottle = usc(water1, 'R23-22-Water Poured from Bottle', []);
const sink = usc(water2, 'R23-41-Water from Sink', []);
const hull = usc(water2, 'R23-43-Water Against Wood', []);
const tub = usc(tape54, 'G54-05-Varied Slosh', []);
const cork = usc(
  'ia903106.us.archive.org/33/items/Red_Library_Foley_Props_5',
  'R30-41-Pull Corks Out of Bottle',
  [],
);

/** Seconds into the last of the water in an ear at which it pops open. The game waits for this. */
export const POPS = 1.5;

type Span = readonly [from: number, to: number];
/** Bubbles that wobble about in there. Slowed down they are as large as the whole ear. */
const gurgle = (at: Span, speed: NonNullable<Layer['speed']>, after = 0, level = 1): Layer => ({
  ...{ from: straw, at, speed, after, level, above: 70, below: 900 },
  fade: [0.03, 0.12],
});
/** The water that they are in, as it goes from one side to the other. */
const heave = (at: Span, speed: number, after = 0, level = 0.7): Layer => ({
  ...{ from: hull, at, speed, after, level, above: 55, below: 420 },
  fade: [0.06, 0.2],
});
/** A film of water that breaks up into small bubbles right on the eardrum. */
const crackle = (at: Span, after: number, level = 0.3): Layer => ({
  ...{ from: straw, at, speed: [1.7, 2.4], after, level, above: 700, below: 5200 },
  fade: [0.12, 0.05],
});
const trickle = (at: Span, after: number, level = 0.32): Layer => ({
  ...{ from: sink, at, speed: 0.8, after, level, above: 350, below: 3400 },
  fade: [0.25, 0.12],
});
const glug = (at: Span, after: number, speed = 0.7, level = 0.7): Layer => ({
  ...{ from: bottle, at, speed, after, level, above: 120, below: 2600 },
  fade: [0.02, 0.08],
});
/** And the air is through. */
const pop = (at: Span, speed: number): Layer => ({
  ...{ from: cork, at, speed, after: POPS, level: 1.5, above: 45, below: 3000 },
  fade: [0.002, 0.05],
});
/** What is left of it runs down the inside of the ear. */
const last = (at: Span, level = 0.22): Layer => ({
  ...{ from: sink, at, speed: 0.72, after: POPS + 0.09, level, above: 500, below: 4200 },
  fade: [0.05, 0.4],
});

/** An ear that goes under while its owner swims on: a rush, and bubbles past it. */
const dip = (rush: Span, bubbles: Span, speed: number): readonly Layer[] => [
  {
    ...{ from: tub, at: rush, speed, level: 1, above: 90, below: 1300 },
    fade: [0.05, 0.22],
  },
  gurgle(bubbles, 0.8 * speed, 0.05, 0.5),
];
/** A small wave that slaps over one ear and runs off it again. */
const slap = (at: Span, speed: number, off: Span): readonly Layer[] => [
  { from: hull, at, speed, level: 1, above: 80, below: 1700, fade: [0.006, 0.16] },
  { from: tub, at: off, after: 0.16, speed: 0.8, level: 0.3, above: 200, below: 1600 },
];

/**
 * Water in the ears, heard from the inside. No microphone has been in there, so it is made of water
 * in narrow things: a straw, a bottle and a drain.
 */
export const inEars: readonly Blend[] = [
  {
    name: 'ear-slosh',
    takes: [
      [gurgle([0.38, 0.75], [0.5, 0.62]), heave([1.62, 2.0], 0.7)],
      [gurgle([2.96, 3.3], [0.62, 0.48]), heave([4.4, 4.75], 0.75)],
      [gurgle([4.2, 4.66], [0.52, 0.66]), heave([8.05, 8.35], 0.65)],
      [gurgle([5.62, 5.92], 0.46), gurgle([9.62, 9.8], 0.6, 0.5, 0.6), heave([12.8, 13.1], 0.7)],
      [gurgle([6.3, 6.72], [0.6, 0.5]), heave([21.18, 21.5], 0.7)],
      [gurgle([9.42, 9.62], 0.5), gurgle([7.2, 7.4], 0.55, 0.32, 0.7), heave([22.45, 22.8], 0.8)],
    ],
  },
  {
    name: 'ear-drain',
    takes: [
      [
        ...[crackle([2.3, 5.0], 0.18), trickle([0.6, 1.76], 0.05), glug([3.62, 4.08], 0.72)],
        ...[pop([1.855, 1.97], 0.66), last([2.4, 3.0])],
      ],
      [
        ...[crackle([4.2, 6.7], 0.27), trickle([2.4, 3.6], 0), glug([8.6, 8.84], 0.5, 0.75)],
        ...[glug([9.02, 9.24], 1.0, 0.75), pop([3.505, 3.63], 0.7), last([4.2, 4.8])],
      ],
      [
        ...[crackle([5.0, 7.7], 0.15), trickle([4.4, 5.55], 0.06), glug([12.0, 12.25], 0.6, 0.62)],
        ...[pop([7.24, 7.36], 0.62), last([6.1, 6.7])],
      ],
    ],
  },
  {
    name: 'ear-dip',
    takes: [
      dip([12.5, 13.0], [0.4, 0.75], 0.85),
      dip([14.62, 15.12], [2.36, 2.7], 0.9),
      dip([20.42, 20.9], [3.3, 3.62], 0.85),
      dip([36.4, 36.95], [4.95, 5.3], 0.95),
      dip([25.95, 26.5], [6.05, 6.36], 0.9),
      dip([39.85, 40.35], [6.6, 6.92], 0.88),
    ],
  },
  {
    name: 'ear-slap',
    takes: [
      slap([0.4, 0.66], 0.8, [16.05, 16.45]),
      slap([1.68, 2.02], 0.85, [21.58, 21.98]),
      slap([3.8, 4.1], 0.8, [16.84, 17.2]),
      slap([8.1, 8.42], 0.78, [17.9, 18.3]),
      slap([21.2, 21.5], 0.85, [21.92, 22.28]),
      slap([22.48, 22.82], 0.9, [31.44, 31.8]),
    ],
  },
];

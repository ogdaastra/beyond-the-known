import type { Blend, Layer } from './source';
import { usc } from './source';

const men = 'ia601600.us.archive.org/27/items/Red_Library_Voices_Men_1';
const breathing = usc(men, 'R15-52-Man Breathing In and Out', []);
const spent = usc(men, 'R15-33-Man Out of Breath', []);
const sighs = usc(men, 'R15-42-Man Sighing', []);
const choking = usc(men, 'R15-46-Man Choking', []);
const drowning = usc(
  'ia601600.us.archive.org/12/items/Red_Library_Water_1',
  'R08-56-Man Choking on Water',
  [],
);
const mask = usc(
  'ia601600.us.archive.org/10/items/GOLD_TAPE_39_Miscellaneous',
  'G39-02-Underwater Breathing',
  [],
);

type Span = readonly [from: number, to: number];

/** Air through the open mouth, which is most of what is heard of a breath that is meant. */
const mouth = (at: Span, after: number, speed: number, level: number, out = 0.09): Layer => ({
  ...{ from: breathing, at, after, speed, level },
  ...{ above: 130, below: 6500, fade: [0.05, out] },
});
/** The valve of the mask, which opens as wide as it goes. */
const valve = (at: Span, after: number, speed: number, level: number): Layer => ({
  ...{ from: mask, at, after, speed, level },
  ...{ above: 90, below: 5200, fade: [0.05, 0.07] },
});
/** The throat shuts behind it. After that there is nothing. */
const shut = (after: number): Layer => ({
  ...{ from: choking, at: [4.276, 4.36], after, speed: 0.8, level: 0.2 },
  ...{ above: 90, below: 900, fade: [0.004, 0.05] },
});
/** A chest that heaves against a shut throat, heard through their own bones. */
const heave = (at: Span, speed: number): readonly Layer[] => [
  { from: choking, at, speed, above: 55, below: 480, fade: [0.03, 0.12] },
];
/** Stale air, all of it at once. */
const burst = (from: Layer['from'], at: Span): Layer => ({
  ...{ from, at, level: 0.75, above: 90, below: 4200, fade: [0.008, 0.09] },
});
/** The first air after that, dragged in through a throat that has not quite opened yet. */
const drag = (at: Span, after: number, speed: number): Layer => ({
  ...{ from: drowning, at, after, speed, level: 1.1 },
  ...{ above: 110, below: 4200, fade: [0.03, 0.06] },
});

/** The same throat with a little voice in it, behind lips that stay shut. */
const stifled = (at: Span, after: number, speed: number): Layer => ({
  ...{ from: choking, at, after, speed, level: 0.8 },
  ...{ above: 90, below: 620, fade: [0.02, 0.09] },
});
/** The valve opens and nothing comes, and the throat pulls at it all the same. */
const empty = (at: Span, from: Span, speed: number, ends: number): readonly Layer[] => [
  { ...drag(from, 0.03, speed), above: 280, below: 3600, fade: [0.05, 0.03] },
  { ...valve(at, 0, 0.8, 0.5), above: 200 },
  { ...shut(ends), level: 0.4 },
];
/** As much air as fits in, through a throat that opens on the way, and it takes all of a second. */
const flood = (from: Span, then: Span, at: Span, speed: number): readonly Layer[] => [
  { ...drag(from, 0, 0.5), level: 1.2 },
  { ...drag(then, 0.24, 0.46), level: 0.9 },
  { ...mouth(at, 0.3, speed, 1.1, 0.16), fade: [0.16, 0.16] },
];

/**
 * A breath that is held: drawn in on purpose, fought for, and let go of or lost. All of it comes from
 * people who breathe, and from one who has just had his head under water.
 */
export const held: readonly Blend[] = [
  {
    name: 'hold-in',
    takes: [
      [mouth([1.7, 2.62], 0, 1.1, 1), valve([3.72, 4.6], 0, 1.05, 0.26), shut(0.84)],
      [mouth([5.08, 6.0], 0, 1.14, 1), valve([9.11, 9.98], 0, 1.08, 0.26), shut(0.82)],
      [mouth([8.33, 9.38], 0, 1.18, 1), valve([14.35, 15.3], 0, 1.07, 0.26), shut(0.89)],
    ],
  },
  {
    name: 'hold-heave',
    takes: [
      heave([4.74, 5.12], 0.72),
      heave([9.21, 9.52], 0.62),
      heave([12.56, 12.84], 0.66),
      heave([15.25, 15.6], 0.8),
      heave([13.02, 13.34], 0.6),
    ],
  },
  {
    // In their own time, and through the mask.
    name: 'hold-out',
    takes: [
      [mouth([2.78, 3.78], 0, 0.92, 1, 0.35)],
      [mouth([6.1, 7.2], 0, 0.96, 1, 0.35)],
      [
        {
          ...{ from: sighs, at: [25.08, 26.14], speed: 0.94 },
          ...{ above: 130, below: 6500, fade: [0.05, 0.35] },
        },
      ],
    ],
  },
  {
    name: 'hold-gasp',
    takes: [
      [
        burst(spent, [4.86, 5.2]),
        ...[drag([12.28, 12.5], 0.27, 0.66), mouth([5.1, 6.0], 0.3, 1.3, 0.75)],
        valve([6.33, 7.2], 0.29, 1.25, 0.26),
      ],
      [
        burst(sighs, [88.93, 89.22]),
        ...[drag([11.53, 11.76], 0.24, 0.6), mouth([1.72, 2.62], 0.27, 1.36, 0.75)],
        valve([11.69, 12.55], 0.26, 1.28, 0.26),
      ],
      [
        burst(spent, [6.02, 6.4]),
        ...[drag([12.28, 12.5], 0.31, 0.58), mouth([8.36, 9.38], 0.34, 1.42, 0.75)],
        valve([17.1, 17.95], 0.33, 1.2, 0.26),
      ],
    ],
  },
  // And one that is not there any more: the last pull at an empty tank, a body that fights for it, and
  // the first air after that.
  {
    name: 'air-empty',
    takes: [
      empty([3.72, 4.12], [12.28, 12.5], 0.5, 0.5),
      empty([9.11, 9.5], [11.53, 11.76], 0.52, 0.49),
    ],
  },
  {
    name: 'air-fight',
    takes: [
      [...heave([4.74, 5.12], 0.66), stifled([6.71, 6.97], 0.1, 0.86)],
      [...heave([9.21, 9.52], 0.6), stifled([8.51, 8.62], 0.08, 0.7)],
      [...heave([12.56, 12.84], 0.62), stifled([7.83, 8.12], 0.12, 0.8)],
      [...heave([15.25, 15.6], 0.7), stifled([10.25, 10.5], 0.09, 0.74)],
      [...heave([13.02, 13.34], 0.58), stifled([6.76, 6.97], 0.14, 0.74)],
    ],
  },
  {
    name: 'air-gasp',
    takes: [
      flood([12.28, 12.5], [11.53, 11.76], [5.08, 6.0], 0.92),
      flood([11.53, 11.76], [12.28, 12.5], [8.33, 9.38], 1),
    ],
  },
];

import type { Blend, Layer } from './source';
import { usc } from './source';

const mouth = usc(
  'ia601609.us.archive.org/33/items/Red_Library_Sci-Fi',
  'R15-53-Blood Sucking',
  [],
);
const throat = usc(
  'ia601600.us.archive.org/27/items/Red_Library_Voices_Men_1',
  'R15-30-Man Breathing Heavily',
  [],
);

/** Heard through their own bones, which take the top off everything. */
const inside = { above: 45, below: 1500 } as const;
/** Spit gathers on the tongue. */
const gather = (at: readonly [number, number], speed: number): Layer => ({
  ...{ from: mouth, at, speed, level: 0.3, ...inside },
  fade: [0.02, 0.05],
});
/** The tongue lets go of the roof of the mouth. */
const tongue = (after: number, speed: number): Layer => ({
  ...{ from: mouth, at: [12.985, 13.05], after, speed, level: 0.75, ...inside },
  fade: [0.004, 0.03],
});
/** The throat closes behind it and sinks. */
const sink = (after: number, speed: readonly [number, number]): Layer => ({
  ...{ from: throat, at: [10.62, 10.92], after, speed, level: 0.36, above: 45, below: 700 },
  fade: [0.05, 0.12],
});
/** And both ears click as it goes down. */
const down = (after: number, speed: number): Layer => ({
  ...{ from: mouth, at: [19.372, 19.425], after, speed, level: 1.05, ...inside },
  fade: [0.004, 0.03],
});
const ears = (after: number, speed: number): Layer => ({
  ...{ from: throat, at: [12.09, 12.21], after, speed, level: 0.4, ...inside },
  fade: [0.01, 0.05],
});

/** A throat that closes and sinks, and nothing that clicks: the ears clear softly after it. */
const softly = (level: number, speed: readonly [number, number], after = 0.1): Layer => ({
  ...sink(after, speed),
  level,
});

/**
 * A dry mouth, swallowed. Nobody has given away a recording of just that, so it is put together
 * from the mouths and throats of two people, in the order in which a swallow happens.
 */
export const swallow: readonly Blend[] = [
  {
    name: 'swallow',
    takes: [
      [gather([14.28, 14.42], 0.8), tongue(0.17, 0.62), sink(0.21, [0.8, 0.6]), down(0.52, 0.6)],
      [
        ...[gather([14.4, 14.57], 0.85), tongue(0.2, 0.56), sink(0.24, [0.74, 0.56])],
        ...[down(0.6, 0.54), ears(0.68, 0.8)],
      ],
      [tongue(0.03, 0.6), sink(0.07, [0.86, 0.62]), down(0.38, 0.64), ears(0.47, 0.9)],
    ],
  },
  {
    name: 'ear-swallow',
    takes: [
      [gather([14.28, 14.42], 0.8), softly(0.5, [0.8, 0.6])],
      [gather([14.4, 14.57], 0.85), softly(0.5, [0.74, 0.56], 0.14)],
      [gather([14.3, 14.46], 0.75), softly(0.5, [0.86, 0.62], 0.12)],
    ],
  },
];

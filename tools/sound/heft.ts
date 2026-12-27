import type { Blend, Layer } from './source';
import { usc } from './source';

type Span = readonly [from: number, to: number];

const men = 'ia601606.us.archive.org/31/items/Red_Library_Voices_Men_2';
const strains = usc(men, 'R26-08-Man Grunts and Strains', []);
const more = usc(men, 'R27-23-Man Grunts and Strains', []);
const saddle = usc(
  'ia903106.us.archive.org/33/items/Red_Library_Foley_Props_5',
  'R27-30-Drop Heavy Saddle onto Wagon',
  [],
);
const canvas = usc(
  'ia601603.us.archive.org/32/items/Red_Library_Foley_Props_1',
  'R17-26-Canvas Bag',
  [],
);
const boots = usc(
  'ia601602.us.archive.org/1/items/Red_Library_Footsteps_1',
  'R10-09-Heavy Boots on Wooden Floor',
  [],
);
const mud = usc(
  'ia601608.us.archive.org/13/items/Red_Library_Footsteps_4',
  'R25-21-Muddy Footsteps with Bridle Rattles',
  [],
);
const wading = usc(
  'ia601803.us.archive.org/29/items/Red_Library_Footsteps_2',
  'R10-31-Walking in Water',
  [],
);
const tub = usc(
  'ia600800.us.archive.org/16/items/Red_Library_Water_2',
  'R27-11-Water Splash Into and Out of Tub.',
  [],
);

/** Held back behind the teeth for as long as it goes up, and let go at the top. */
const lifted = (below: number): readonly (readonly Layer[])[] =>
  (
    [
      [more, [0.95, 2.33]],
      [strains, [12.33, 13.4]],
      [strains, [18.24, 18.86]],
    ] as const
  ).map(([from, at]) => [{ from, at, speed: 0.9, above: 110, below, fade: [0.05, 0.16] }]);

/** A boot with a lot of weight on it. Only what goes through the ground, without the floor. */
const trodden = (at: Span): readonly Layer[] => [
  { from: boots, at, speed: 0.8, above: 38, below: 260, fade: [0.006, 0.12] },
];

/** A boot with the sea still in it. */
const squelched = (step: Span, water: Span, speed: number): readonly Layer[] => [
  { from: mud, at: step, speed, above: 130, below: 2600, fade: [0.01, 0.08] },
  {
    ...{ from: wading, at: water, after: 0.05, speed: 0.95, level: 0.4 },
    ...{ above: 420, below: 4200, fade: [0.05, 0.18] },
  },
];

/** What is heard of somebody who lifts heavy things, and climbs out of the sea with it in their suit. */
export const heft: readonly Blend[] = [
  { name: 'heft-lift', takes: lifted(3600) },
  // The same, held in behind the mask.
  { name: 'heft-lift-mask', takes: lifted(800) },
  {
    // Into the pack, which gives, and settles on their back.
    name: 'heft-set',
    takes: [
      [
        { from: canvas, at: [11.68, 12.2], level: 0.5, above: 120, fade: [0.02, 0.12] },
        { from: saddle, at: [1.12, 1.95], after: 0.16, speed: 0.9, below: 2600, fade: [0.01, 0.3] },
      ],
      [
        { from: canvas, at: [31.48, 32.0], level: 0.5, above: 120, fade: [0.02, 0.12] },
        {
          from: saddle,
          at: [12.05, 12.95],
          after: 0.16,
          speed: 0.9,
          below: 2600,
          fade: [0.01, 0.3],
        },
      ],
    ],
  },
  {
    name: 'heft-step',
    takes: [
      trodden([1.2, 1.5]),
      trodden([2.72, 3.04]),
      trodden([3.7, 4.03]),
      trodden([7.29, 7.7]),
      trodden([9.5, 9.8]),
      trodden([12.58, 12.88]),
    ],
  },
  {
    name: 'squelch',
    takes: [
      squelched([16.812, 17.08], [6.52, 6.95], 0.84),
      squelched([17.248, 17.55], [15.7, 16.15], 0.86),
      squelched([21.624, 21.9], [18.52, 18.95], 0.82),
      squelched([23.708, 24.1], [19.24, 19.68], 0.88),
      squelched([28.988, 29.46], [21.22, 21.66], 0.86),
      squelched([30.152, 30.58], [24.75, 25.18], 0.82),
    ],
  },
  {
    // Buckets of it, all at once, and then in strings.
    name: 'pour-off',
    takes: [
      [{ from: tub, at: [36.6, 40.6], speed: 0.94, above: 70, below: 5200, fade: [0.08, 1.7] }],
      [{ from: tub, at: [21.15, 25.2], speed: 0.88, above: 70, below: 5200, fade: [0.08, 1.7] }],
    ],
  },
];

import type { Blend, Cut, Layer, Source } from './source';
import { usc } from './source';

const props = {
  1: 'ia601603.us.archive.org/32/items/Red_Library_Foley_Props_1',
  2: 'ia601502.us.archive.org/0/items/Red_Library_Foley_Props_2',
  4: 'ia601601.us.archive.org/21/items/Red_Library_Foley_Props_4',
  5: 'ia903106.us.archive.org/33/items/Red_Library_Foley_Props_5',
} as const;
const from = (box: keyof typeof props, name: string, cuts: readonly Cut[]) =>
  usc(props[box], name, cuts);

/** What is heard of hands that open a pack, bind an arm and pull a suit on. */
export const byHand: readonly Source[] = [
  from(1, 'R17-26-Canvas Bag', [
    {
      name: 'hand-pack',
      at: [
        [11.68, 12.36],
        [31.48, 32.14],
        [30.88, 31.3],
      ],
      fade: [0.02, 0.12],
    },
  ]),
  from(1, 'R16-40-Handling Plastic Objects', [
    {
      name: 'hand-lid',
      at: [
        [7.82, 8.2],
        [2.6, 2.95],
      ],
      fade: [0.004, 0.08],
    },
  ]),
  from(5, 'R30-41-Pull Corks Out of Bottle', [
    {
      name: 'hand-uncork',
      at: [
        [1.86, 2.2],
        [3.51, 3.84],
        [5.6, 6.0],
        [7.08, 7.42],
      ],
    },
  ]),
  from(4, 'R20-12-Paper Rips', [{ name: 'hand-tear', at: [[7.48, 8.14]], fade: [0.005, 0.08] }]),
  // A bandage going round an arm, once for every take.
  from(2, 'R18-13-Heavy Clothing Movement in Room', [
    {
      name: 'hand-wind',
      at: [
        [5.68, 6.2],
        [29.62, 30.12],
        [30.98, 31.5],
        [24.82, 25.36],
      ],
      above: 180,
      fade: [0.06, 0.14],
    },
    { name: 'hand-rub', at: [[18.7, 19.6]], above: 180, fade: [0.05, 0.2] },
    // Stiff, heavy cloth that is hauled up one arm.
    {
      name: 'suit-pull',
      at: [
        [27.88, 28.92],
        [32.36, 33.4],
      ],
      above: 90,
      fade: [0.08, 0.25],
    },
  ]),
  from(2, 'R18-14-Heavy Clothing Movement in Room', [
    { name: 'hand-rub', at: [[8.6, 9.44]], above: 180, fade: [0.05, 0.2] },
    {
      name: 'hand-pad',
      at: [
        [16.71, 17.0],
        [25.36, 25.6],
      ],
      below: 3800,
      fade: [0.006, 0.1],
    },
    { name: 'suit-pull', at: [[10.9, 11.94]], above: 90, fade: [0.08, 0.25] },
    { name: 'suit-settle', at: [[24.42, 25.1]], above: 90, fade: [0.03, 0.25] },
  ]),
  usc('ia600804.us.archive.org/33/items/Red_Library_Machines_2', 'R23-47-Zipper being Zipped', [
    { name: 'suit-zip', at: [[0.32, 0.93]], fade: [0.005, 0.05] },
  ]),
];

const crunch = from(4, 'R04-38-Crackling and Crunching', []);
const water = usc(
  'ia601600.us.archive.org/12/items/Red_Library_Water_1',
  'R17-57-Water Bottle Pouring',
  [],
);
const mouth = usc(
  'ia601609.us.archive.org/33/items/Red_Library_Sci-Fi',
  'R15-53-Blood Sucking',
  [],
);
const men = 'ia601600.us.archive.org/27/items/Red_Library_Voices_Men_1';
const throat = usc(men, 'R15-30-Man Breathing Heavily', []);
const breathing = usc(men, 'R15-52-Man Breathing In and Out', []);
const sighs = usc(men, 'R15-42-Man Sighing', []);

type Span = readonly [from: number, to: number];

/** Something dry that breaks between the teeth, and what the jaw makes of it. */
const bitten = (at: Span): readonly Layer[] => [
  { from: crunch, at, above: 120, below: 7500, fade: [0.004, 0.09] },
  { from: crunch, at, speed: 0.8, level: 0.4, above: 130, below: 900, fade: [0.004, 0.12] },
];
/** Once down with the teeth, heard from the inside. Less of it is left to break each time. */
const chewed = (at: Span, after: number, left: number): readonly Layer[] => [
  {
    ...{ from: crunch, at, after, speed: 0.74, level: 0.9 * left },
    ...{ above: 60, below: 500 + 1300 * left, fade: [0.03, 0.09] },
  },
  {
    ...{ from: mouth, at: [14.28, 14.5], after: after + 0.05, speed: 0.8, level: 0.25 },
    ...{ above: 60, below: 1400, fade: [0.03, 0.06] },
  },
];
/** The throat closes behind a mouthful and sinks, and the ears click as it goes down. */
const down = (after: number, speed: number): readonly Layer[] => [
  {
    ...{ from: throat, at: [10.62, 10.92], after, speed: [speed, speed * 0.76], level: 0.32 },
    ...{ above: 80, below: 800, fade: [0.03, 0.12] },
  },
  {
    ...{ from: mouth, at: [19.372, 19.425], after: after + 0.2, speed: 0.62, level: 0.9 },
    ...{ above: 45, below: 1500, fade: [0.004, 0.03] },
  },
];
/** What runs out of the bottle, or off the rim of a mug, into the mouth. */
const runs = (at: Span, speed: number, level: number): Layer => ({
  ...{ from: water, at, speed, level, above: 110, below: 3200, fade: [0.02, 0.09] },
});
/** Air drawn in over something hot. */
const slurped = (at: Span, after = 0): Layer => ({
  ...{ from: breathing, at, after, speed: 1.35, level: 0.6 },
  ...{ above: 900, below: 7000, fade: [0.05, 0.05] },
});

const squeaky = usc(
  'ia600800.us.archive.org/16/items/Red_Library_Water_2',
  'R23-37-Water and Squeaky Faucet',
  [],
);
const running = usc(
  'ia601604.us.archive.org/22/items/GOLD_TAPE_53_54_Water',
  'G53-22-Faucet Running',
  [],
);
/** Fine jets, and the same water where it runs off again. */
const sprayed = (jets: Span, runs: Span): readonly Layer[] => [
  { from: squeaky, at: jets, above: 260, fade: [0.45, 0.45] },
  { from: running, at: runs, level: 0.7, above: 320, below: 7000, fade: [0.45, 0.45] },
];

/** A suit that is rinsed under a hand shower. */
export const rinsing: readonly Blend[] = [
  {
    // The valve squeaks, and then the water comes.
    name: 'rinse-on',
    takes: [
      [
        { from: squeaky, at: [8.92, 9.36], level: 0.6, above: 300, fade: [0.02, 0.08] },
        { from: squeaky, at: [10.1, 11.1], after: 0.34, above: 260, fade: [0.05, 0.45] },
      ],
    ],
  },
  {
    name: 'rinse-spray',
    takes: [
      sprayed([10.7, 12.6], [10, 11.9]),
      sprayed([12, 13.9], [20, 21.9]),
      sprayed([13.4, 15.3], [30, 31.9]),
      sprayed([0.5, 2.4], [40, 41.9]),
    ],
  },
  {
    name: 'rinse-off',
    takes: [[{ from: squeaky, at: [15.1, 16.1], above: 260, fade: [0.3, 0.1] }]],
  },
];

/** Eating and drinking, mostly heard through their own bones. */
export const mouthfuls: readonly Blend[] = [
  {
    name: 'hand-bite',
    takes: [bitten([0.63, 1]), bitten([4.97, 5.38]), bitten([8.9, 9.18]), bitten([6.34, 6.68])],
  },
  {
    name: 'hand-chew',
    takes: [
      [
        ...chewed([1.05, 1.2], 0, 1),
        ...chewed([7.45, 7.7], 0.31, 0.7),
        ...chewed([7.96, 8.16], 0.63, 0.45),
      ],
      [
        ...chewed([6.9, 7.06], 0, 1),
        ...chewed([1.76, 2], 0.29, 0.75),
        ...chewed([8.22, 8.5], 0.62, 0.45),
      ],
    ],
  },
  {
    name: 'hand-gulp',
    takes: [
      [runs([16.3, 16.72], 0.8, 0.55), ...down(0.12, 0.92)],
      [runs([16.78, 17.18], 0.76, 0.55), ...down(0.1, 0.84)],
      [runs([22.5, 22.9], 0.74, 0.55), ...down(0.12, 0.88)],
    ],
  },
  {
    name: 'hand-sip',
    takes: [
      [slurped([1.8, 2.15]), runs([6.6, 6.95], 1, 0.4), ...down(0.24, 0.95)],
      [slurped([5.3, 5.62]), runs([8.33, 8.68], 1, 0.4), ...down(0.22, 0.88)],
      [slurped([8.6, 8.94]), runs([22.5, 22.84], 1.05, 0.4), ...down(0.24, 0.91)],
    ],
  },
  {
    // That was good.
    name: 'hand-ahh',
    takes: (
      [
        [56.63, 57.32],
        [21.03, 21.98],
        [81.05, 81.76],
      ] as const
    ).map((at) => [{ from: sighs, at, above: 130, below: 6000, fade: [0.05, 0.25] }]),
  },
];

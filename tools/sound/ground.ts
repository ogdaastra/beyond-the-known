import type { Blend, Layer } from './source';
import { usc } from './source';

type Span = readonly [from: number, to: number];

const dirt = usc(
  'ia601609.us.archive.org/22/items/Red_Library_Foley_Props_3',
  'R23-18-Movement on Dirt',
  [],
);
const struggle = usc(
  'ia601603.us.archive.org/32/items/Red_Library_Foley_Props_1',
  'R09-55-Struggle in Dirt',
  [],
);
const debris = usc(
  'ia601603.us.archive.org/26/items/SSE_Library_DIRT_SAND',
  'MOVEMENT/DIRTMvmt_Falling rock & dirt debris_CS_USC',
  [],
);
const poked = usc(
  'ia601603.us.archive.org/26/items/SSE_Library_DIRT_SAND',
  'MISC/DIRTMisc_Digging with shovel; poking ground_CS_USC',
  [],
);
const crunch = usc(
  'ia601601.us.archive.org/21/items/Red_Library_Foley_Props_4',
  'R04-38-Crackling and Crunching',
  [],
);
const ice = usc(
  'ia600600.us.archive.org/9/items/SSE_Library_ICE',
  'CRASH & DEBRIS/ICECrsh_Dropping large piece of ice onto cement;_CS_USC',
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

/** Both hands go into dry sand, and grains run back between the fingers as it is lifted. */
const scooped = (push: Span, run: Span, speed: number): readonly Layer[] => [
  { from: dirt, at: push, speed, above: 160, below: 6500, fade: [0.03, 0.22] },
  {
    ...{ from: struggle, at: run, after: 0.16, level: 0.6 },
    ...{ above: 1700, below: 7600, fade: [0.12, 0.42] },
  },
];

/** A blow with a fist, without the floor under it. */
const thud = (at: Span, level: number, below: number, speed: number): Layer => ({
  ...{ from: boots, at, level, speed },
  ...{ above: 45, below, fade: [0.004, 0.12] },
});

/** The crust breaks under a fist, and splinters of it skip away. */
const smashed = (hit: Span, crack: Span, shards: Span, speed: number): readonly Layer[] => [
  thud(hit, 0.7, 420, 0.95),
  { from: crunch, at: crack, speed, above: 420, fade: [0.003, 0.09] },
  {
    ...{ from: ice, at: shards, after: 0.02, speed: speed * 1.2, level: 0.55 },
    ...{ above: 900, fade: [0.012, 0.3] },
  },
];

/** A boot that comes down flat on wet clay. The clay gives, cracks, and lets go of the sole. */
const stamped = (hit: Span, give: Span, crack: Span, speed: number): readonly Layer[] => [
  thud(hit, 1, 300, 0.78),
  {
    from: mud,
    at: give,
    after: 0.01,
    speed,
    level: 0.7,
    above: 130,
    below: 2400,
    fade: [0.008, 0.1],
  },
  {
    ...{ from: poked, at: crack, after: 0.005, speed: 0.74, level: 0.6 },
    ...{ above: 150, below: 3200, fade: [0.004, 0.14] },
  },
];

/** What is heard of somebody who takes loose ground with their own hands and boots. */
export const ground: readonly Blend[] = [
  {
    name: 'sand-scoop',
    takes: [
      scooped([8.64, 9.24], [0.62, 1.32], 0.96),
      scooped([3.0, 3.62], [8.22, 8.92], 1),
      scooped([6.4, 7.0], [13.5, 14.2], 0.94),
      scooped([1.5, 2.08], [1.6, 2.3], 1.04),
    ],
  },
  {
    name: 'salt-smash',
    takes: [
      smashed([1.2, 1.5], [8.91, 9.2], [0.42, 1.02], 0.96),
      smashed([3.7, 4.03], [5.0, 5.36], [0.72, 1.32], 1),
      smashed([9.5, 9.8], [6.36, 6.7], [0.95, 1.6], 1.04),
    ],
  },
  {
    name: 'clay-stomp',
    takes: [
      stamped([2.72, 3.04], [16.812, 17.08], [2.89, 3.2], 0.8),
      stamped([7.29, 7.7], [17.248, 17.55], [3.22, 3.54], 0.84),
      stamped([12.58, 12.88], [21.624, 21.9], [4.46, 4.82], 0.78),
      stamped([9.5, 9.8], [23.708, 24.1], [0.1, 0.5], 0.82),
    ],
  },
  {
    // The two handfuls slide off the palms into a bag.
    name: 'sand-pour',
    takes: [
      [
        { from: struggle, at: [5.2, 6.1], above: 1300, below: 7600, fade: [0.12, 0.5] },
        { from: debris, at: [5.98, 6.76], after: 0.05, level: 0.45, above: 500, fade: [0.1, 0.4] },
      ],
      [
        { from: struggle, at: [11.6, 12.5], above: 1300, below: 7600, fade: [0.12, 0.5] },
        { from: debris, at: [2.26, 3.1], after: 0.05, level: 0.45, above: 500, fade: [0.1, 0.4] },
      ],
    ],
  },
];

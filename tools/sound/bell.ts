import type { Blend, Cut, Layer, Source } from './source';
import { usc } from './source';

/**
 * The glass ball on its cable, and what takes hold of it. Suckers are a rubber plunger, corks and wet
 * window rubber, all slowed down until each of them could be as wide as a door.
 */
const misc = 'ia601600.us.archive.org/10/items/GOLD_TAPE_39_Miscellaneous';
const props = (nth: 1 | 2 | 3 | 5) =>
  ({
    1: 'ia601603.us.archive.org/32/items/Red_Library_Foley_Props_1',
    2: 'ia601502.us.archive.org/0/items/Red_Library_Foley_Props_2',
    3: 'ia601609.us.archive.org/22/items/Red_Library_Foley_Props_3',
    5: 'ia903106.us.archive.org/33/items/Red_Library_Foley_Props_5',
  })[nth];
const tapes = {
  plunger: usc(misc, 'G39-14-Rubber Plunger', []),
  corks: usc(props(5), 'R30-41-Pull Corks Out of Bottle', []),
  rubber: usc(
    'ia601602.us.archive.org/25/items/GOLD_TAPE_31_Doors',
    'G31-26-Squeaky Car Window and Door',
    [],
  ),
  ground: usc(props(1), 'R10-52-Large Object Dragged on Ground', []),
  wood: usc(props(2), 'R18-47-Drag Large Object Over Wood', []),
  band: usc(props(3), 'R25-15-Pluck Giant Rubber Band', []),
  door: usc(
    'ia601609.us.archive.org/22/items/Red_Library_Creaks',
    'R29-47-Giant Door Creaks and Rattles',
    [],
  ),
  press: usc(
    'ia600408.us.archive.org/10/items/SSE_Library_METAL',
    'MISC/METLMisc-CAR CRUSHER_Car body crushed by machine; leaks and moans_CS_USC',
    [],
  ),
  crane: usc(
    'ia601607.us.archive.org/30/items/SSE_Library_VEHICLES',
    'CONSTRUCTION/VEHCnst_Construction crane lifts large object_CS_USC',
    [],
  ),
  gurgle: usc(
    'ia601600.us.archive.org/12/items/Red_Library_Water_1',
    'R13-57-Heavy Water Gurgles',
    [],
  ),
  buoy: usc(
    'ia600709.us.archive.org/23/items/SSE_Library_BELLS',
    'MISC/BELLMisc-BOUY_Bell buoy_CS_USC',
    [],
  ),
  signal: usc(
    'ia600709.us.archive.org/23/items/SSE_Library_BELLS',
    'MISC/BELLMisc-NAVY_Submarine signal bell_CS_USC',
    [],
  ),
} as const satisfies Record<string, Source>;

type Tape = keyof typeof tapes;
type More = Partial<Omit<Layer, 'from' | 'at'>>;
/** A stretch of one of the tapes, in seconds. Nothing in the sea is as bright as it was in a room. */
const of = (tape: Tape, from: number, to: number, more: More = {}): Layer => {
  const { page, file, author, licence } = tapes[tape];
  return {
    from: { page, file, author, licence },
    ...{ at: [from, to], above: 50, below: 2600, fade: [0.004, 0.12] },
    ...more,
  };
};
const cut = (tape: Tape, cuts: readonly Cut[]): Source => ({ ...tapes[tape], cuts });

/** What is used as it was recorded: the bell of the float, the telegraph, the winch and the frame. */
export const bellTapes: readonly Source[] = [
  cut('buoy', [
    {
      name: 'bell-toll',
      at: [
        [7.91, 11.1],
        [15.88, 19.6],
        [23.68, 27],
        [31.87, 35.2],
      ],
      ...{ below: 3000, fade: [0.004, 1.4] },
    },
  ]),
  cut('signal', [{ name: 'bell-order', at: [[2.02, 3.92]], fade: [0.003, 1] }]),
  cut('door', [
    {
      name: 'bell-creak',
      at: [
        [4.71, 6.91],
        [8.5, 10.58],
        [11.91, 14.36],
      ],
      ...{ below: 2600, fade: [0.15, 0.5] },
    },
  ]),
  cut('crane', [{ name: 'bell-winch', at: [[20, 38]], below: 1100, loop: 3 }]),
  cut('ground', [{ name: 'brooder-drag', at: [[3.98, 9.1]], above: 60, below: 2400, loop: 0.8 }]),
];

/** A sucker lets go: the pop of it, and the rubber that comes after. */
const pop = (from: number, to: number, speed: number, cork: number): readonly Layer[] => [
  of('plunger', from, to, { speed: [speed, speed * 0.86], below: 2200, fade: [0.003, 0.05] }),
  of('corks', cork, cork + 0.3, { after: 0.02, speed: speed * 0.7, level: 0.5 }),
];
const POPS = { seconds: 0.9, wet: 0.14, dull: 1100 } as const;
const CORKS = [1.86, 3.51, 8.92] as const;

export const bellWorks: readonly Blend[] = [
  {
    // One strand of a cable as thick as a wrist goes, and all of the rest takes up the weight.
    name: 'bell-strand',
    water: { seconds: 2.4, wet: 0.2, dull: 1600 },
    takes: [
      [13.87, 18.94],
      [28.54, 13.87],
    ].map(([a = 0, b = 0]) => [
      of('press', 3.46, 3.92, { speed: 0.8 }),
      of('band', a, a + 1.6, { after: 0.03, speed: [0.62, 0.5], fade: [0.003, 1] }),
      of('band', b, b + 1.6, { after: 0.16, speed: [0.44, 0.36], level: 0.6, fade: [0.003, 1] }),
      of('door', 8.5, 10.1, { after: 0.3, speed: 0.6, level: 0.5, fade: [0.2, 0.7] }),
    ]),
  },
  {
    name: 'brooder-sucker',
    water: POPS,
    takes: [
      pop(7.36, 7.55, 0.56, CORKS[0]),
      pop(8.35, 8.5, 0.5, CORKS[1]),
      pop(5.8, 5.95, 0.6, CORKS[2]),
      pop(10.44, 10.57, 0.52, CORKS[1]),
      pop(11.97, 12.12, 0.62, CORKS[0]),
      pop(8.78, 8.93, 0.66, CORKS[2]),
    ],
  },
  {
    name: 'brooder-squeak',
    water: POPS,
    takes: [
      [8.65, 9.31, 0.46],
      [13.56, 14.28, 0.42],
      [18.49, 19.1, 0.5],
    ].map(([a = 0, b = 0, speed = 1]) => [
      of('rubber', a, b, { speed: [speed, speed * 0.8], below: 1700, fade: [0.05, 0.2] }),
      of('rubber', a + 0.1, b, { after: 0.05, speed: speed * 0.55, level: 0.7, below: 1400 }),
    ]),
  },
  {
    // An arm comes down on the glass, right beside whoever sits behind it.
    name: 'brooder-lands',
    water: { seconds: 2, wet: 0.2, dull: 900 },
    small: [160, 0.5, 1.3],
    takes: [
      [9.71, 9.99, 11.26, 11.8],
      [7.36, 7.7, 9.71, 10.12],
      [11.26, 11.55, 8.1, 8.5],
    ].map(([a = 0, b = 0, c = 0, d = 0], i) => [
      of('press', 3.46, 3.95, { speed: 0.55, below: 900, fade: [0.004, 0.3] }),
      of('plunger', a, b, { speed: [0.44, 0.36] }),
      of('corks', CORKS[i % 3] ?? 1.86, (CORKS[i % 3] ?? 1.86) + 0.34, { speed: 0.34, level: 0.8 }),
      of('plunger', c, d, { after: 0.3, speed: 0.4, level: 0.6 }),
      of('ground', 6.02, 7.2, { after: 0.25, speed: 0.4, level: 0.4, below: 700, fade: [0.3, 1] }),
    ]),
  },
  {
    // All of them along the arm, one after another.
    name: 'brooder-lifts',
    water: { seconds: 1.8, wet: 0.2, dull: 1000 },
    takes: [
      [
        of('plunger', 4.1, 6.78, { speed: [0.62, 0.74], below: 2000 }),
        of('ground', 4, 6.8, { after: 0.4, speed: 0.5, level: 0.45, below: 800, fade: [0.8, 2] }),
      ],
      [
        of('plunger', 8.1, 10.74, { speed: [0.56, 0.7], below: 2000 }),
        of('ground', 6.02, 8.7, {
          after: 0.4,
          speed: 0.5,
          level: 0.45,
          below: 800,
          fade: [0.8, 2],
        }),
      ],
    ],
  },
  {
    name: 'brooder-presses',
    water: { seconds: 2.2, wet: 0.2, dull: 1100 },
    takes: [
      [
        of('door', 4.71, 6.91, { speed: [0.6, 0.48], fade: [0.4, 0.8] }),
        of('rubber', 13.56, 14.28, {
          after: 0.5,
          speed: 0.3,
          level: 0.6,
          below: 1300,
          fade: [0.3, 0.6],
        }),
        of('press', 17.6, 20.4, {
          after: 0.4,
          speed: 0.6,
          level: 0.4,
          below: 1500,
          fade: [0.5, 1],
        }),
      ],
    ],
  },
  {
    // It goes down, with everything that there is on the drum.
    name: 'brooder-takes',
    water: { seconds: 3.4, wet: 0.24, dull: 1200 },
    small: [160, 0.5, 1.3],
    takes: [
      [
        of('press', 3.46, 3.95, { speed: 0.42, below: 1400, fade: [0.004, 0.4] }),
        of('band', 13.87, 15.6, { after: 0.1, speed: [0.5, 0.3], fade: [0.003, 1] }),
        of('plunger', 11.26, 12.72, { after: 0.35, speed: 0.4, level: 0.8 }),
        of('wood', 2.26, 3.66, {
          after: 0.5,
          speed: 0.4,
          level: 0.7,
          below: 1500,
          fade: [0.2, 1.2],
        }),
        of('door', 8.5, 14.36, { after: 0.7, speed: [0.5, 0.62], level: 0.8, fade: [0.6, 2.4] }),
      ],
    ],
  },
  {
    // Whatever it is set down on is soft, and holds it.
    name: 'brooder-lays',
    water: { seconds: 2.6, wet: 0.26, dull: 800 },
    takes: [
      [
        of('corks', 1.86, 2.2, { speed: 0.26, level: 0.9, below: 900 }),
        of('ground', 6.02, 8.7, { after: 0.2, speed: 0.36, below: 600, fade: [0.5, 2.4] }),
        of('rubber', 18.49, 19.1, {
          after: 0.9,
          speed: 0.3,
          level: 0.4,
          below: 1000,
          fade: [0.3, 0.8],
        }),
      ],
    ],
  },
  {
    // All of it lets go at once, and is gone.
    name: 'brooder-loses',
    water: { seconds: 2.6, wet: 0.24, dull: 1200 },
    takes: [
      [
        of('plunger', 9.71, 12.36, { speed: [0.9, 0.6], below: 2200 }),
        of('corks', 8.92, 9.22, { after: 0.1, speed: 0.34 }),
        of('gurgle', 3.2, 6.2, {
          after: 0.5,
          speed: 0.55,
          level: 0.7,
          below: 1400,
          fade: [0.5, 2.6],
        }),
        of('ground', 4, 7.2, { after: 0.9, speed: 0.45, level: 0.5, below: 700, fade: [0.8, 3] }),
      ],
    ],
  },
  {
    // Something that lay still a long way down is getting up. There is not much of this to be heard.
    name: 'brooder-stops',
    water: { seconds: 4.5, wet: 0.4, dull: 600, wall: 0.12 },
    takes: [
      [
        of('ground', 3.98, 7.2, { speed: 0.32, below: 420, fade: [1.4, 4] }),
        of('rubber', 13.56, 14.28, {
          after: 2.2,
          speed: 0.24,
          level: 0.4,
          below: 600,
          fade: [0.8, 1.2],
        }),
      ],
    ],
  },
  {
    // The water gets going again.
    name: 'brooder-breathes',
    water: { seconds: 4.5, wet: 0.36, dull: 700, wall: 0.12 },
    takes: [
      [
        of('gurgle', 5.6, 11, { speed: [0.3, 0.45], below: 700, fade: [3, 4.5] }),
        of('ground', 32.33, 33.7, {
          after: 0.4,
          speed: 0.3,
          level: 0.4,
          below: 420,
          fade: [1, 2.5],
        }),
      ],
    ],
  },
];

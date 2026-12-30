import type { Blend, Layer } from './source';
import { usc } from './source';
import { stone } from './zoo';

/**
 * What the old machines do when somebody works them: struck, dragged, blown or switched on somewhere
 * on Earth, and played slowly enough to be as large as what it stands for.
 */
type How = Partial<Omit<Layer, 'from' | 'at'>>;
type From = Layer['from'];
/** So many seconds of a tape, as they are heard, which is longer the slower it goes. */
const heard =
  (from: From, usual: How = {}) =>
  (start: number, seconds: number, how: How = {}): Layer => {
    const { speed = 1 } = how;
    const pace = typeof speed === 'number' ? speed : (speed[0] + speed[1]) / 2;
    return { from, at: [start, start + seconds * pace], ...usual, ...how };
  };

const item = (server: string, name: string, tape: string) =>
  usc(`${server}/items/${name}`, tape, []);

/** A church bell, once, with nothing after it for more than two seconds. */
const church = heard(
  item('ia601606.us.archive.org/19', 'GOLD_TAPE_19_20_Bells_Buzzers', 'G20-07-Church Bell'),
  { above: 80, below: 4000 },
);
/** A bell of glass. It holds one note and no other, at this many hertz. */
const glass = heard(
  item(
    'ia600709.us.archive.org/23',
    'SSE_Library_BELLS',
    'HANDBELL/BELLHand_Glass bell; medium size_CS_USC',
  ),
  { above: 150 },
);
const GLASS = 801;
/** One bar of the chime of a department store. */
const bar = heard(
  item(
    'ia600404.us.archive.org/6',
    'Red_Library_Bells_Horns_Whistles',
    'R04-40-Department Store Chimes',
  ),
);
const BAR = 502.3;
const horn = heard(
  item(
    'ia601605.us.archive.org/30',
    'SSE_Library_HORNS',
    'AIR POWERED/HORNAir_Fog horn with echo_CS_USC',
  ),
);
const HORN = 225.5;
const coil = heard(
  item(
    'ia601601.us.archive.org/9',
    'SSE_Library_ELECTRICITY',
    'BUZZ & HUM/ELECBuzz_Tesla coil hum_CHS_USC',
  ),
  { below: 4000 },
);
const COIL = 293.27;
/** A small windmill, held by the pole. Its tube hums, and the note wavers with the wind. */
const mill = heard(
  {
    page: 'https://archive.org/details/aporee_15294_17829',
    file: 'https://dn801701.us.archive.org/0/items/aporee_15294_17829/windgendelicaterotation.mp3',
    author: 'Peter Cusack',
    licence: 'Public domain',
  },
  { above: 70, below: 3500 },
);
const MILL = 206;
/** Something large and heavy, pulled over the ground. */
const drag = heard(
  item(
    'ia601603.us.archive.org/32',
    'Red_Library_Foley_Props_1',
    'R10-52-Large Object Dragged on Ground',
  ),
  { above: 40 },
);
const flood = heard(
  item(
    'ia601604.us.archive.org/4',
    'SSE_Library_WATER',
    'TURBULENT/WATRTurb_Flood waters big flood_CS_USC',
  ),
  { above: 60, below: 2200 },
);
const rumble = heard(
  item('ia601608.us.archive.org/9', 'Red_Library_Nature_Rain', 'R27-29-Good Heavy Rumble'),
  { above: 28, below: 700 },
);

const over = (hertz: number, semitones: number) => hertz * 2 ** (semitones / 12);
/** A block of stone comes down, and so does what was lying on it. */
const block = (after: number, level = 1): readonly Layer[] => [
  ...stone(1, 1.1, { after, speed: 0.42, level }),
  ...stone(3, 1, { after: after + 0.04, speed: 0.55, level: 0.7 * level }),
  ...stone(4, 0.7, { after: after + 0.34, speed: 0.8, level: 0.22 * level }),
];

/** A rock that hangs on something long knocks into the next. Every blow is a little weaker. */
const knocks = [0.05, 0.34, 0.52, 0.97, 1.21, 1.83, 2.36, 3.3] as const;

/** The notes of the hill, from the lowest up. */
const hill = [82.4, 123.5, 164.8, 207.7, 247, 329.6] as const;
const cave = { seconds: 3.4, wet: 0.3, dull: 1300, wall: 0.09 } as const;

export const oldWorks: readonly Blend[] = [
  {
    // A bell on the sea bed takes in one more measure of water. The fuller, the lower.
    name: 'bell-fills',
    takes: [0, 1, 2, 3].map((n) => [
      flood(40 + 2.1 * n, 1.5, { level: 0.55, fade: [0.2, 0.6] }),
      church(14.96, 2.6 - 0.1 * n, {
        ...{ after: 1.05, speed: 0.92 * 2 ** ((-5 * n) / 12), fade: [0.004, 1.5] },
      }),
    ]),
  },
  {
    // A ring as wide as a house turns in the rock, and each of its marks has a note.
    name: 'ring-turns',
    takes: [0, 1, 6, 12].map((semitones, n) => [
      drag(3.95 + 0.06 * n, 1.7, { speed: 0.6 + 0.03 * n, level: 0.9, fade: [0.3, 0.25] }),
      ...stone(2, 0.6, { after: 1.38, speed: 0.6, level: 0.5 }),
      horn(0.7, 1.9, {
        ...{ after: 1.3, speed: over(103.8, semitones) / HORN, level: 0.8, fade: [0.2, 1.2] },
      }),
    ]),
  },
  {
    // A blade as tall as somebody is let round into another part of the wind.
    name: 'vane',
    takes: [0, 7, 13, 19, 25].map((semitones, n) => [
      ...stone(2, 0.3, { speed: 1.5, level: 0.3 }),
      ...stone(4, 0.3, { after: 0.15 + 0.02 * n, speed: 1.6, level: 0.2 }),
      mill(66.5, 2.4, { after: 0.12, speed: over(92.5, semitones) / MILL, fade: [0.6, 1.2] }),
    ]),
  },
  {
    // A block as long as a bus: let down on its bed, and lifted off it.
    name: 'block',
    takes: [
      [
        rumble(34, 1.3, { level: 0.6, fade: [0.1, 0.5] }),
        drag(3.95, 1.1, { speed: 0.5, level: 0.5, fade: [0.15, 0.2] }),
        ...block(1),
      ],
      [
        drag(4.4, 1.2, { speed: 0.46, level: 0.7, fade: [0.05, 0.4] }),
        rumble(36, 2, { after: 0.6, fade: [0.9, 0.7] }),
      ],
    ],
  },
  {
    // Four posts under the hill, tuned to the same chord.
    name: 'post-rings',
    takes: [0, 7, 12, 16].map((semitones) => [
      glass(0.18, 3.3, { speed: over(329.6, semitones) / GLASS, fade: [0.004, 2.2] }),
    ]),
  },
  {
    // A tower as tall as the sea is deep starts to work, from the bottom up.
    name: 'tower-wakes',
    water: cave,
    small: [160, 0.5],
    takes: [
      [51.9, 77.8, 103.8, 155.6, 207.7].flatMap((hertz, n) => {
        const after = 0.2 + 0.85 * n;
        const how = { after, fade: [1.3, 2] } as const;
        return [
          coil(2 + n, 6.6 - after, { ...how, speed: hertz / COIL }),
          coil(5 + n, 6.6 - after, { ...how, speed: (2 * hertz) / COIL, level: 0.35 }),
        ];
      }),
    ],
  },
  {
    name: 'rock-parts',
    water: cave,
    takes: [
      [
        ...[220, 293.7, 415.3].map((hertz, n) =>
          bar(19.14, 3.4, { after: 0.36 * n, speed: hertz / BAR, level: 0.7, fade: [0.003, 2] }),
        ),
        drag(3.95, 4.2, { after: 1.7, speed: 0.55, fade: [1, 1.2], below: 1400 }),
        rumble(35, 4.2, { after: 1.8, level: 0.5, fade: [1, 1.4] }),
      ],
    ],
  },
  {
    name: 'stones-still',
    takes: [
      knocks.flatMap((after, n) =>
        stone(([1, 3, 2, 4] as const)[n % 4] ?? 1, 0.9, {
          ...{ after, speed: 0.66 + 0.09 * ((n * 3) % 4), level: 0.92 ** n },
        }),
      ),
    ],
  },
  {
    name: 'stone-door',
    takes: [
      [
        drag(3.95, 3.4, { after: 0.7, speed: 0.6, fade: [0.8, 0.2] }),
        drag(6.3, 3, { after: 1.05, speed: 0.42, level: 0.6, below: 900, fade: [0.8, 0.2] }),
        ...block(3.95, 0.9),
      ],
    ],
  },
  {
    // Everything that was a little out slides into tune.
    name: 'hill-tunes',
    water: cave,
    small: [150, 0.6],
    takes: [
      hill.flatMap((hertz, n) => {
        const [speed, level] = [hertz / COIL, 1 / (1 + 0.3 * n)];
        const out = speed * (1 + (n % 2 ? 0.055 : -0.055));
        return [
          coil(2 + 0.7 * n, 4.7, { speed: [out, speed], level, fade: [1.4, 0.6] }),
          coil(8 + 0.7 * n, 4.7, { after: 4.2, speed, level, fade: [0.6, 3] }),
        ];
      }),
    ],
  },
  {
    // The same notes are let down again, until only the water is left.
    name: 'hill-falls',
    water: cave,
    small: [150, 0.6],
    takes: [
      [
        flood(41, 9.6, { after: 0.2, level: 0.6, fade: [1.6, 4.5] }),
        ...hill.slice(0, 5).map((hertz, n) => {
          const speed = hertz / COIL;
          return coil(2 + 0.7 * n, 8.6 - n, {
            ...{ speed: [speed, 0.4 * speed] as const, level: 1 / (1 + 0.35 * n), fade: [0.8, 3] },
          });
        }),
      ],
    ],
  },
];

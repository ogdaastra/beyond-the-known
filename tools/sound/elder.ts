import { LEAD, ROOT } from '../../src/core/song-notes';
import type { Blend, Layer, Tune } from './source';
import {
  boiling,
  dirt,
  duet,
  heartbeat,
  humpback,
  rubble,
  ship,
  singer,
  snort,
  spouts,
  trough,
  upsweep,
} from './zoo';

/** The oldest of the giants. What it sings stands on the notes of the others, and is not theirs. */

/** One long call, and the hertz that it holds by itself. */
type Breath = readonly [layer: Layer, own: number, above: number];
const clear: Breath = [singer([35.85, 38.7]), 567, 90];
const clearer: Breath = [singer([5.3, 8.3]), 565, 90];
const mellow: Breath = [singer([42.75, 45.3]), 413, 80];
const mellower: Breath = [singer([12.45, 14.7]), 388, 80];
const chest: readonly Breath[] = [
  [singer([27.0, 29.3]), 179, 60],
  [singer([51.9, 54.0]), 137, 55],
  [singer([23.2, 24.7]), 181, 60],
  [singer([47.6, 49.5]), 168, 60],
];
const thread: Breath = [humpback([15.4, 19.2]), 711, 150];
const longer: Breath = [duet([18.7, 25.4]), 765, 150];

const [E, A, B, D] = [2, (4 / 3) * 2, (3 / 2) * 2, (16 / 9) * 2].map((over) => over * ROOT) as [
  number,
  number,
  number,
  number,
];

/** One note, held for so many seconds, that may give way at its end. It is old, and wavers. */
const note = (
  [layer, own, above]: Breath,
  after: number,
  hertz: number,
  long: number,
  how: Partial<Layer> & Pick<Tune, 'even' | 'sway'> & { readonly sinks?: number } = {},
): Layer => {
  const { even = 0.1, sway = 0.55, sinks = 1, ...rest } = how;
  return {
    ...{ from: layer.from, at: layer.at, above, after: LEAD + after, fade: [0.35, long * 0.45] },
    ...rest,
    sung: {
      ...{ own, even, sway, long },
      notes: [
        [0, hertz * 0.965],
        [0.5, hertz],
        [long * 0.6, hertz],
        [long, hertz * sinks],
      ],
    },
  };
};
/** The same from its chest, an octave further down. */
const under = (which: number, after: number, hertz: number, long: number, level = 0.55): Layer =>
  note(chest[which] ?? mellow, after, hertz / 2, long, { level, sway: 0.4 });
const breath = (after: number, level: number): Layer =>
  snort([12.64, 13.62], { speed: [0.24, 0.13], after, level, fade: [1.6, 3.5] });

/** Three notes down, and it never gets to the fourth. */
const phrases: readonly (readonly Layer[])[] = [
  [
    ...[
      note(clear, 0, 2 * E, 3.6),
      note(mellow, 3.1, D, 3.2),
      note(mellower, 6, B, 5.6, { sinks: 0.95 }),
    ],
    ...[under(0, 0.2, 2 * E, 3.2), under(1, 6.2, B, 4.6, 0.7)],
  ],
  [
    ...[
      note(clearer, 0, 2 * E, 3.9),
      note(mellower, 3.4, D, 2.8),
      note(mellow, 6, B, 5.2, { sinks: 0.94 }),
    ],
    ...[under(2, 0.2, 2 * E, 3.4), under(3, 6.1, B, 4.4, 0.7)],
  ],
  [
    ...[note(clear, 0, 2 * E, 4.4), note(mellow, 4.6, B, 5.8, { sinks: 0.93 })],
    ...[under(0, 0.3, 2 * E, 3.8), under(3, 4.9, B, 4.6, 0.7), breath(9.4, 0.12)],
  ],
];
const sea = { seconds: 5.5, wet: 0.46, dull: 1700, wall: 0.1 };
const afar = { seconds: 7, wet: 0.72, dull: 900, wall: 0.22 };

export const elder: readonly Blend[] = [
  { name: 'elder-song', water: sea, takes: phrases },
  {
    name: 'elder-far',
    water: afar,
    takes: phrases.map((phrase) => phrase.map((layer) => ({ ...layer, below: 900 }))),
  },
  {
    // Higher than it ever went on any other night, then all the way down, each note longer in coming.
    name: 'elder-last',
    water: { ...sea, seconds: 7, wet: 0.5 },
    takes: [
      [
        note(thread, 0, 2 * B, 3.6, { level: 0.75, sway: 0.35 }),
        note(clear, 0.1, B, 3.4, { level: 0.8 }),
        note(longer, 3.4, 4 * E, 5.4, { level: 0.62, sway: 0.4, even: 0.3 }),
        note(clearer, 3.5, 2 * E, 5.2),
        under(0, 3.7, 2 * E, 4.6, 0.7),
        note(clear, 9.2, D, 3.8),
        under(2, 9.4, D, 3.2, 0.6),
        note(mellow, 13.2, B, 4.2),
        under(3, 13.4, B, 3.6, 0.7),
        note(mellower, 18.2, A, 5.2, { sinks: 0.97, sway: 0.75 }),
        under(1, 18.4, A, 4.6, 0.8),
        // Once more the first note of all, and there is no breath left for it.
        note(mellow, 24.6, D, 2.6, { sinks: 0.82, sway: 1, level: 0.6 }),
        breath(25.4, 0.32),
      ],
    ],
  },
  {
    // All of the air that it had.
    name: 'elder-falls',
    water: { seconds: 5, wet: 0.4, dull: 1500, wall: 0.1 },
    small: [150, 0.6, 1.4],
    takes: [
      [
        snort([12.64, 13.62], { speed: [0.2, 0.1], level: 0.9, fade: [0.9, 5] }),
        spouts([4.2, 7.2], {
          speed: [0.42, 0.26],
          after: 0.4,
          level: 0.35,
          below: 1600,
          fade: [1, 5],
        }),
        boiling([3, 9], { speed: [0.5, 0.3], after: 1, level: 0.4, below: 1500, fade: [1.4, 9] }),
        ship([5.2, 8.2], { speed: [0.3, 0.22], after: 4.5, level: 0.3, below: 700, fade: [2, 5] }),
      ],
    ],
  },
  {
    // So large that it comes down in several places, one after another.
    name: 'elder-lands',
    water: { seconds: 6, wet: 0.45, dull: 700, wall: 0.2 },
    small: [130, 0.7, 1.6],
    takes: [
      [
        dirt([4.62, 5.6], {
          speed: [0.3, 0.2],
          level: 0.85,
          above: 32,
          below: 900,
          fade: [0.05, 3],
        }),
        heartbeat([1.02, 1.45], {
          speed: 0.3,
          after: 0.05,
          level: 0.8,
          above: 28,
          fade: [0.02, 1],
        }),
        dirt([11.18, 12.06], {
          speed: [0.22, 0.14],
          after: 1.5,
          level: 1,
          above: 30,
          below: 700,
          fade: [0.08, 4.5],
        }),
        rubble([3, 7.5], {
          speed: [0.42, 0.3],
          after: 0.9,
          level: 0.34,
          below: 900,
          fade: [1.2, 8],
        }),
        ship([5.2, 8.2], {
          speed: [0.26, 0.18],
          after: 3,
          level: 0.35,
          below: 600,
          fade: [1.5, 6],
        }),
      ],
    ],
  },
  {
    // The weight of it finds a new place to rest on.
    name: 'elder-settles',
    water: { seconds: 4, wet: 0.35, dull: 900, wall: 0.15 },
    small: [140, 0.6, 1.4],
    takes: [
      [
        ship([5.2, 7.4], { speed: [0.36, 0.26], level: 0.9, below: 800, fade: [0.8, 3] }),
        rubble([3, 5], { speed: 0.5, after: 2.2, level: 0.2, below: 1200, fade: [0.5, 2.5] }),
      ],
      [
        ship([11.4, 13.8], { speed: [0.32, 0.25], level: 0.9, below: 800, fade: [0.8, 3] }),
        boiling([12, 13.4], { speed: 0.5, after: 2.4, level: 0.25, below: 1400, fade: [0.4, 2] }),
      ],
    ],
  },
  {
    // Somebody younger, a long way away. Its last note goes up, and then it listens.
    name: 'elder-calls',
    water: { ...afar, dull: 1200, wet: 0.66 },
    takes: [
      [
        note(clear, 0, B, 2.6, { sway: 0.3 }),
        note(thread, 2.4, 2 * E, 4.6, { sinks: 1.06, sway: 0.3, level: 0.9 }),
        upsweep([7.2, 9.2], { speed: 0.6, after: 3.2, level: 0.16, fade: [0.6, 2] }),
      ],
      [
        note(clearer, 0, B, 2.9, { sway: 0.3 }),
        note(longer, 2.7, 2 * E, 5, { sinks: 1.06, sway: 0.3, level: 0.9 }),
      ],
    ],
  },
  {
    name: 'clearer-tug',
    water: { seconds: 0.7, wet: 0.2, dull: 2400, wall: 0.02 },
    takes: [
      [trough([0.9, 1.55], { speed: 0.55, fade: [0.04, 0.5], below: 2600 })],
      [trough([5.3, 5.95], { speed: 0.5, fade: [0.04, 0.5], below: 2600 })],
      [trough([9.0, 9.6], { speed: 0.6, fade: [0.04, 0.5], below: 2600 })],
    ],
  },
];

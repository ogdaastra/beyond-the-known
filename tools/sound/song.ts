import { due, LEAD, phrases, type Singer } from '../../src/core/song-notes';
import type { Blend, Layer, Tune } from './source';
import { duet, humpback, singer, snort } from './zoo';

/** The song that the largest animals share. `src/core/song-notes.ts` has what each of them sings. */

/** One long call, out of which some of the notes of a phrase are sung. */
interface Breath {
  readonly from: Layer['from'];
  readonly at: Layer['at'];
  /** Hertz that it holds by itself. */
  readonly own: number;
  readonly above: number;
}
const held = (
  { from }: Layer,
  at: Layer['at'],
  own: number,
  above = Math.round(own * 0.6),
): Breath => ({ from, at, own, above });

// Clear and hollow, with every overtone, from a singer off Hawaii.
const high = held(singer([0, 1]), [35.85, 38.7], 567);
const higher = held(singer([0, 1]), [5.3, 8.3], 565);
const mellow = held(singer([0, 1]), [42.75, 45.3], 413);
const mellower = held(singer([0, 1]), [12.45, 14.7], 388);
// The same one from the chest.
const chest = [
  held(singer([0, 1]), [27.0, 29.3], 179, 70),
  held(singer([0, 1]), [51.9, 54.0], 137, 60),
  held(singer([0, 1]), [23.2, 24.7], 181, 70),
  held(singer([0, 1]), [47.6, 49.5], 168, 70),
] as const;
// Two that hold one note for longer than a person could.
const thread = held(humpback([0, 1]), [15.4, 19.2], 711);
const longer = held(duet([0, 1]), [18.7, 25.4], 765);

/** The notes of a phrase from one to another, in one breath. The last of them for `long` seconds. */
function sings(
  who: Singer,
  { from, at, own, above }: Breath,
  [first, last]: readonly [number, number],
  long: number,
  how: Partial<Layer> & Pick<Tune, 'even' | 'sway'> = {},
): Layer {
  const { notes } = phrases[who];
  const start = due(notes[0]?.[0] ?? 0);
  const some = notes.slice(first, last + 1).map(([n, hertz]) => [due(n) - start, hertz] as const);
  const [begins] = some[0] ?? [0];
  const { even = 0, sway = 0.18, ...rest } = how;
  return {
    ...{ from, at, above, after: LEAD + begins, fade: [0.12, 1.4], ...rest },
    sung: {
      ...{ own, even, sway },
      notes: some.map(([after, hertz]) => [after - begins, hertz]),
      long: (some.at(-1)?.[0] ?? 0) - begins + long,
    },
  };
}
const one = (n: number) => [n, n] as const;

const sigh = snort([12.64, 13.62], { speed: [0.3, 0.18], level: 0.1, fade: [1.2, 2.4] });

const sea = { seconds: 5, wet: 0.5, dull: 1500, wall: 0.1 };
export const song: readonly Blend[] = [
  {
    name: 'song-hill',
    water: { seconds: 6, wet: 0.5, dull: 1000, wall: 0.15 },
    takes: [
      [
        sings('hill', high, one(0), 4, { fade: [0.7, 1.8] }),
        sings('hill', higher, one(1), 6, { fade: [0.8, 3] }),
        sigh,
      ],
      [
        sings('hill', higher, one(0), 4, { fade: [0.7, 1.8] }),
        sings('hill', high, one(1), 6, { fade: [0.8, 3] }),
        sigh,
      ],
    ],
  },
  {
    name: 'song-bus',
    water: { ...sea, seconds: 5.5 },
    takes: [
      [
        sings('bus', chest[0], one(0), 3.6, { fade: [0.2, 1] }),
        sings('bus', chest[1], one(1), 2.8, { fade: [0.2, 0.9] }),
        sings('bus', chest[2], one(2), 2.4, { fade: [0.15, 0.8] }),
        sings('bus', high, one(3), 5.5, { fade: [0.4, 3] }),
        sings('bus', chest[3], one(3), 3, { level: 0.7, fade: [0.2, 1.4] }),
      ],
      [
        sings('bus', chest[2], one(0), 3.6, { fade: [0.2, 1] }),
        sings('bus', chest[3], one(1), 2.8, { fade: [0.2, 0.9] }),
        sings('bus', chest[0], one(2), 2.4, { fade: [0.15, 0.8] }),
        sings('bus', higher, one(3), 5.5, { fade: [0.4, 3] }),
        sings('bus', chest[1], one(3), 3, { level: 0.7, fade: [0.2, 1.4] }),
      ],
    ],
  },
  {
    name: 'song-hoop-1',
    water: sea,
    takes: [
      [sings('hoop_1', mellow, one(0), 3), sings('hoop_1', mellower, one(1), 4, { level: 0.95 })],
      [sings('hoop_1', high, one(0), 3), sings('hoop_1', mellow, one(1), 4, { level: 0.95 })],
    ],
  },
  {
    name: 'song-hoop-2',
    water: sea,
    takes: [
      [sings('hoop_2', mellower, one(0), 3), sings('hoop_2', mellow, one(1), 4, { level: 0.95 })],
      [sings('hoop_2', higher, one(0), 3), sings('hoop_2', mellower, one(1), 4, { level: 0.95 })],
    ],
  },
  {
    name: 'song-hoop-3',
    water: sea,
    takes: [
      [sings('hoop_3', mellow, one(0), 3), sings('hoop_3', mellower, one(1), 4.4, { level: 0.95 })],
      [sings('hoop_3', high, one(0), 3), sings('hoop_3', mellow, one(1), 4.4, { level: 0.95 })],
    ],
  },
  {
    name: 'song-over-1',
    water: { ...sea, wet: 0.45 },
    takes: [
      [
        sings('over_1', thread, [0, 2], 1.6, {
          below: 3200,
          even: 0.6,
          sway: 0.1,
          fade: [0.5, 1.2],
        }),
        sings('over_1', longer, one(2), 5, { below: 3200, even: 0.6, sway: 0.1, fade: [0.5, 3] }),
      ],
    ],
  },
  {
    name: 'song-over-2',
    water: { ...sea, wet: 0.45 },
    takes: [
      [
        sings('over_2', longer, [0, 2], 1.6, {
          below: 3200,
          even: 0.6,
          sway: 0.1,
          fade: [0.6, 1.2],
        }),
        sings('over_2', thread, one(2), 5, { below: 3200, even: 0.6, sway: 0.1, fade: [0.5, 2.6] }),
      ],
    ],
  },
];

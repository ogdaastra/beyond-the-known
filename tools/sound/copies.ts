import type { Blend, Layer } from './source';
import { usc } from './source';
import * as zoo from './zoo';

const reel = (folder: string, name: string): Layer['from'] =>
  usc(`${folder.split(' ')[0] ?? ''}.us.archive.org/${folder.split(' ')[1] ?? ''}`, name, []);

/** What it has listened to. Its own throat goes over all of these. */
const fans = reel(
  'ia601405 31/items/SSE_Library_BOATS',
  'SUBMARINE/BOATSub_Submarine propeller under water_CS_USC',
);
const motor = reel(
  'ia600408 12/items/GOLD_TAPE_45_Submarine_Effects',
  'G45-20-Submarine Motor Underwater',
);
const shutter = reel(
  'ia600103 21/items/SSE_Library_MECHANICAL',
  'CLICK/MECHClik_Metal clicks; several takes_CS_USC',
);
const lever = reel('ia601605 2/items/Red_Library_Tools', 'R18-01-Large Ratchet Turn and Spin');
const arc = reel(
  'ia601601 9/items/SSE_Library_ELECTRICITY',
  'ARC/ELECArc_Electrical arcing and sparking_CS_USC',
);

type Notes = readonly (readonly [after: number, hertz: number])[];
const near = { seconds: 0.9, wet: 0.1, dull: 3000, wall: 0.03 };

/**
 * One whale's note, held for five seconds, wound past the head so that it goes the way that the
 * explorer's whistle went. It keeps a little of its own voice, and all of it is a third lower.
 */
const whistled = (
  [from, to]: Layer['at'],
  notes: Notes,
  long: number,
  last = 0.16,
): readonly Layer[] => [
  zoo.steady([from, to], {
    // Whatever else was in the water that day is left out.
    above: 690,
    below: 900,
    fade: [0.05, last],
    sung: { own: 735, notes, sway: 0.35, even: 1, long },
  }),
];

/** Fish that hum with their swim bladders, all night long, on one note. */
const hum = (at: readonly [number, number], how: Parameters<typeof zoo.midshipman>[1]) =>
  zoo.midshipman(at, { above: 60, below: 1100, ...how });

/**
 * Somebody else's sounds, in an animal's own voice. It has heard each of them from the explorer, and
 * it is good at this: the tune is right, and only the throat is wrong.
 */
export const copies: readonly Blend[] = [
  {
    name: 'copy-rising',
    water: near,
    takes: [
      whistled(
        [2.3, 5.2],
        [
          [0, 850],
          [0.24, 1390],
          [0.62, 1600],
        ],
        1.05,
      ),
      whistled(
        [2.5, 5.4],
        [
          [0, 840],
          [0.26, 1440],
          [0.7, 1500],
        ],
        1.2,
      ),
      whistled(
        [2.4, 5.3],
        [
          [0, 900],
          [0.4, 1180],
          [0.9, 1350],
        ],
        1.3,
      ),
    ],
  },
  {
    name: 'copy-falling',
    water: near,
    takes: [
      whistled(
        [1.5, 5.6],
        [
          [0, 1160],
          [0.35, 1220],
          [1.1, 1060],
          [1.75, 880],
          [2.2, 740],
        ],
        2.6,
        0.4,
      ),
      whistled(
        [1.9, 5.9],
        [
          [0, 1240],
          [0.4, 1230],
          [1.2, 1070],
          [1.8, 900],
          [2.2, 780],
        ],
        2.6,
        0.4,
      ),
    ],
  },
  {
    // Up to speed, along, and off again. Nobody at the helm of the real one ever hears it go by.
    name: 'copy-manta',
    water: near,
    small: [150, 0.55, 1.5],
    takes: ([0, 1] as const).map((n) => [
      hum([0.05, 4.95], { speed: [0.62, 1.02 + 0.06 * n], fade: [1.1, 0.9] }),
      hum([0.05, 4.95], { after: 5.15, speed: [1.02 + 0.06 * n, 0.66], fade: [0.9, 2.6] }),
      {
        ...{ from: fans, at: [0.05, 4.95], above: 60, below: 1500 },
        ...{ speed: [0.55, 0.92], level: 0.75, fade: [1.4, 0.9] },
      },
      {
        ...{ from: fans, at: [0.05, 4.95], above: 60, below: 1500, after: 5.6 },
        ...{ speed: [0.92, 0.6], level: 0.7, fade: [0.9, 2.8] },
      },
    ]),
  },
  {
    // The small motor, further up in its throat.
    name: 'copy-skimmer',
    water: near,
    small: [170, 0.5, 1.5],
    takes: ([0, 1] as const).map((n) => [
      hum([0.05, 4.95], { speed: [1.25, 1.95 - 0.1 * n], below: 1800, fade: [0.5, 0.5] }),
      hum([0.3, 4.8], {
        ...{ after: 2.6, speed: [1.95 - 0.1 * n, 1.3], below: 1800, fade: [0.5, 1.3] },
      }),
      {
        ...{ from: motor, at: [6 + 4 * n, 11 + 4 * n], above: 90, below: 2600 },
        ...{ speed: [0.8, 1.05], level: 0.6, fade: [0.7, 1.8] },
      },
    ]),
  },
  {
    // A clap, a click, and then it even winds the film on.
    name: 'copy-shutter',
    water: near,
    takes: (
      [
        [13.39, 6.47, 0.12],
        [14.35, 10.47, 5.19],
        [5.31, 19.48, 5.98],
      ] as const
    ).map(([clap, snap, wind]) => [
      zoo.seal([clap, clap + 0.12], { speed: 1.7, above: 400, fade: [0.002, 0.05] }),
      zoo.clicks([1.18, 1.3], { after: 0.045, speed: 0.7, level: 0.5, fade: [0.002, 0.05] }),
      {
        ...{ from: shutter, at: [snap, snap + 0.2], above: 300, below: 5200 },
        ...{ speed: 0.9, level: 0.6, fade: [0.002, 0.06] },
      },
      // The lever is mostly rattlesnake.
      zoo.rattlesnake([20, 20.9], {
        ...{ after: 0.95, speed: [0.55, 0.75], above: 700, below: 5200 },
        ...{ level: 0.22, fade: [0.05, 0.08] },
      }),
      {
        ...{ from: lever, at: [wind, wind + 0.9], above: 400, below: 4200, after: 0.95 },
        ...{ speed: 1.45, level: 0.3, fade: [0.01, 0.06] },
      },
    ]),
  },
  {
    // The arc of the cutter: a rattle, and all the small claws of a reef.
    name: 'copy-cutter',
    water: near,
    takes: (
      [
        [24, 7.05],
        [31, 21.75],
      ] as const
    ).map(([rattle, spark]) => [
      zoo.rattlesnake([rattle, rattle + 3.6], {
        ...{ speed: [0.8, 0.95], above: 300, below: 5200, level: 0.7, fade: [0.12, 0.7] },
      }),
      hum([0.1, 4.6], { speed: [1.5, 1.3], above: 120, level: 0.5, fade: [0.15, 0.7] }),
      {
        ...{ from: arc, at: [spark, spark + 3.4], above: 120, below: 3600 },
        ...{ speed: 0.92, level: 0.7, fade: [0.03, 0.7] },
      },
    ]),
  },
  {
    // It swallows water before each of them. Only somebody right beside it would ever know.
    name: 'copy-gulp',
    water: near,
    takes: [
      [zoo.grouper([1.4, 1.74], { speed: 0.8, fade: [0.01, 0.1] })],
      [zoo.grouper([3.73, 4.02], { speed: 0.75, below: 1500, fade: [0.01, 0.1] })],
    ],
  },
];

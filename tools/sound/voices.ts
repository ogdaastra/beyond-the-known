import { CALL_NOTES } from '../../src/core/call-notes';
import type { Blend, Layer } from './source';
import {
  alligator,
  ape,
  bear,
  buzz,
  camel,
  camels,
  cattle,
  dirt,
  distant,
  duet,
  elephant,
  gate,
  grouper,
  heartbeat,
  horse,
  humpback,
  lion,
  lioness,
  rattlesnake,
  rockfish,
  rubble,
  seal,
  ship,
  shortRoar,
  singer,
  snarl,
  snort,
  splinters,
  spouts,
  steady,
  steam,
  stone,
  trumpet,
  upsweep,
} from './zoo';

/** Roars. Each is the whole animal with its mouth open, so all of them reach far above the chest. */
const roars: readonly Blend[] = [
  {
    // It draws breath, and then all of it comes at once and slides down.
    name: 'stoop-roar',
    water: { seconds: 4.2, wet: 0.24, dull: 1500, wall: 0.09 },
    small: [200, 0.4, 1.4],
    takes: [
      [
        snort([12.64, 13.0], { level: 0.35, speed: 1.05, fade: [0.2, 0.05] }),
        elephant([8.28, 10.34], { after: 0.34, speed: [0.66, 0.44], fade: [0.02, 1.4] }),
        lion([7.2, 9.4], { after: 0.42, speed: [0.62, 0.42], level: 0.9, fade: [0.05, 1] }),
        humpback([9.5, 13.16], { after: 0.6, speed: [0.85, 0.6], level: 0.75, fade: [0.1, 1.6] }),
        alligator([25.48, 28.3], { after: 0.34, speed: 0.6, level: 0.5, fade: [0.05, 1.5] }),
      ],
      [
        snort([18.76, 19.18], { level: 0.35, speed: 1.1, fade: [0.2, 0.05] }),
        elephant([6.64, 8.1], { after: 0.34, speed: [0.6, 0.36], fade: [0.02, 1.2] }),
        lion([10.7, 12.42], { after: 0.4, speed: [0.55, 0.36], level: 0.95, fade: [0.05, 1] }),
        humpback([4.52, 8.66], { after: 0.6, speed: [0.95, 0.66], level: 0.75, fade: [0.1, 1.6] }),
        alligator([32.44, 35.6], { after: 0.34, speed: 0.68, level: 0.5, fade: [0.05, 1.5] }),
      ],
    ],
  },
  {
    // A horn, straight overhead: one held note with a grunt under it.
    name: 'hoop-roar',
    water: { seconds: 5, wet: 0.32, dull: 1300, wall: 0.11 },
    small: [200, 0.4, 1.4],
    takes: [
      [
        singer([12.02, 14.26], { speed: [0.44, 0.36], fade: [0.35, 1.6] }),
        singer([42.96, 44.86], { after: 0.3, speed: [0.6, 0.5], level: 0.7, fade: [0.5, 1.4] }),
        trumpet([3.64, 6.1], { after: 0.15, speed: [0.44, 0.34], level: 0.5, fade: [0.3, 2] }),
        singer([17.64, 19.0], { speed: [0.62, 0.5], level: 0.5, fade: [0.15, 1] }),
        camel([2, 6.2], { after: 0.1, speed: [0.9, 0.7], level: 0.2, fade: [0.4, 2] }),
      ],
    ],
  },
  {
    // It opens slowly and goes on rising.
    name: 'over-roar',
    water: { seconds: 5.5, wet: 0.34, dull: 1500, wall: 0.13 },
    small: [200, 0.4, 1.4],
    takes: [
      [
        humpback([15.4, 19.05], { speed: [0.36, 0.78], fade: [0.9, 1.6] }),
        humpback([4.52, 8.66], { after: 0.2, speed: [0.5, 0.82], level: 0.9, fade: [0.7, 1.8] }),
        upsweep([15.62, 17.64], { after: 0.6, speed: [0.3, 0.5], level: 0.7, fade: [0.5, 1.4] }),
        lion([7.2, 9.4], { after: 1, speed: [0.36, 0.5], level: 0.6, fade: [0.6, 1.4] }),
      ],
    ],
  },
  {
    // Lower and longer than anything that small speakers can play, so there is a lot of throat in it.
    name: 'giant-roar',
    water: { seconds: 5, wet: 0.3, dull: 1200, wall: 0.1 },
    small: [200, 0.4, 1.6],
    takes: [
      [
        humpback([0.05, 3.86], { speed: [0.7, 0.5], fade: [0.25, 2] }),
        singer([57.58, 59.56], { after: 0.15, speed: [0.5, 0.36], level: 0.8, fade: [0.3, 1.6] }),
        cattle([8.36, 10.06], { after: 0.3, speed: [0.44, 0.3], level: 0.6, fade: [0.3, 1.6] }),
        bear([3.0, 5.0], { after: 0.5, speed: [0.5, 0.34], level: 0.45, fade: [0.4, 1.6] }),
      ],
    ],
  },
  {
    // Not awake. A groan with stones and old wood in it.
    name: 'under-groan',
    water: { seconds: 6, wet: 0.36, dull: 900, wall: 0.15 },
    small: [200, 0.4, 1.6],
    takes: [
      [
        camel([13.1, 18.6], { speed: [0.8, 0.62], fade: [0.8, 2.4] }),
        alligator([32.44, 35.6], { after: 0.3, speed: 0.46, level: 0.9, fade: [0.6, 2] }),
        singer([52.22, 53.88], { after: 0.6, speed: [0.36, 0.28], level: 0.6, fade: [0.5, 2] }),
        ship([2, 8], { after: 0.6, speed: 0.75, level: 0.4, fade: [1, 3] }),
      ],
    ],
  },
  {
    // One bark, out of a mouth as wide as a door.
    name: 'cleft-roar',
    water: { seconds: 1.4, wet: 0.18, dull: 1800, wall: 0.03 },
    small: [190, 0.45, 1.3],
    takes: [
      [
        bear([3.0, 5.0], { speed: [1.05, 0.8], fade: [0.01, 0.7] }),
        shortRoar([0.1, 1.5], { speed: 0.8, level: 0.9, fade: [0.01, 0.5] }),
        alligator([14.96, 17.0], { speed: 1.05, level: 0.6, fade: [0.02, 0.6] }),
        seal([1.68, 1.98], { speed: 0.5, level: 0.7 }),
      ],
      [
        bear([6.9, 8.9], { speed: [1, 0.78], fade: [0.01, 0.7] }),
        lioness([4.7, 6.2], { speed: 0.85, level: 0.9, fade: [0.01, 0.5] }),
        alligator([8.32, 10.5], { speed: 1.05, level: 0.6, fade: [0.02, 0.6] }),
        seal([0.84, 1.2], { speed: 0.5, level: 0.7 }),
      ],
    ],
  },
  {
    name: 'warden-roar',
    water: { seconds: 1.8, wet: 0.2, dull: 1500 },
    small: [190, 0.45, 1.3],
    takes: [
      [
        lion([10.7, 12.42], { speed: [0.75, 0.6], fade: [0.02, 0.9] }),
        humpback([39.26, 40.52], { after: 0.05, speed: [0.7, 0.5], level: 0.9, fade: [0.02, 0.8] }),
        snarl([11.2, 13.1], { speed: 0.8, level: 0.7, fade: [0.03, 0.8] }),
      ],
      [
        lion([7.4, 9.3], { speed: [0.82, 0.66], fade: [0.02, 0.9] }),
        humpback([42.8, 44.04], { after: 0.05, speed: [0.7, 0.5], level: 0.9, fade: [0.02, 0.8] }),
        snarl([13.84, 15.6], { speed: 0.75, level: 0.7, fade: [0.03, 0.8] }),
      ],
    ],
  },
  {
    name: 'latelight-scream',
    water: { seconds: 2.4, wet: 0.22, dull: 2400 },
    takes: [
      [
        horse([3.6, 5.25], { speed: [0.72, 0.58], fade: [0.01, 0.8] }),
        ape([0.75, 2.7], { speed: [0.8, 0.66], level: 0.7, fade: [0.02, 0.8] }),
        shortRoar([0.1, 1.9], { speed: 0.9, level: 0.6, fade: [0.02, 0.7] }),
      ],
      [
        horse([7.3, 8.75], { speed: [0.7, 0.54], fade: [0.01, 0.8] }),
        ape([0.75, 2.7], { speed: [0.7, 0.62], level: 0.7, fade: [0.02, 0.8] }),
        lioness([12.9, 15.0], { speed: 0.9, level: 0.6, fade: [0.02, 0.7] }),
      ],
    ],
  },
  {
    // Air through something hot and narrow, and a great cat behind it.
    name: 'cinder-roar',
    water: { seconds: 2, wet: 0.2, dull: 1500 },
    small: [190, 0.45, 1.4],
    takes: [
      [
        snarl([2.88, 5.6], { speed: [0.85, 0.65], fade: [0.03, 1] }),
        elephant([6.64, 8.1], { after: 0.1, speed: [0.5, 0.38], level: 0.8, fade: [0.05, 1.2] }),
        alligator([25.48, 28.1], { speed: 0.8, level: 0.6, fade: [0.05, 1] }),
        steam([10.1, 13.7], { speed: 0.9, level: 0.35, fade: [0.05, 1.8] }),
      ],
      [
        lioness([4.7, 7.6], { speed: [0.85, 0.7], fade: [0.03, 1] }),
        elephant([8.28, 10.3], { after: 0.1, speed: [0.62, 0.5], level: 0.8, fade: [0.05, 1.2] }),
        alligator([32.6, 35.4], { speed: 0.82, level: 0.6, fade: [0.05, 1] }),
        steam([12.1, 15.7], { speed: 0.9, level: 0.35, fade: [0.05, 1.8] }),
      ],
    ],
  },
  {
    // Ribs like the ribs of a ship, and a breath let go.
    name: 'great-sigh',
    water: { seconds: 6.5, wet: 0.38, dull: 1000, wall: 0.16 },
    small: [200, 0.4, 1.6],
    takes: [
      [
        ship([10, 14], { speed: 0.7, level: 0.55, fade: [0.8, 2] }),
        singer([27.48, 28.94], { after: 1.6, speed: [0.72, 0.38], fade: [0.6, 2.6] }),
        singer([42.96, 44.86], { after: 1.7, speed: [0.5, 0.3], level: 0.8, fade: [0.8, 2.4] }),
        snort([12.64, 13.62], { after: 1.8, speed: [0.3, 0.18], level: 0.45, fade: [1, 2.4] }),
      ],
    ],
  },
];

/** Heard on nights when nothing is near, and never twice alike. Far away is mostly water. */
const nothing = { seconds: 5.5, wet: 0.72, dull: 1100, wall: 0.16 };
const dark: readonly Blend[] = [
  {
    name: 'dark-moan',
    water: nothing,
    takes: [
      [singer([12.02, 14.26], { speed: [0.62, 0.46], fade: [0.6, 1.8] })],
      [singer([42.96, 44.86], { speed: [0.56, 0.42], fade: [0.5, 1.6] })],
      [singer([22, 23.14], { speed: [0.9, 0.62], fade: [0.4, 0.9] })],
    ],
  },
  {
    name: 'dark-warble',
    water: nothing,
    takes: [
      [singer([5.58, 7.9], { speed: [0.62, 0.4], fade: [0.5, 1.8] })],
      [singer([35.98, 38.34], { speed: [0.7, 0.44], fade: [0.5, 1.8] })],
      [horse([3.48, 5.42], { speed: [0.36, 0.26], above: 160, fade: [0.8, 2.4] })],
    ],
  },
  {
    name: 'dark-groan',
    water: nothing,
    takes: [
      [gate([2.4, 6.2], { speed: 0.8, above: 130, fade: [0.5, 2] })],
      [camels([5.82, 9.6], { speed: [0.92, 0.66], fade: [0.8, 2.6] })],
      [ship([12, 16.6], { speed: 0.85, above: 130, fade: [1, 2.5] })],
    ],
  },
  {
    name: 'dark-swell',
    water: { ...nothing, wet: 0.5 },
    takes: [
      [duet([12.3, 16.6], { speed: [0.5, 0.62], fade: [2.4, 0.35] })],
      [rockfish([8.4, 12.58], { speed: [0.8, 1.05], above: 130, fade: [2.6, 0.03] })],
      [humpback([32.66, 34.66], { speed: [0.44, 0.6], above: 130, fade: [2.2, 0.3] })],
    ],
  },
  {
    name: 'dark-knock',
    water: { ...nothing, wet: 0.6 },
    takes: [
      [seal([5.28, 6.44], { speed: 0.4, below: 1800 })],
      [
        ...stone(1, 0.7, { speed: 0.4, above: 110 }),
        ...stone(2, 0.7, { after: 1.3, speed: 0.4, above: 110, level: 0.8 }),
        ...stone(1, 0.7, { after: 2.1, speed: 0.4, above: 110, level: 0.9 }),
      ],
      [seal([17.02, 18.12], { speed: 0.36, below: 1800 })],
    ],
  },
];

const lake = { seconds: 4, wet: 0.45, dull: 1500, wall: 0.1 };
const near = { seconds: 1.4, wet: 0.16, dull: 2200, wall: 0.03 };
/** Not roars yet: what the large ones say to each other, and what they do before they strike. */
const large: readonly Blend[] = [
  {
    name: 'giant-far',
    water: { ...lake, wet: 0.62, seconds: 5.5 },
    takes: [
      [singer([12.02, 14.26], { speed: [0.56, 0.46], fade: [0.5, 1.6] })],
      [
        singer([22, 23.14], { speed: 0.8, fade: [0.4, 0.7] }),
        singer([30, 31.34], { after: 2.1, speed: [0.85, 0.7], level: 0.8, fade: [0.4, 1] }),
      ],
      [distant([173.3, 175.2], { speed: 0.4, fade: [0.5, 1.8] })],
    ],
  },
  {
    name: 'giant-near',
    water: lake,
    small: [190, 0.5, 1.3],
    takes: [
      [
        singer([57.58, 59.56], { speed: [0.8, 0.62], fade: [0.3, 1.2] }),
        singer([42.96, 44.86], { after: 0.2, speed: [0.52, 0.42], level: 0.6, fade: [0.5, 1.6] }),
        humpback([32.66, 34.6], { speed: [0.7, 0.55], level: 0.45, fade: [0.5, 1.4] }),
      ],
      [
        singer([22, 23.14], { speed: [0.7, 0.46], fade: [0.25, 0.9] }),
        singer([12.02, 14.0], { after: 0.3, speed: [0.5, 0.42], level: 0.6, fade: [0.5, 1.8] }),
        humpback([26.86, 29.6], { after: 0.2, speed: [0.8, 0.6], level: 0.4, fade: [0.5, 1.6] }),
      ],
    ],
  },
  {
    // A back as long as a street breaks the surface, and breathes.
    name: 'giant-blow',
    takes: [
      [
        spouts([4.76, 7.1], { speed: 0.75, fade: [0.15, 1.2] }),
        snort([12.64, 13.62], { after: 0.3, speed: [0.42, 0.3], level: 0.7, fade: [0.1, 1.4] }),
      ],
      [
        spouts([14.1, 15.95], { speed: 0.62, fade: [0.15, 1.2] }),
        snort([18.76, 19.7], { after: 0.3, speed: [0.45, 0.32], level: 0.7, fade: [0.1, 1.4] }),
      ],
    ],
  },
  {
    // A foot as wide as a boat comes down on the bed.
    name: 'hoop-step',
    // Over well before the next one. The quiet before a roar has to be heard between them.
    water: { seconds: 1.1, wet: 0.2, dull: 1100, wall: 0.08 },
    small: [170, 0.6, 1.6],
    takes: [
      [
        dirt([4.62, 5.08], { speed: 0.42, fade: [0.003, 0.8] }),
        ...stone(2, 0.32, { speed: 0.4, level: 0.55, fade: [0.003, 0.6] }),
        rubble([2.12, 2.7], { after: 0.2, speed: 0.8, level: 0.2, fade: [0.1, 0.5] }),
      ],
      [
        dirt([8.3, 8.76], { speed: 0.42, fade: [0.003, 0.8] }),
        ...stone(1, 0.32, { speed: 0.4, level: 0.55, fade: [0.003, 0.6] }),
        rubble([5.9, 6.4], { after: 0.2, speed: 0.7, level: 0.2, fade: [0.1, 0.5] }),
      ],
      [
        dirt([11.18, 11.66], { speed: 0.44, fade: [0.003, 0.8] }),
        ...stone(4, 0.34, { speed: 0.42, level: 0.55, fade: [0.003, 0.6] }),
        rubble([19.16, 19.74], { after: 0.2, speed: 0.8, level: 0.2, fade: [0.1, 0.5] }),
      ],
    ],
  },
  {
    // One hollow note, and then a lower one.
    name: 'hoop-call',
    water: { ...lake, wet: 0.55, seconds: 5 },
    takes: [
      [
        humpback([15.9, 17.6], { speed: 0.42, fade: [0.4, 1.3] }),
        humpback([16.4, 17.7], { after: 3.3, speed: [0.31, 0.28], level: 0.95, fade: [0.4, 1.8] }),
      ],
      [
        singer([42.96, 44.86], { speed: 0.66, fade: [0.4, 1.2] }),
        singer([12.6, 14.26], { after: 2.8, speed: [0.44, 0.4], level: 0.95, fade: [0.4, 1.6] }),
      ],
    ],
  },
  {
    // It rises, and stays there.
    name: 'over-call',
    water: { ...lake, wet: 0.5, seconds: 5 },
    takes: [
      [humpback([15.5, 19.05], { speed: [0.4, 0.6], fade: [0.8, 2.2] })],
      [steady([0.8, 4.6], { speed: [0.42, 0.62], fade: [0.8, 2.4] })],
    ],
  },
  {
    name: 'over-shade',
    water: { ...lake, wet: 0.35 },
    small: [150, 0.5],
    takes: [[spouts([8.8, 11.7], { speed: 0.55, below: 900, fade: [1.4, 2.2] })]],
  },
  {
    // One heart, so slow that there is a wait between its two halves, and the thud of all that blood
    // against a chest as wide as a house. The low half of it alone would have no direction.
    name: 'giant-heart',
    water: { seconds: 0.9, wet: 0.12, dull: 900, wall: 0.1 },
    small: [110, 0.55, 1.5],
    takes: (
      [
        [0.8, 1.38, 4.62],
        [2.11, 2.72, 8.3],
        [3.48, 4.1, 11.18],
      ] as const
    ).map(([from, to, thud]) => [
      heartbeat([from, to], { speed: 0.42, fade: [0.03, 0.3] }),
      dirt([thud, thud + 0.2], {
        speed: 0.4,
        above: 150,
        below: 1200,
        level: 0.42,
        fade: [0.02, 0.4],
      }),
      dirt([thud, thud + 0.12], {
        ...{ after: 0.66, speed: 0.44, above: 150, below: 1200, level: 0.24 },
        fade: [0.02, 0.22],
      }),
    ]),
  },
  {
    // The far end of a whinny, so slow that it is a trill.
    name: 'stoop-far',
    water: { ...lake, wet: 0.6, seconds: 5.5 },
    takes: [
      [horse([3.48, 5.42], { speed: [0.44, 0.27], above: 130, fade: [0.5, 1.6] })],
      [horse([7.3, 8.76], { speed: [0.36, 0.22], above: 130, fade: [0.5, 1.6] })],
    ],
  },
  {
    // The clicks of a dolphin that has found something, slow at first and then not.
    name: 'stoop-warn',
    water: { seconds: 2.2, wet: 0.3, dull: 2600, wall: 0.06 },
    takes: [
      [
        buzz([2.24, 2.86], { speed: [0.16, 0.44], above: 500, fade: [0.01, 0.05] }),
        seal([6.18, 6.42], { after: 2.1, speed: 0.5, level: 0.25 }),
      ],
      [
        buzz([2.24, 2.86], { speed: [0.14, 0.4], above: 500, fade: [0.01, 0.05] }),
        seal([5.3, 5.58], { after: 2.3, speed: 0.5, level: 0.25 }),
      ],
      [
        buzz([4.42, 4.76], { speed: [0.09, 0.24], above: 400, fade: [0.01, 0.05] }),
        seal([5.74, 5.98], { after: 2.1, speed: 0.5, level: 0.25 }),
      ],
    ],
  },
  {
    name: 'stoop-rush',
    water: near,
    takes: [
      [
        spouts([9.32, 11.4], { speed: [1.1, 1.5], fade: [0.5, 0.3] }),
        lion([7.2, 8.8], { speed: [0.9, 1.1], level: 0.5, fade: [0.6, 0.2] }),
      ],
      [
        spouts([18.46, 19.72], { speed: [1, 1.4], fade: [0.5, 0.3] }),
        elephant([8.28, 10.2], { speed: [0.9, 1.2], level: 0.45, fade: [0.6, 0.2] }),
      ],
    ],
  },
  {
    name: 'stoop-strike',
    water: near,
    small: [170, 0.6, 1.5],
    takes: [
      [
        dirt([4.62, 5.6], { speed: 0.72 }),
        ...stone(1, 0.46, { speed: 0.45, level: 0.6, below: 1500 }),
        seal([13.38, 13.62], { speed: 0.42, level: 0.7 }),
        spouts([4.8, 6.2], { after: 0.1, speed: 1.1, level: 0.6, fade: [0.02, 0.8] }),
      ],
      [
        dirt([11.18, 12.06], { speed: 0.76 }),
        ...stone(1, 0.46, { speed: 0.45, level: 0.6, below: 1500 }),
        seal([17.04, 17.28], { speed: 0.42, level: 0.7 }),
        spouts([14.2, 15.8], { after: 0.1, speed: 1.1, level: 0.6, fade: [0.02, 0.9] }),
      ],
    ],
  },
  {
    // A throat with stones in it.
    name: 'cleft-warn',
    water: near,
    small: [170, 0.5],
    takes: [
      [
        grouper([2.78, 4.0], { speed: 1.1, above: 130, level: 0.8 }),
        alligator([14.96, 16.3], { speed: 0.95, level: 0.8, fade: [0.05, 0.4] }),
        rattlesnake([12, 13.2], { level: 0.22, speed: 0.6, fade: [0.2, 0.5] }),
      ],
      [
        rockfish([4.62, 6.82], { speed: 1.4 }),
        alligator([23.24, 24.8], { speed: 1, level: 0.8, fade: [0.05, 0.4] }),
        rattlesnake([14, 15.2], { level: 0.22, speed: 0.6, fade: [0.2, 0.5] }),
      ],
    ],
  },
  {
    name: 'cleft-rush',
    water: near,
    takes: [
      [
        rubble([0.76, 1.7], { speed: 0.95 }),
        spouts([9.32, 10.8], { speed: 1.4, level: 0.7, fade: [0.2, 0.4] }),
      ],
      [
        rubble([5.9, 6.9], { speed: 0.95 }),
        spouts([18.46, 19.72], { speed: 1.4, level: 0.7, fade: [0.2, 0.4] }),
      ],
    ],
  },
  {
    name: 'cleft-strike',
    water: near,
    small: [170, 0.6, 1.4],
    takes: [
      [
        seal([0.84, 1.2], { speed: 0.42 }),
        dirt([8.3, 9.0], { speed: 0.85, level: 0.8 }),
        splinters([2.75, 3.6], { after: 0.06, speed: 0.6, level: 0.4 }),
        bear([3.0, 4.2], { after: 0.1, speed: 1, level: 0.4, fade: [0.05, 0.6] }),
      ],
      [
        seal([14.34, 14.52], { speed: 0.36 }),
        dirt([11.18, 11.9], { speed: 0.85, level: 0.8 }),
        splinters([28.05, 28.9], { after: 0.06, speed: 0.6, level: 0.4 }),
        bear([6.9, 8.1], { after: 0.1, speed: 1, level: 0.4, fade: [0.05, 0.6] }),
      ],
    ],
  },
  {
    name: 'cleft-snap',
    takes: [
      [seal([13.86, 14.04], { speed: 0.62 }), splinters([2.8, 3.04], { level: 0.35 })],
      [seal([17.92, 18.1], { speed: 0.62 }), splinters([28.1, 28.36], { level: 0.35 })],
      [seal([18.4, 18.64], { speed: 0.62 }), splinters([30.36, 30.6], { level: 0.35 })],
    ],
  },
  {
    name: 'under-breath',
    water: { ...lake, wet: 0.35, dull: 900 },
    small: [170, 0.5],
    takes: [
      [
        snort([11.08, 11.94], { speed: [0.24, 0.14], above: 400, fade: [1.4, 3] }),
        spouts([4.8, 7.0], { speed: 0.42, level: 0.6, below: 1200, fade: [1.4, 3] }),
        camel([13.2, 16.6], { after: 0.4, speed: 0.7, level: 0.25, fade: [1.4, 2.6] }),
      ],
    ],
  },
  {
    name: 'under-rise',
    water: { ...lake, wet: 0.34, dull: 1000 },
    small: [160, 0.5, 1.4],
    takes: [
      [
        rubble([18.4, 22.2], { speed: 0.6, fade: [1.6, 2] }),
        ship([14, 18], { speed: 0.6, level: 0.8, fade: [1.4, 3] }),
        ...stone(4, 0.92, { after: 1.2, speed: 0.25, level: 0.7 }),
        ...stone(2, 0.66, { after: 3.6, speed: 0.22, level: 0.6 }),
      ],
    ],
  },
  {
    // Dragged past by something the size of a hill.
    name: 'great-passes',
    water: { ...lake, wet: 0.3 },
    small: [160, 0.5],
    takes: [
      [
        spouts([4.4, 7.2], { speed: [0.46, 0.4], fade: [2, 2.8] }),
        singer([57.58, 59.5], { after: 1, speed: 0.36, level: 0.3, fade: [1.5, 2] }),
      ],
      [
        spouts([17.2, 19.7], { speed: [0.44, 0.38], fade: [2, 2.8] }),
        singer([52.22, 53.88], { after: 1, speed: 0.34, level: 0.3, fade: [1.5, 2] }),
      ],
    ],
  },
];

/** Hertz of the cry that all four notes are made of. It holds that for as long as they need. */
const CRY = 711;
/** The lowest of the four notes, and the seconds at which each of them begins. */
const ROOT = 82.41;
const note = (n: number, after: number, long: number, level = 1 - 0.07 * n): Layer => {
  const speed = (ROOT * (n + 1)) / CRY;
  return humpback([16.4, 16.4 + Math.min(1.6, long * speed)], {
    ...{ after, speed, level, above: 300, fade: [0.17, long * 0.7] },
  });
};
const hall = { seconds: 4.6, wet: 0.42, dull: 1500, wall: 0.11 };
const four = CALL_NOTES.map((at, n) => note(n, at, 2.6));

/** The beat of the deep. One cry of one whale, at four heights, and nothing else. */
const sounding: readonly Blend[] = [
  { name: 'sounding-call', water: hall, takes: [four] },
  {
    name: 'sounding-answer',
    water: hall,
    takes: [[...four, ...CALL_NOTES.map((_, n) => note(n, CALL_NOTES[3] + 1.5, 4.6))]],
  },
  {
    name: 'sounding-echo',
    water: { seconds: 6, wet: 0.85, dull: 700, wall: 0.2 },
    takes: [[note(0, 0, 3.4), note(1, 0.1, 3.2, 0.6)]],
  },
  {
    // Come up a long way through the rock, and into a horn of metal.
    name: 'sounding-horn',
    water: { seconds: 1.3, wet: 0.5, dull: 2600, wall: 0.018 },
    small: [260, 0.3],
    takes: [four],
  },
  {
    // The first note of the call, by itself and far down.
    name: 'sounding-below',
    water: { seconds: 5, wet: 0.7, dull: 800, wall: 0.2 },
    takes: [[note(0, 0, 4.6)]],
  },
];

export const voices: readonly Blend[] = [...roars, ...dark, ...large, ...sounding];

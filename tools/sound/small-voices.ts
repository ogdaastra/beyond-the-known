import type { Blend, Layer } from './source';
import * as zoo from './zoo';

type Take = readonly Layer[];
const close = { seconds: 1.1, wet: 0.14, dull: 2600, wall: 0.03 };
const open = { seconds: 2.4, wet: 0.26, dull: 2000, wall: 0.06 };

/** The herds, the hunters and the small ones of the sea. */
const swimmers: readonly Blend[] = [
  {
    // Wings, but so many and so quick that they are fins.
    name: 'shoal-rush',
    takes: [
      [zoo.goose([0.3, 1.5], { speed: 1.5, above: 300, fade: [0.12, 0.5] })],
      [zoo.goose([1.6, 2.8], { speed: 1.5, above: 300, fade: [0.12, 0.5] })],
      [zoo.goose([3.0, 4.2], { speed: 1.5, above: 300, fade: [0.12, 0.5] })],
    ],
  },
  {
    name: 'hunter-rush',
    water: close,
    takes: [
      [
        zoo.spouts([4.9, 6.9], { speed: [1.2, 1.7], fade: [0.5, 0.5] }),
        zoo.alligator([15.4, 17.0], { speed: 1.2, level: 0.4, fade: [0.4, 0.4] }),
      ],
      [
        zoo.spouts([9.4, 11.4], { speed: [1.2, 1.7], fade: [0.5, 0.5] }),
        zoo.alligator([8.6, 10.4], { speed: 1.2, level: 0.4, fade: [0.4, 0.4] }),
      ],
    ],
  },
  {
    name: 'wick-trill',
    water: close,
    takes: [
      [zoo.bats([3.36, 4.24], { speed: [0.5, 0.56], above: 900, fade: [0.15, 0.5] })],
      [zoo.bats([8.3, 9.2], { speed: [0.56, 0.5], above: 900, fade: [0.15, 0.5] })],
      [zoo.bats([9.9, 10.8], { speed: [0.5, 0.6], above: 900, fade: [0.15, 0.5] })],
    ],
  },
  {
    name: 'wick-flash',
    water: close,
    takes: [
      [zoo.bats([6.06, 6.4], { speed: [0.62, 0.9], above: 900, fade: [0.01, 0.12] })],
      [zoo.bats([11.4, 11.75], { speed: [0.62, 0.9], above: 900, fade: [0.01, 0.12] })],
    ],
  },
  {
    // A bird that thumps its own chest, at the size of a boat.
    name: 'warden-knock',
    water: close,
    small: [170, 0.6, 1.8],
    takes: [
      [
        zoo.throatBird([2.4, 3.12], { speed: 0.95 }),
        ...zoo.stone(1, 0.18, { after: 0.03, speed: 0.8, level: 0.6, fade: [0.002, 0.1] }),
        ...zoo.stone(1, 0.18, { after: 0.34, speed: 0.8, level: 0.7, fade: [0.002, 0.1] }),
        ...zoo.stone(1, 0.18, { after: 0.64, speed: 0.8, level: 0.6, fade: [0.002, 0.1] }),
      ],
      [
        zoo.throatBird([7.98, 8.66], { speed: 0.95 }),
        ...zoo.stone(2, 0.18, { after: 0.03, speed: 0.8, level: 0.6, fade: [0.002, 0.1] }),
        ...zoo.stone(2, 0.18, { after: 0.34, speed: 0.8, level: 0.7, fade: [0.002, 0.1] }),
        ...zoo.stone(2, 0.18, { after: 0.64, speed: 0.8, level: 0.6, fade: [0.002, 0.1] }),
      ],
      [
        zoo.throatBird([9.42, 10.14], { speed: 0.95 }),
        ...zoo.stone(3, 0.18, { after: 0.03, speed: 0.8, level: 0.6, fade: [0.002, 0.1] }),
        ...zoo.stone(3, 0.18, { after: 0.34, speed: 0.8, level: 0.7, fade: [0.002, 0.1] }),
        ...zoo.stone(3, 0.18, { after: 0.64, speed: 0.8, level: 0.6, fade: [0.002, 0.1] }),
      ],
    ],
  },
  {
    name: 'warden-rush',
    water: close,
    takes: [
      [
        zoo.rubble([0.76, 1.7], { speed: 0.8, fade: [0.02, 0.5] }),
        zoo.spouts([4.9, 6.6], { speed: 1.1, level: 0.8, fade: [0.2, 0.6] }),
        zoo.snarl([15, 15.7], { after: 0.1, speed: 0.7, level: 0.6, fade: [0.1, 0.4] }),
      ],
      [
        zoo.rubble([5.9, 6.9], { speed: 0.8, fade: [0.02, 0.5] }),
        zoo.spouts([14.2, 15.9], { speed: 1.1, level: 0.8, fade: [0.2, 0.6] }),
        zoo.snarl([21.92, 23.3], { after: 0.1, speed: 1, level: 0.6, fade: [0.1, 0.4] }),
      ],
    ],
  },
  {
    name: 'warden-strike',
    water: close,
    small: [170, 0.6, 1.5],
    takes: [
      [
        zoo.dirt([4.62, 5.6], { speed: 0.8 }),
        ...zoo.stone(1, 0.46, { speed: 0.5, level: 0.55, below: 1200 }),
        zoo.seal([17.04, 17.28], { speed: 0.4, level: 0.7 }),
      ],
      [
        zoo.dirt([8.3, 9.1], { speed: 0.85 }),
        ...zoo.stone(1, 0.46, { speed: 0.5, level: 0.55, below: 1200 }),
        zoo.seal([13.38, 13.62], { speed: 0.4, level: 0.7 }),
      ],
    ],
  },
  {
    name: 'fans-close',
    takes: [
      [zoo.batWings([13.42, 14.24], { speed: 0.72, below: 1800, fade: [0.25, 0.5] })],
      [zoo.batWings([16.2, 17.0], { speed: 0.7, below: 1800, fade: [0.25, 0.5] })],
    ],
  },
  {
    name: 'thatch-crop',
    water: close,
    takes: (
      [
        [3.7, 5.1],
        [5.3, 6.7],
        [7.0, 8.4],
        [8.6, 10.0],
      ] as const
    ).map((at): Take => [zoo.trough(at, { speed: 0.85, below: 4500, fade: [0.05, 0.4] })]),
  },
  {
    // A herd of camels, and all of them have something to say.
    name: 'thatch-close',
    water: open,
    takes: [
      [
        zoo.camels([19.4, 20.9], { speed: 0.8, fade: [0.15, 0.6] }),
        zoo.camel([14, 15.6], { after: 0.25, speed: 0.7, level: 0.7, fade: [0.2, 0.7] }),
        zoo.singer([23.66, 24.46], { after: 0.5, speed: 0.7, level: 0.7, fade: [0.15, 0.5] }),
      ],
      [
        zoo.camels([8.2, 9.8], { speed: 0.72, fade: [0.15, 0.6] }),
        zoo.camel([17, 18.6], { after: 0.25, speed: 0.8, level: 0.7, fade: [0.2, 0.7] }),
        zoo.singer([30, 31.2], { after: 0.4, speed: 0.75, level: 0.7, fade: [0.15, 0.5] }),
      ],
    ],
  },
  {
    // The same dolphin at two sizes, one after the other.
    name: 'drover-call',
    water: close,
    takes: [
      [
        zoo.buzz([2.24, 2.86], { speed: 0.42, below: 6000, fade: [0.01, 0.1] }),
        zoo.buzz([4.42, 4.76], {
          after: 1.3,
          speed: 0.34,
          level: 0.7,
          below: 6000,
          fade: [0.01, 0.1],
        }),
      ],
      [
        zoo.buzz([4.42, 4.76], { speed: 0.4, level: 0.8, below: 6000, fade: [0.01, 0.1] }),
        zoo.buzz([2.24, 2.86], { after: 0.85, speed: 0.5, below: 6000, fade: [0.01, 0.1] }),
        zoo.buzz([4.42, 4.76], {
          after: 1.9,
          speed: 0.44,
          level: 0.6,
          below: 6000,
          fade: [0.01, 0.1],
        }),
      ],
      [
        zoo.buzz([2.24, 2.86], { speed: 0.36, below: 6000, fade: [0.01, 0.1] }),
        zoo.buzz([2.3, 2.86], {
          after: 1.5,
          speed: 0.56,
          level: 0.6,
          below: 6000,
          fade: [0.01, 0.1],
        }),
      ],
    ],
  },
  {
    name: 'drover-take',
    takes: [
      [zoo.spouts([5, 6.9], { speed: [1.5, 2.2], above: 200, fade: [0.25, 0.35] })],
      [zoo.spouts([18.6, 19.7], { speed: [1.5, 2.2], above: 200, fade: [0.25, 0.35] })],
    ],
  },
  {
    // Claws on a hard floor: beaks, quicker than any bird.
    name: 'picker-patter',
    water: close,
    takes: [
      [zoo.drinking([3, 5.2], { speed: 1.7, above: 700, fade: [0.1, 0.4] })],
      [zoo.drinking([6, 8.2], { speed: 1.7, above: 700, fade: [0.1, 0.4] })],
      [zoo.drinking([9, 11.2], { speed: 1.7, above: 700, fade: [0.1, 0.4] })],
    ],
  },
  {
    // A whale that asks something, as small as a cat.
    name: 'tagalong-hello',
    water: close,
    takes: [
      [zoo.upsweep([4.1, 5.0], { speed: [1.5, 1.8], above: 250, fade: [0.03, 0.12] })],
      [zoo.upsweep([1.54, 2.12], { speed: [1.1, 1.4], above: 250, fade: [0.03, 0.12] })],
      [zoo.upsweep([13.24, 14.1], { speed: [1.4, 1.7], above: 250, fade: [0.03, 0.12] })],
    ],
  },
  {
    name: 'tagalong-ink',
    takes: [
      [
        zoo.boiling([12.1, 13.0], { speed: 0.9, fade: [0.02, 0.5] }),
        zoo.snort([1.76, 2.14], { speed: 0.9, level: 0.5, fade: [0.02, 0.25] }),
      ],
      [
        zoo.boiling([14.6, 15.6], { speed: 0.9, fade: [0.02, 0.5] }),
        zoo.snort([7.08, 7.48], { speed: 0.9, level: 0.5, fade: [0.02, 0.25] }),
      ],
    ],
  },
  {
    // A monkey the size of a thumb, three times too slow. It goes up and down like a song.
    name: 'burble-warble',
    water: close,
    takes: [
      [
        zoo.tinyMonkey([2.31, 2.59], { speed: 0.36, below: 6000, fade: [0.04, 0.1] }),
        zoo.tinyMonkey([12.0, 12.37], {
          after: 0.66,
          speed: 0.32,
          below: 6000,
          level: 0.8,
          fade: [0.04, 0.3],
        }),
      ],
      [
        zoo.tinyMonkey([3.2, 3.54], { speed: 0.34, below: 6000, level: 0.8, fade: [0.04, 0.12] }),
        zoo.tinyMonkey([2.31, 2.59], {
          after: 0.86,
          speed: [0.34, 0.42],
          below: 6000,
          fade: [0.04, 0.16],
        }),
      ],
      [
        zoo.tinyMonkey([13.52, 13.81], { speed: 0.38, below: 6000, fade: [0.04, 0.12] }),
        zoo.tinyMonkey([2.31, 2.59], { after: 0.62, speed: 0.4, below: 6000, fade: [0.04, 0.1] }),
        zoo.tinyMonkey([12.0, 12.37], {
          after: 1.22,
          speed: 0.36,
          below: 6000,
          level: 0.7,
          fade: [0.04, 0.3],
        }),
      ],
    ],
  },
  {
    // It goes up at the end, as anybody does who wants something.
    name: 'burble-ask',
    water: close,
    takes: [
      [
        zoo.meow([10.72, 11.39], { speed: [1, 1.5], below: 4200, fade: [0.12, 0.08] }),
        zoo.tinyMonkey([13.52, 13.68], {
          after: 0.08,
          speed: [0.3, 0.42],
          below: 6000,
          level: 0.6,
          fade: [0.08, 0.1],
        }),
      ],
      [
        zoo.meow([13.3, 14.08], { speed: [1.05, 1.55], below: 4200, fade: [0.1, 0.1] }),
        zoo.tinyMonkey([3.2, 3.42], {
          after: 0.06,
          speed: [0.36, 0.44],
          below: 6000,
          level: 0.5,
          fade: [0.1, 0.1],
        }),
      ],
      [
        zoo.whimper([6.92, 7.22], { speed: [0.62, 1.15], below: 4000, fade: [0.08, 0.08] }),
        zoo.meow([3.64, 4.21], { after: 0.3, speed: [1, 1.5], below: 4200, fade: [0.08, 0.08] }),
      ],
    ],
  },
  {
    // The only part of it that is just as it was recorded: a cat, asleep on somebody.
    name: 'burble-purr',
    takes: [
      [zoo.purr([1.9, 5.7], { below: 2400, fade: [0.35, 0.9] })],
      [zoo.purr([4.0, 7.8], { below: 2400, fade: [0.35, 0.9] })],
    ],
  },
  {
    name: 'burble-glad',
    water: close,
    takes: [
      [
        zoo.tinyMonkey([13.0, 13.36], { speed: 0.5, below: 6000, fade: [0.02, 0.1] }),
        zoo.tinyMonkey([2.31, 2.59], {
          after: 0.64,
          speed: [0.44, 0.52],
          below: 6000,
          fade: [0.03, 0.14],
        }),
      ],
      [
        zoo.tinyMonkey([2.31, 2.59], { speed: 0.5, below: 6000, fade: [0.02, 0.1] }),
        zoo.tinyMonkey([4.1, 4.5], { after: 0.5, speed: 0.44, below: 6000, fade: [0.03, 0.16] }),
      ],
    ],
  },
  {
    name: 'burble-start',
    water: close,
    takes: [
      [zoo.tinyMonkey([3.2, 3.36], { speed: [0.5, 0.62], below: 6000, fade: [0.005, 0.08] })],
      [zoo.tinyMonkey([13.0, 13.16], { speed: [0.46, 0.6], below: 6000, fade: [0.005, 0.08] })],
    ],
  },
  {
    // From somebody who is not there at all.
    name: 'burble-peep',
    water: close,
    takes: [
      [zoo.tinyMonkey([14.02, 14.24], { speed: 0.42, below: 6000, fade: [0.02, 0.1] })],
      [zoo.whimper([8.12, 8.38], { speed: [1.1, 1.3], below: 4000, fade: [0.03, 0.08] })],
    ],
  },
  {
    name: 'fold-stop',
    takes: [
      [zoo.batWings([12.82, 13.18], { speed: 0.72, fade: [0.12, 0.08] })],
      [zoo.batWings([15.58, 15.94], { speed: 0.72, fade: [0.12, 0.08] })],
    ],
  },
  {
    name: 'rise-murmur',
    takes: [
      [zoo.boiling([4.4, 8.6], { above: 500, speed: 0.95, fade: [2.6, 1] })],
      [zoo.boiling([16, 20], { above: 500, speed: 0.95, fade: [2.6, 1] })],
    ],
  },
  {
    // This one hums by nature, and stops as if a door had shut.
    name: 'hush-dark',
    takes: [
      [zoo.rockfish([10.8, 12.6], { speed: 1.2, fade: [0.5, 0.01] })],
      [zoo.rockfish([5.0, 6.82], { speed: 1.2, fade: [0.5, 0.01] })],
    ],
  },
  {
    name: 'skein-tie',
    water: close,
    takes: [
      [zoo.drinking([3.2, 4.4], { speed: 0.7, below: 2600, fade: [0.3, 0.6] })],
      [zoo.drinking([7.2, 8.4], { speed: 0.7, below: 2600, fade: [0.3, 0.6] })],
    ],
  },
  {
    name: 'comber-dig',
    takes: [
      [zoo.digging([2.86, 3.52], { speed: 0.9, fade: [0.01, 0.2] })],
      [zoo.digging([4.4, 5.1], { speed: 0.9, fade: [0.01, 0.2] })],
      [zoo.digging([1.0, 1.5], { speed: 0.8, fade: [0.01, 0.2] })],
    ],
  },
  {
    name: 'hangback-low',
    water: open,
    takes: [
      [zoo.singer([22, 23.14], { speed: [0.95, 0.8], fade: [0.2, 0.7] })],
      [zoo.singer([30.0, 31.34], { speed: [1.02, 0.86], fade: [0.2, 0.8] })],
      [zoo.singer([42.96, 44.6], { speed: [0.62, 0.52], fade: [0.3, 1.2] })],
    ],
  },
  {
    name: 'hangback-huff',
    water: close,
    takes: [
      [zoo.snort([0.94, 1.4], { speed: 0.6, fade: [0.02, 0.35] })],
      [zoo.snort([7.06, 7.5], { speed: 0.55, fade: [0.02, 0.35] })],
      [zoo.snort([1.74, 2.16], { speed: 0.55, fade: [0.02, 0.35] })],
    ],
  },
  {
    name: 'latelight-warn',
    water: close,
    takes: (
      [
        [9.2, 9.95],
        [11.4, 12.2],
        [14.1, 14.9],
      ] as const
    ).map((at): Take => [
      zoo.rattlesnake(at, { speed: [0.5, 0.7], above: 500, fade: [0.08, 0.3] }),
    ]),
  },
  {
    name: 'latelight-rush',
    water: close,
    takes: [
      [
        zoo.rubble([0.76, 1.6], { speed: 0.85, fade: [0.01, 0.5] }),
        zoo.dirt([4.62, 5.4], { speed: 0.8, level: 0.6 }),
        zoo.rattlesnake([10, 11], { speed: 0.9, above: 500, level: 0.35, fade: [0.02, 0.6] }),
      ],
      [
        zoo.rubble([5.9, 6.8], { speed: 0.85, fade: [0.01, 0.5] }),
        zoo.dirt([8.3, 8.9], { speed: 0.8, level: 0.6 }),
        zoo.rattlesnake([12, 13], { speed: 0.9, above: 500, level: 0.35, fade: [0.02, 0.6] }),
      ],
    ],
  },
  {
    // Fingers that shut one after another.
    name: 'latelight-strike',
    water: close,
    takes: [
      [
        zoo.splinters([28.05, 29.25], { speed: 0.85 }),
        zoo.seal([5.3, 5.5], { after: 0.05, speed: 0.6, level: 0.9 }),
        zoo.seal([5.74, 5.95], { after: 0.18, speed: 0.7, level: 0.8 }),
        zoo.dirt([11.18, 11.8], { after: 0.02, speed: 0.9, level: 0.6 }),
      ],
      [
        zoo.splinters([49.02, 50], { speed: 0.85 }),
        zoo.seal([13.86, 14.02], { after: 0.04, speed: 0.6, level: 0.9 }),
        zoo.seal([14.34, 14.5], { after: 0.16, speed: 0.7, level: 0.8 }),
        zoo.dirt([4.62, 5.5], { after: 0.02, speed: 0.9, level: 0.6 }),
      ],
    ],
  },
  {
    // Two stamps. The plates on its back ring like flagstones.
    name: 'cinder-warn',
    small: [170, 0.6, 1.5],
    water: close,
    takes: [
      [
        zoo.dirt([4.62, 5.5], { speed: 0.72 }),
        ...zoo.stone(1, 0.64, { speed: 0.9, level: 0.5 }),
        zoo.dirt([11.18, 11.9], { after: 0.72, speed: 0.72, level: 0.9 }),
        ...zoo.stone(3, 0.74, { after: 0.72, speed: 0.85, level: 0.5 }),
      ],
      [
        zoo.dirt([8.3, 9.0], { speed: 0.72 }),
        ...zoo.stone(2, 0.64, { speed: 0.9, level: 0.5 }),
        zoo.dirt([4.62, 5.6], { after: 0.66, speed: 0.75, level: 0.9 }),
        ...zoo.stone(1, 0.64, { after: 0.66, speed: 0.8, level: 0.5 }),
      ],
    ],
  },
  {
    name: 'cinder-rush',
    small: [150, 0.6, 1.4],
    water: close,
    takes: [
      [
        zoo.elephants([1.82, 3.3], { speed: 0.9, fade: [0.15, 0.4] }),
        zoo.rubble([5.9, 6.8], { after: 0.2, speed: 0.6, level: 0.4, fade: [0.2, 0.5] }),
      ],
      [
        zoo.elephants([10.26, 11.7], { speed: 0.9, fade: [0.15, 0.4] }),
        zoo.rubble([0.76, 1.6], { after: 0.2, speed: 0.6, level: 0.4, fade: [0.2, 0.5] }),
      ],
    ],
  },
  {
    name: 'cinder-strike',
    small: [170, 0.6, 1.5],
    water: close,
    takes: [
      [
        zoo.bigDoor([56.24, 57.3], { speed: 0.85 }),
        zoo.dirt([11.18, 12.0], { speed: 0.7, level: 0.9 }),
        ...zoo.stone(2, 0.64, { speed: 0.7, level: 0.6 }),
      ],
      [
        zoo.bigDoor([48.02, 49.2], { speed: 0.85 }),
        zoo.dirt([4.62, 5.6], { speed: 0.7, level: 0.9 }),
        ...zoo.stone(3, 0.74, { speed: 0.7, level: 0.6 }),
      ],
    ],
  },
  {
    // The flippers of a seal, slowed until they are plates.
    name: 'cinder-shut',
    small: [170, 0.6],
    water: close,
    takes: [
      [
        zoo.seal([5.28, 6.44], { speed: 0.72 }),
        ...zoo.stone(1, 0.56, { after: 1.24, speed: 0.6, level: 0.5 }),
      ],
      [
        zoo.seal([17.02, 18.12], { speed: 0.7 }),
        ...zoo.stone(2, 0.56, { after: 1.28, speed: 0.6, level: 0.5 }),
      ],
    ],
  },
  {
    name: 'skate-push',
    takes: [
      [zoo.batWings([18.94, 19.7], { speed: 1.25, above: 500, fade: [0.04, 0.4] })],
      [zoo.batWings([24.46, 25.2], { speed: 1.25, above: 500, fade: [0.04, 0.4] })],
    ],
  },
  {
    name: 'listener-fold',
    takes: [
      [zoo.songbird([28.88, 29.6], { speed: 0.8, below: 4000, fade: [0.2, 0.4] })],
      [zoo.songbird([32.6, 33.4], { speed: 0.85, below: 4000, fade: [0.2, 0.4] })],
    ],
  },
  {
    name: 'sidler-ask',
    water: close,
    takes: [
      [zoo.orca([0.55, 1.35], { speed: 0.9, fade: [0.04, 0.3] })],
      [zoo.orca([2.4, 3.1], { speed: 0.85, fade: [0.04, 0.3] })],
    ],
  },
  {
    name: 'sidler-bolt',
    takes: [
      [zoo.batWings([10.06, 10.42], { speed: 0.95, fade: [0.01, 0.2] })],
      [zoo.batWings([21.1, 21.46], { speed: 0.95, fade: [0.01, 0.2] })],
    ],
  },
  {
    // The clicks of a dolphin again, but one at a time and dry.
    name: 'rasp-tick',
    takes: ([0.2, 1.14, 2.12, 3.14, 4.16] as const).map((at): Take => [
      zoo.clicks([at, at + 0.14], { speed: 0.8, above: 700, fade: [0.002, 0.08] }),
    ]),
  },
  {
    name: 'rasp-grate',
    takes: [
      [zoo.oldDoor([5.9, 6.68], { speed: 0.7, above: 300, fade: [0.05, 0.3] })],
      [zoo.bigDoor([13.48, 14.6], { speed: 1.1, above: 300, fade: [0.05, 0.3] })],
      [zoo.bigDoor([37.26, 38.5], { speed: 1.05, above: 300, fade: [0.05, 0.3] })],
    ],
  },
  {
    name: 'rasp-off',
    takes: [
      [zoo.oldDoor([2.24, 2.66], { above: 250, fade: [0.02, 0.1] })],
      [zoo.oldDoor([4.82, 5.2], { above: 250, fade: [0.02, 0.1] })],
    ],
  },
  {
    name: 'bulwark-snort',
    water: close,
    takes: [
      [
        zoo.snort([4.96, 5.82], { speed: 0.62, fade: [0.02, 0.5] }),
        zoo.pigs([0.6, 1.6], { speed: 0.6, level: 0.5, fade: [0.05, 0.5] }),
      ],
      [
        zoo.snort([17.18, 18.06], { speed: 0.58, fade: [0.02, 0.5] }),
        zoo.pigs([2.7, 3.7], { speed: 0.6, level: 0.5, fade: [0.05, 0.5] }),
      ],
    ],
  },
  {
    name: 'bulwark-stamp',
    small: [170, 0.6, 1.5],
    takes: [
      [
        zoo.dirt([4.62, 5.6], { speed: 0.62 }),
        ...zoo.stone(1, 0.46, { speed: 0.5, level: 0.55, below: 1200 }),
        zoo.rubble([2.2, 2.9], { after: 0.1, speed: 0.9, level: 0.3, fade: [0.05, 0.4] }),
      ],
      [
        zoo.dirt([11.18, 12.0], { speed: 0.64 }),
        ...zoo.stone(1, 0.46, { speed: 0.5, level: 0.55, below: 1200 }),
        zoo.rubble([10.76, 11.2], { after: 0.1, speed: 0.9, level: 0.3, fade: [0.05, 0.2] }),
      ],
      [
        zoo.dirt([8.3, 9.1], { speed: 0.62 }),
        ...zoo.stone(1, 0.46, { speed: 0.5, level: 0.55, below: 1200 }),
        zoo.rubble([6.1, 6.8], { after: 0.1, speed: 0.9, level: 0.3, fade: [0.05, 0.4] }),
      ],
    ],
  },
  {
    name: 'bulwark-rush',
    small: [160, 0.6, 1.3],
    water: close,
    takes: [
      [
        zoo.cattle([10.8, 12.0], { speed: [0.72, 0.56], fade: [0.06, 0.6] }),
        zoo.elephants([4.42, 5.5], { after: 0.6, speed: 0.75, level: 0.9, fade: [0.15, 0.4] }),
      ],
      [
        zoo.cattle([15.9, 17.2], { speed: [0.72, 0.58], fade: [0.06, 0.6] }),
        zoo.elephants([12.86, 13.9], { after: 0.6, speed: 0.75, level: 0.9, fade: [0.15, 0.4] }),
      ],
    ],
  },
  {
    name: 'bulwark-halt',
    small: [170, 0.6],
    takes: [
      [
        zoo.dirt([4.62, 5.5], { speed: 0.8 }),
        zoo.dirt([8.3, 8.9], { after: 0.3, speed: 0.8, level: 0.7 }),
        zoo.rubble([19.2, 20.2], { after: 0.2, speed: 0.95, level: 0.4, fade: [0.1, 0.5] }),
      ],
    ],
  },
  {
    name: 'bulwark-shove',
    small: [170, 0.6, 1.4],
    takes: [
      [
        zoo.dirt([11.18, 11.8], { speed: 0.9 }),
        ...zoo.stone(1, 0.46, { speed: 0.5, level: 0.55, below: 1200 }),
        zoo.snort([1.76, 2.14], { speed: 0.5, level: 0.5, fade: [0.02, 0.3] }),
      ],
      [
        zoo.dirt([8.3, 8.9], { speed: 0.9 }),
        ...zoo.stone(1, 0.46, { speed: 0.5, level: 0.55, below: 1200 }),
        zoo.snort([0.96, 1.38], { speed: 0.5, level: 0.5, fade: [0.02, 0.3] }),
      ],
    ],
  },
  {
    name: 'loom-fold',
    takes: [
      [
        zoo.boiling([8.2, 13], { speed: 0.85, above: 250, fade: [1.4, 2] }),
        zoo.goose([2, 5.4], { speed: 0.62, below: 1200, level: 0.5, fade: [1.4, 2.4] }),
      ],
    ],
  },
];

/** The shore, the air and the streets, where no water carries a voice. */
const walkers: readonly Blend[] = [
  {
    name: 'small-patter',
    takes: [
      [zoo.hooves([5.5, 7.1], { speed: 2.4, above: 700, fade: [0.02, 0.1] })],
      [zoo.hooves([2.56, 4.56], { speed: 2.6, above: 700, fade: [0.02, 0.1] })],
      [zoo.hooves([34.1, 35.9], { speed: 2.4, above: 700, fade: [0.02, 0.1] })],
    ],
  },
  {
    // Something with wings, a long way off, and a great many of it.
    name: 'flock-far',
    water: { seconds: 3, wet: 0.5, dull: 2600, wall: 0.09 },
    takes: [
      [zoo.tropics([1.6, 4.4], { speed: 0.72, below: 3800, fade: [0.8, 1.6] })],
      [zoo.tropics([7.3, 10], { speed: 0.72, below: 3800, fade: [0.8, 1.6] })],
      [zoo.tropics([51.7, 54], { speed: 0.7, below: 3800, fade: [0.8, 1.6] })],
    ],
  },
  {
    // Every one of a flock at once. One raven after another, each at a size of its own.
    name: 'flock-panic',
    water: { seconds: 1.6, wet: 0.22, dull: 4200, wall: 0.08 },
    takes: [
      [
        zoo.raven([3.8, 8.07], { speed: 0.96, fade: [0.3, 0.8] }),
        zoo.raven([10.62, 15.33], { speed: 1.14, level: 0.8, fade: [0.5, 0.9] }),
        zoo.raven([37.31, 41.88], { after: 0.2, speed: 1.05, level: 0.7, fade: [0.2, 0.8] }),
        zoo.raven([16.05, 20.6], { after: 0.1, speed: 0.84, level: 0.6, fade: [0.3, 1.2] }),
        zoo.raven([25.05, 30.14], { speed: 1.24, level: 0.5, fade: [0.2, 0.9] }),
        zoo.tropics([1.6, 5], { after: 0.3, speed: 0.86, level: 0.35, fade: [0.6, 1.2] }),
      ],
      [
        zoo.raven([8.08, 12.2], { speed: 0.94, fade: [0.3, 0.8] }),
        zoo.raven([4.12, 9.16], { speed: 1.17, level: 0.8, fade: [0.5, 0.9] }),
        zoo.raven([28.52, 33.8], { after: 0.1, speed: 1.08, level: 0.7, fade: [0.2, 0.8] }),
        zoo.raven([39.31, 43.1], { after: 0.2, speed: 0.86, level: 0.7, fade: [0.3, 1.2] }),
        zoo.raven([17.06, 22.4], { speed: 1.22, level: 0.5, fade: [0.2, 0.9] }),
        zoo.tropics([7.3, 10.7], { after: 0.3, speed: 0.84, level: 0.35, fade: [0.6, 1.2] }),
      ],
      [
        zoo.raven([11.98, 15.61], { speed: 0.9, fade: [0.3, 0.8] }),
        zoo.raven([5.41, 10.17], { speed: 1.12, level: 0.8, fade: [0.5, 0.9] }),
        zoo.raven([37.67, 42.4], { speed: 1.2, level: 0.7, fade: [0.2, 0.8] }),
        zoo.raven([25.46, 29.58], { after: 0.2, speed: 0.95, level: 0.6, fade: [0.3, 1.2] }),
        zoo.raven([2.26, 7.14], { after: 0.1, speed: 1.03, level: 0.5, fade: [0.2, 0.9] }),
        zoo.tropics([51.7, 54.8], { after: 0.3, speed: 0.8, level: 0.35, fade: [0.6, 1.2] }),
      ],
    ],
  },
  {
    // A wide-winged one at the top of its voice: a raven at twice its size, torn by a cockatoo.
    name: 'kite-panic',
    water: { seconds: 1.8, wet: 0.2, dull: 3400, wall: 0.1 },
    takes: [
      [
        zoo.raven([7.5, 8.46], { speed: 0.66, fade: [0.02, 0.3] }),
        zoo.cockatoo([0.44, 1.05], { speed: 0.8, level: 0.4, fade: [0.03, 0.3] }),
      ],
      [
        zoo.raven([14.22, 14.97], { speed: 0.6, fade: [0.02, 0.3] }),
        zoo.cockatoo([1.61, 2.5], { after: 0.1, speed: 0.92, level: 0.35, fade: [0.05, 0.4] }),
      ],
      [zoo.raven([39.31, 40.43], { speed: 0.7, fade: [0.02, 0.3] })],
      [
        zoo.raven([41.1, 41.88], { speed: 0.63, fade: [0.02, 0.3] }),
        zoo.cockatoo([4.91, 5.5], { after: 0.35, speed: 0.78, level: 0.45, fade: [0.04, 0.3] }),
      ],
      [zoo.raven([37.67, 38.37], { speed: [0.7, 0.58], fade: [0.02, 0.3] })],
      [
        zoo.raven([10.61, 11.51], { speed: 0.68, fade: [0.02, 0.3] }),
        zoo.cockatoo([3.06, 3.67], { after: 0.2, speed: 0.85, level: 0.4, fade: [0.04, 0.3] }),
      ],
    ],
  },
  {
    name: 'skirl-alarm',
    takes: [
      [zoo.monkey([11.15, 12.35], { speed: 1.7, above: 600, fade: [0.01, 0.15] })],
      [zoo.monkey([16.3, 17.44], { speed: 1.7, above: 600, fade: [0.01, 0.15] })],
      [zoo.monkey([24.46, 25.64], { speed: 1.7, above: 600, fade: [0.01, 0.15] })],
    ],
  },
  {
    name: 'skirl-ask',
    takes: [
      [
        zoo.gibbon([4.08, 4.3], { speed: 1.15 }),
        zoo.gibbon([4.62, 4.84], { after: 0.42, speed: 1.35, level: 0.8 }),
      ],
      [
        zoo.gibbon([7.62, 7.84], { speed: 1.25 }),
        zoo.gibbon([14.14, 14.36], { after: 0.38, speed: 1.45, level: 0.8 }),
      ],
    ],
  },
  {
    name: 'kite-call',
    water: { seconds: 2.4, wet: 0.24, dull: 3000, wall: 0.12 },
    takes: [
      [zoo.eagle([13.88, 15.02], { speed: [0.62, 0.42], fade: [0.08, 1] })],
      [zoo.eagle([25.64, 26.6], { speed: [0.56, 0.38], fade: [0.08, 1] })],
    ],
  },
  {
    // The hoot of a gibbon, slowed until it is breath across the neck of something large.
    name: 'stilt-call',
    water: { seconds: 2.6, wet: 0.24, dull: 1800, wall: 0.1 },
    takes: [
      [
        zoo.gibbon([4.08, 4.3], { speed: 0.36, fade: [0.08, 0.4] }),
        zoo.gibbon([4.62, 4.84], { after: 1.1, speed: 0.33, fade: [0.08, 0.4] }),
        zoo.gibbon([7.62, 7.84], { after: 2.3, speed: [0.3, 0.26], fade: [0.08, 0.5] }),
      ],
    ],
  },
  {
    name: 'stilt-step',
    takes: [
      [
        zoo.drinking([3.4, 4.0], { speed: 0.8, below: 3000, fade: [0.05, 0.3] }),
        zoo.dirt([4.62, 5.3], { speed: 1.05, level: 0.8 }),
      ],
      [
        zoo.drinking([6.4, 7.0], { speed: 0.8, below: 3000, fade: [0.05, 0.3] }),
        zoo.dirt([11.18, 11.6], { speed: 1.05, level: 0.8 }),
      ],
      [
        zoo.drinking([9.2, 9.8], { speed: 0.8, below: 3000, fade: [0.05, 0.3] }),
        zoo.dirt([8.3, 8.7], { speed: 1.05, level: 0.8 }),
      ],
    ],
  },
  {
    name: 'rainback-open',
    takes: [
      [
        zoo.seal([14.34, 14.5], { speed: 1.2 }),
        zoo.drinking([5.2, 5.6], { after: 0.05, speed: 0.9, level: 0.6 }),
      ],
      [
        zoo.seal([17.92, 18.08], { speed: 1.25 }),
        zoo.drinking([8.2, 8.6], { after: 0.05, speed: 0.9, level: 0.6 }),
      ],
    ],
  },
  {
    name: 'rainback-shut',
    takes: [
      [...zoo.stone(1, 0.46, { speed: 1.7, above: 200, fade: [0.002, 0.15] })],
      [...zoo.stone(2, 0.46, { speed: 1.7, above: 200, fade: [0.002, 0.15] })],
    ],
  },
  {
    // The cry that a whale held for six seconds, a little of it, and as light as glass.
    name: 'bell-touch',
    water: { seconds: 3, wet: 0.35, dull: 3500, wall: 0.05 },
    takes: [
      [zoo.steady([2.2, 3.7], { speed: 1.24, above: 500, fade: [0.03, 1] })],
      [zoo.steady([2.6, 4.1], { speed: 1.39, above: 500, fade: [0.03, 0.9] })],
      [zoo.steady([3.0, 4.6], { speed: 1.11, above: 500, fade: [0.03, 1.1] })],
    ],
  },
  {
    name: 'lofter-puff',
    takes: [
      [zoo.steam([10.1, 11.3], { above: 200, below: 3200, fade: [0.35, 0.7] })],
      [zoo.steam([12.1, 13.3], { above: 200, below: 3200, fade: [0.35, 0.7] })],
    ],
  },
  {
    name: 'vesper-visit',
    takes: [
      [zoo.batWings([15.58, 18.3], { speed: 1.2, fade: [0.2, 0.7] })],
      [zoo.batWings([26.62, 29.3], { speed: 1.2, fade: [0.2, 0.7] })],
    ],
  },
  {
    name: 'strider-start',
    takes: [
      [
        zoo.monkey([19.95, 20.55], { speed: 1.3, above: 600, level: 0.6, fade: [0.01, 0.15] }),
        zoo.gibbon([14.7, 14.9], { after: 0.18, speed: [0.9, 1.5], fade: [0.02, 0.06] }),
        zoo.hooves([5.5, 6.7], { after: 0.2, speed: 2, level: 0.35, fade: [0.02, 0.1] }),
      ],
      [
        zoo.monkey([29.92, 30.45], { speed: 1.3, above: 600, level: 0.6, fade: [0.01, 0.15] }),
        zoo.gibbon([10.62, 10.84], { after: 0.18, speed: [0.9, 1.6], fade: [0.02, 0.06] }),
        zoo.hooves([2.56, 3.7], { after: 0.2, speed: 2, level: 0.35, fade: [0.02, 0.1] }),
      ],
    ],
  },
  {
    name: 'climber-step',
    takes: [
      [
        ...zoo.stone(1, 0.26, { speed: 1.9, above: 400 }),
        zoo.splinters([49.02, 50.1], { speed: 1.2, above: 500, level: 0.7 }),
        ...zoo.stone(2, 0.26, { after: 0.34, speed: 2.1, above: 400, level: 0.7 }),
        ...zoo.stone(3, 0.24, { after: 0.6, speed: 2, above: 400, level: 0.6 }),
      ],
      [
        ...zoo.stone(2, 0.26, { speed: 1.9, above: 400 }),
        zoo.splinters([28.05, 29.25], { speed: 1.2, above: 500, level: 0.7 }),
        ...zoo.stone(1, 0.26, { after: 0.3, speed: 2.1, above: 400, level: 0.7 }),
        ...zoo.stone(4, 0.22, { after: 0.62, speed: 2, above: 400, level: 0.6 }),
      ],
    ],
  },
  {
    name: 'grazer-crop',
    takes: [
      [
        zoo.trough([5.3, 7.2], { speed: 0.95, fade: [0.05, 0.5] }),
        zoo.splinters([57.68, 58.75], { speed: 1.1, level: 0.35, fade: [0.05, 0.3] }),
      ],
      [
        zoo.trough([8.0, 9.9], { speed: 0.95, fade: [0.05, 0.5] }),
        zoo.splinters([28.1, 29.3], { speed: 1.1, level: 0.35, fade: [0.05, 0.3] }),
      ],
      [zoo.trough([10.5, 12.5], { speed: 0.95, fade: [0.05, 0.5] })],
    ],
  },
  {
    name: 'lamp-ring',
    water: { seconds: 3.4, wet: 0.34, dull: 2400, wall: 0.07 },
    takes: [
      [zoo.humpback([16.4, 18.0], { speed: 0.62, above: 250, fade: [0.05, 1.9] })],
      [zoo.steady([2.0, 3.6], { speed: 0.55, above: 250, fade: [0.05, 2] })],
    ],
  },
];

/** Whoever lives along the way down. */
const slopes: readonly Blend[] = [
  {
    // A bird that thumps its chest, three times over: one shell after another.
    name: 'trudge-halt',
    water: close,
    small: [170, 0.6, 1.6],
    takes: [
      [
        zoo.throatBird([2.4, 3.12], { speed: 0.72, fade: [0.01, 0.2] }),
        zoo.throatBird([7.98, 8.66], { after: 0.62, speed: 0.66, level: 0.7, fade: [0.01, 0.2] }),
        zoo.throatBird([9.42, 10.14], { after: 1.3, speed: 0.62, level: 0.45, fade: [0.01, 0.4] }),
      ],
      [
        zoo.throatBird([9.42, 10.14], { speed: 0.74, fade: [0.01, 0.2] }),
        zoo.throatBird([2.4, 3.12], { after: 0.58, speed: 0.66, level: 0.7, fade: [0.01, 0.2] }),
        zoo.throatBird([7.98, 8.66], { after: 1.2, speed: 0.6, level: 0.45, fade: [0.01, 0.4] }),
      ],
    ],
  },
  {
    name: 'trudge-go',
    water: close,
    takes: [
      [
        zoo.rockfish([5.0, 6.82], { speed: 1.1, fade: [0.2, 0.6] }),
        zoo.splinters([2.75, 3.6], { after: 0.5, speed: 0.6, level: 0.4, fade: [0.1, 0.5] }),
      ],
      [
        zoo.rockfish([10.8, 12.6], { speed: 1.05, fade: [0.2, 0.6] }),
        zoo.splinters([28.1, 29.3], { after: 0.4, speed: 0.65, level: 0.4, fade: [0.1, 0.5] }),
      ],
    ],
  },
  {
    // A spade in soft ground. Slower, it is a foot.
    name: 'trudge-steps',
    water: close,
    takes: [
      [
        zoo.digging([1.0, 1.5], { speed: 0.6, below: 1800, fade: [0.05, 0.3] }),
        zoo.digging([2.86, 3.52], { after: 0.7, speed: 0.62, below: 1800, fade: [0.05, 0.4] }),
        zoo.digging([4.4, 5.1], { after: 1.5, speed: 0.6, below: 1800, fade: [0.05, 0.5] }),
      ],
      [
        zoo.digging([4.4, 5.1], { speed: 0.58, below: 1800, fade: [0.05, 0.3] }),
        zoo.digging([1.0, 1.5], { after: 0.8, speed: 0.62, below: 1800, fade: [0.05, 0.3] }),
        zoo.digging([2.86, 3.52], { after: 1.5, speed: 0.6, below: 1800, fade: [0.05, 0.5] }),
      ],
    ],
  },
  {
    // One whale's rising note, handed along: each time shorter, higher and nearer.
    name: 'lampline-warn',
    water: open,
    takes: [
      [
        zoo.upsweep([4.1, 5.0], { speed: [1.3, 1.5], level: 0.4, fade: [0.06, 0.4] }),
        zoo.upsweep([4.1, 5.0], { after: 0.45, speed: [1.6, 1.8], level: 0.6, fade: [0.05, 0.3] }),
        zoo.upsweep([1.54, 2.12], {
          after: 0.82,
          speed: [1.7, 2.1],
          level: 0.8,
          fade: [0.04, 0.2],
        }),
        zoo.upsweep([4.1, 5.0], { after: 1.08, speed: [2, 2.5], fade: [0.03, 0.25] }),
      ],
      [
        zoo.upsweep([13.24, 14.1], { speed: [1.3, 1.5], level: 0.4, fade: [0.06, 0.4] }),
        zoo.upsweep([13.24, 14.1], {
          after: 0.45,
          speed: [1.6, 1.9],
          level: 0.6,
          fade: [0.05, 0.3],
        }),
        zoo.upsweep([1.54, 2.12], {
          after: 0.84,
          speed: [1.8, 2.2],
          level: 0.8,
          fade: [0.04, 0.2],
        }),
        zoo.upsweep([13.24, 14.1], { after: 1.1, speed: [2, 2.5], fade: [0.03, 0.25] }),
      ],
    ],
  },
  {
    name: 'lampline-sting',
    water: close,
    takes: [
      [
        zoo.rattlesnake([10, 11], { speed: [1.9, 1.3], fade: [0.003, 0.5] }),
        zoo.steam([10.1, 11.3], { speed: 1.8, above: 700, level: 0.7, fade: [0.003, 0.5] }),
      ],
      [
        zoo.rattlesnake([12, 13], { speed: [1.9, 1.3], fade: [0.003, 0.5] }),
        zoo.steam([12.1, 13.3], { speed: 1.8, above: 700, level: 0.7, fade: [0.003, 0.5] }),
      ],
    ],
  },
  {
    // A bat's wing, at the size of a sail.
    name: 'turncoat-turn',
    water: open,
    takes: [
      [
        zoo.batWings([13.42, 14.24], { speed: [0.4, 0.55], below: 3000, fade: [0.2, 0.5] }),
        zoo.singer([42.96, 44.6], { speed: [0.8, 1.05], level: 0.5, fade: [0.3, 0.8] }),
      ],
      [
        zoo.batWings([18.94, 19.7], { speed: [0.4, 0.55], below: 3000, fade: [0.2, 0.5] }),
        zoo.singer([30.0, 31.34], { speed: [0.7, 0.9], level: 0.5, fade: [0.3, 0.8] }),
      ],
    ],
  },
  {
    name: 'turncoat-gone',
    water: open,
    takes: [
      [
        zoo.spouts([5, 6.9], { speed: [2, 1.2], fade: [0.02, 0.8] }),
        zoo.goose([1.6, 2.8], {
          speed: 0.8,
          above: 200,
          below: 3500,
          level: 0.5,
          fade: [0.01, 0.8],
        }),
      ],
      [
        zoo.spouts([9.4, 11.4], { speed: [2, 1.2], fade: [0.02, 0.8] }),
        zoo.goose([3.0, 4.2], {
          speed: 0.8,
          above: 200,
          below: 3500,
          level: 0.5,
          fade: [0.01, 0.8],
        }),
      ],
    ],
  },
  {
    // Water off an animal's chin, one drop after another, and lower every time.
    name: 'hangfire-out',
    water: open,
    takes: [
      [
        zoo.drinking([3.4, 4.0], { speed: [1.5, 0.8], above: 400, fade: [0.01, 0.2] }),
        zoo.drinking([5.2, 5.6], { after: 0.3, speed: [1.1, 0.7], above: 400, level: 0.6 }),
      ],
      [
        zoo.drinking([6.4, 7.0], { speed: [1.5, 0.8], above: 400, fade: [0.01, 0.2] }),
        zoo.drinking([8.2, 8.6], { after: 0.3, speed: [1.1, 0.7], above: 400, level: 0.6 }),
      ],
    ],
  },
  {
    name: 'hangfire-back',
    water: open,
    takes: [
      [
        zoo.drinking([3.2, 4.4], { speed: [0.7, 1.3], above: 400, level: 0.7, fade: [0.2, 0.5] }),
        zoo.steady([2.2, 3.7], {
          after: 0.3,
          speed: 1.6,
          above: 600,
          level: 0.5,
          fade: [0.3, 0.6],
        }),
      ],
      [
        zoo.drinking([7.2, 8.4], { speed: [0.7, 1.3], above: 400, level: 0.7, fade: [0.2, 0.5] }),
        zoo.steady([2.6, 4.1], {
          after: 0.3,
          speed: 1.75,
          above: 600,
          level: 0.5,
          fade: [0.3, 0.6],
        }),
      ],
    ],
  },
];

/** Something that has come to live in a machine, and has learned to use what it is made of. */
const settled: readonly Blend[] = [
  {
    name: 'manta-low',
    water: open,
    small: [140, 0.7, 1.4],
    takes: [
      [zoo.singer([17.64, 19.0], { speed: [0.5, 0.42], fade: [0.6, 1.4] })],
      [zoo.singer([52.22, 53.88], { speed: [0.46, 0.52], fade: [0.6, 1.5] })],
      [zoo.singer([5.58, 7.9], { speed: [0.58, 0.5], fade: [0.8, 1.8] })],
    ],
  },
  {
    name: 'manta-start',
    water: close,
    takes: [
      [
        zoo.rockfish([10.8, 12.6], { speed: [1.3, 0.8], fade: [0.02, 0.7] }),
        zoo.singer([22, 23.14], { after: 0.02, speed: [0.95, 0.6], level: 0.6, fade: [0.03, 0.7] }),
      ],
      [
        zoo.rockfish([5.0, 6.82], { speed: [1.3, 0.8], fade: [0.02, 0.7] }),
        zoo.singer([30, 31.34], { after: 0.02, speed: [0.9, 0.58], level: 0.6, fade: [0.03, 0.8] }),
      ],
    ],
  },
  {
    name: 'manta-breath',
    water: close,
    takes: [
      [zoo.spouts([4.76, 7.1], { speed: [0.8, 0.6], below: 1100, fade: [0.9, 1.8] })],
      [zoo.spouts([14.1, 15.95], { speed: [0.7, 0.5], below: 1100, fade: [0.9, 1.8] })],
    ],
  },
];

/**
 * One that hatches from an egg and grows up. A small elephant's trumpet, hurried, and a young dog that
 * wants something, so that it is a voice nobody has heard, and yet knows what is meant.
 */
const raised: readonly Blend[] = [
  {
    name: 'piggy-chirp',
    water: close,
    takes: [
      [
        zoo.trumpet([0.48, 0.74], { speed: [1.5, 1.9], below: 5200, fade: [0.02, 0.1] }),
        zoo.whimper([2.11, 2.29], { after: 0.02, speed: 1.2, below: 4000, level: 0.4 }),
      ],
      [
        zoo.trumpet([9.7, 9.98], { speed: [1.35, 1.7], below: 5200, fade: [0.03, 0.12] }),
        zoo.whimper([1.27, 1.39], { after: 0.03, speed: 1.1, below: 4000, level: 0.4 }),
      ],
      [zoo.whimper([7.85, 8.03], { speed: [1.2, 1.7], below: 4200, fade: [0.02, 0.08] })],
    ],
  },
  {
    name: 'piggy-ask',
    water: close,
    takes: [
      [
        zoo.whimper([6.92, 7.31], { speed: [0.9, 1.6], below: 4200, fade: [0.05, 0.08] }),
        zoo.trumpet([1.9, 2.3], {
          ...{ after: 0.1, speed: [1.2, 1.9], below: 4200, level: 0.35, fade: [0.08, 0.1] },
        }),
      ],
      [zoo.whimper([4.05, 4.42], { speed: [0.85, 1.55], below: 4200, fade: [0.05, 0.08] })],
      [zoo.whimper([3.61, 3.92], { speed: [0.85, 1.6], below: 4200, fade: [0.05, 0.08] })],
    ],
  },
  {
    // Twice, the second time because the first was so good.
    name: 'piggy-glad',
    water: close,
    takes: [
      [
        zoo.trumpet([0.48, 0.75], { speed: [1.35, 1.6], below: 5600, fade: [0.02, 0.08] }),
        zoo.trumpet([1.0, 1.5], {
          ...{ after: 0.27, speed: [1.55, 2.05], below: 5600, fade: [0.03, 0.12] },
        }),
      ],
      [
        zoo.trumpet([12.68, 12.98], { speed: [1.4, 1.6], below: 5600, fade: [0.02, 0.08] }),
        zoo.trumpet([9.7, 10.2], {
          ...{ after: 0.26, speed: [1.5, 2.0], below: 5600, fade: [0.03, 0.12] },
        }),
      ],
    ],
  },
  {
    name: 'piggy-call',
    water: open,
    takes: [
      [zoo.trumpet([0.76, 2.1], { speed: [0.95, 1.25], below: 4800, fade: [0.06, 0.4] })],
      [zoo.trumpet([16.9, 18.0], { speed: [0.95, 1.2], below: 4800, fade: [0.06, 0.35] })],
    ],
  },
  {
    // It goes down, and gets no answer.
    name: 'piggy-sad',
    water: close,
    takes: [
      [zoo.whimper([11.45, 11.94], { speed: [1.0, 0.72], below: 3600, fade: [0.08, 0.2] })],
      [zoo.whimper([2.41, 2.91], { speed: [0.98, 0.7], below: 3600, fade: [0.08, 0.2] })],
    ],
  },
  {
    name: 'piggy-start',
    water: close,
    takes: [
      [zoo.trumpet([3.63, 3.95], { speed: [1.9, 1.5], below: 6000, fade: [0.004, 0.08] })],
      [zoo.trumpet([7.45, 7.78], { speed: [1.9, 1.5], below: 6000, fade: [0.004, 0.08] })],
    ],
  },
  {
    // Lower than any cat, and slower.
    name: 'piggy-purr',
    takes: [
      [zoo.purr([2.2, 5.0], { speed: 0.72, below: 1800, fade: [0.35, 0.9] })],
      [zoo.purr([4.6, 7.4], { speed: 0.7, below: 1800, fade: [0.35, 0.9] })],
    ],
  },
  {
    // The grown ones, a long way out.
    name: 'piggy-far',
    water: { ...open, seconds: 3.4, wet: 0.4 },
    takes: [
      [
        zoo.trumpet([18.55, 20.4], { speed: [0.42, 0.5], below: 2400, fade: [0.3, 1.2] }),
        zoo.humpback([4, 7.5], { after: 0.3, level: 0.35, below: 1400, fade: [0.8, 1.4] }),
      ],
      [
        zoo.trumpet([0.78, 2.35], { speed: [0.38, 0.47], below: 2400, fade: [0.3, 1.2] }),
        zoo.humpback([9, 12.5], { after: 0.4, level: 0.35, below: 1400, fade: [0.8, 1.4] }),
      ],
    ],
  },
  {
    // Somebody very small, through a shell.
    name: 'egg-beat',
    takes: [
      [zoo.heartbeat([0.8, 1.27], { speed: 1.25, below: 420, fade: [0.02, 0.1] })],
      [zoo.heartbeat([2.79, 3.18], { speed: 1.25, below: 420, fade: [0.02, 0.1] })],
    ],
  },
  {
    name: 'egg-knock',
    takes: [
      [
        ...zoo.stone(1, 0.12, { speed: 1.1, above: 220, below: 2600, fade: [0.001, 0.05] }),
        ...zoo.stone(1, 0.12, { after: 0.17, speed: 1.2, above: 220, below: 2600, level: 0.7 }),
      ],
      [
        ...zoo.stone(2, 0.12, { speed: 1.2, above: 220, below: 2600, fade: [0.001, 0.05] }),
        ...zoo.stone(2, 0.12, { after: 0.14, speed: 1.1, above: 220, below: 2600, level: 0.6 }),
        ...zoo.stone(2, 0.12, { after: 0.3, speed: 1.3, above: 220, below: 2600, level: 0.8 }),
      ],
      [...zoo.stone(3, 0.12, { speed: 1.1, above: 220, below: 2600, fade: [0.001, 0.05] })],
    ],
  },
  {
    // Dry wood gives way at twice its pace, which is thin shell.
    name: 'egg-crack',
    takes: [
      [zoo.splinters([0.45, 0.72], { speed: 1.9, above: 1600, fade: [0.001, 0.06] })],
      [zoo.splinters([4.33, 4.57], { speed: 1.8, above: 1600, fade: [0.001, 0.06] })],
      [zoo.splinters([2.84, 3.1], { speed: 1.9, above: 1600, fade: [0.001, 0.06] })],
      [zoo.splinters([8.24, 8.5], { speed: 2, above: 1600, fade: [0.001, 0.06] })],
    ],
  },
  {
    name: 'egg-shards',
    takes: [
      [zoo.rubble([5.99, 6.7], { speed: 1.5, above: 1700, fade: [0.003, 0.3] })],
      [zoo.rubble([10.79, 11.5], { speed: 1.5, above: 1700, fade: [0.003, 0.3] })],
      [zoo.rubble([4.0, 4.3], { speed: 1.4, above: 1700, fade: [0.003, 0.15] })],
    ],
  },
];

export const smallVoices: readonly Blend[] = [
  ...swimmers,
  ...raised,
  ...walkers,
  ...slopes,
  ...settled,
];

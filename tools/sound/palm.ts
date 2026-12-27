import type { Blend, Cut, Layer, Source } from './source';
import { usc } from './source';
import { dirt, stone } from './zoo';

type How = Omit<Layer, 'from' | 'at'>;

const field = (
  server: string,
  item: string,
  file: string,
  author: string,
  cuts: readonly Cut[],
): Source => ({
  page: `https://archive.org/details/${item}`,
  file: `https://${server}/items/${item}/${file}`,
  author,
  licence: 'Public domain',
  cuts,
});

/**
 * What a palm hears in the thing that it lies on. None of these was made by a microphone in the air:
 * they were pressed to the ground, to a pipe and to the steel of a bridge.
 */
export const underPalm: readonly Source[] = [
  // Buried in very firm ground, with the wind in the trees above it.
  field('dn801300.us.archive.org/0', 'aporee_54015_61742', 'ijkbasiswindmix.wav', 'bmb', [
    { name: 'palm-rock', at: [[19.5, 38.5]], loop: 4, above: 35, below: 450 },
  ]),
  // On a pipe that the air of a whole building goes through.
  field(
    'ia600408.us.archive.org/0',
    'aporee_72041_84132',
    'paberzeseismicstation202605091320.wav',
    'alas23/sala',
    [{ name: 'palm-wall', at: [[29.5, 46]], loop: 4, above: 90, below: 480 }],
  ),
  // In the steel under a train.
  field(
    'dn801707.us.archive.org/0',
    'aporee_53665_61340',
    'THNDERZelezniskiMostGEOFONVlakGreMimo8620212448MONO.wav',
    'sonoquilibrium',
    [{ name: 'palm-drag', at: [[14, 34]], loop: 5, above: 40, below: 700 }],
  ),
];

const bell = usc(
  'ia601606.us.archive.org/19/items/GOLD_TAPE_19_20_Bells_Buzzers',
  'G20-07-Church Bell',
  [],
);
const blast = usc(
  'ia601602.us.archive.org/10/items/GOLD_TAPE_43_Seismic_Effects',
  'G43-14-25 Distant Explosions',
  [],
);
const tolls = (at: Layer['at'], how: How): Layer => ({ from: bell, at, above: 80, ...how });
const heaves = (at: Layer['at'], how: How): Layer => ({ from: blast, at, above: 40, ...how });

export const thuds: readonly Blend[] = [
  {
    // The bell that the beat is made of, from the inside of the rock: only the push and the lowest of it.
    name: 'palm-beat',
    small: [170, 0.6, 1.6],
    takes: [
      [
        tolls([14.98, 15.9], { speed: 0.3, below: 900, fade: [0.03, 1.9] }),
        heaves([8.36, 9.5], { speed: 0.7, below: 400, level: 0.8, fade: [0.05, 1.2] }),
      ],
      [
        tolls([22.55, 23.45], { speed: 0.3, below: 900, fade: [0.03, 1.9] }),
        heaves([6.2, 7.4], { speed: 0.6, below: 400, level: 0.8, fade: [0.05, 1.4] }),
      ],
    ],
  },
  {
    // A foot that is let down somewhere far away. The rock has kept all of it but the weight.
    name: 'palm-step',
    small: [150, 0.6, 1.6],
    takes: [
      [
        dirt([4.62, 5.08], { speed: 0.36, below: 420, fade: [0.012, 0.8] }),
        ...stone(2, 0.32, { speed: 0.34, below: 420, level: 0.5, fade: [0.012, 0.6] }),
      ],
      [
        dirt([8.3, 8.76], { speed: 0.36, below: 420, fade: [0.012, 0.8] }),
        ...stone(1, 0.32, { speed: 0.34, below: 420, level: 0.5, fade: [0.012, 0.6] }),
      ],
      [
        dirt([11.18, 11.66], { speed: 0.38, below: 420, fade: [0.012, 0.8] }),
        ...stone(4, 0.34, { speed: 0.36, below: 420, level: 0.5, fade: [0.012, 0.6] }),
      ],
    ],
  },
];

import type { Blend, Layer, Source } from './source';
import { usc } from './source';
import { alligator, dirt, elephant, heartbeat, humpback, lion, seal, spouts } from './zoo';

type Origin = Omit<Source, 'cuts'>;
type Span = Layer['at'];

/** Everybody here read a poem aloud for LibriVox, in their own language, and gave the reading away. */
const reader = (folder: string, name: string): Origin => ({
  page: `https://archive.org/details/${folder.split('/').pop() ?? ''}`,
  file: `https://${folder}/${name}_64kb.mp3`,
  author: 'Volunteers of LibriVox',
  licence: 'Public domain',
});
const SHELVES = {
  a: 'dn601704.us.archive.org/0/items/multilingual_shorts_006_1303',
  b: 'dn801300.us.archive.org/0/items/multilingual_poetry_016_1011_librivox',
  c: 'dn601704.us.archive.org/0/items/multilingual_short_works_020_poetry_prose_1810_librivox',
  d: 'ia600400.us.archive.org/21/items/msw041_2605_librivox',
  e: 'ia903100.us.archive.org/13/items/msw043_2612_librivox',
} as const;
const on = (shelf: keyof typeof SHELVES, name: string) => reader(SHELVES[shelf], name);
const caller = (name: string) =>
  usc('ia601600.us.archive.org/27/items/Red_Library_Voices_Men_1', name, []);

/** Who it is, and two things that they say. None of them ever says a third. */
const PEOPLE: readonly (readonly [Origin, Span, Span])[] = [
  [on('b', 'hungarian_atisza_petoefi_zs'), [154.47, 156.7], [117.9, 120.24]],
  [on('e', 'msw043_20_ongkanchaengnam_unknown_ve'), [65.95, 67.96], [96.86, 98.42]],
  [on('a', 'msw006_01_reynaelena_deleon_ag'), [53.56, 55.11], [26.2, 28.48]],
  [caller('R21-06-Man Yell Foreign Language'), [17.02, 18.31], [11.42, 12.71]],
  [on('b', 'german_fuchsundgans_busch_kh'), [69.36, 71.57], [45.22, 47.05]],
  [on('a', 'msw006_10_shisakusyanonikki_miki_um'), [76.89, 79.3], [109.59, 111.1]],
  [on('e', 'msw043_01_aaynaki_abumadi_ar'), [92.87, 94.82], [86.17, 88.98]],
  [on('d', 'msw041_08_valkyren_heine_loa'), [92.09, 94.35], [86.62, 89.07]],
  [on('d', 'msw041_01_bangabhasha_dutta_dc'), [25.93, 27.61], [39.23, 40.75]],
  [on('a', 'msw006_17_propavshayakaloshadobblsa_averchenko_kk'), [92.97, 95.68], [68.3, 70.09]],
  [on('b', 'finnish_tumma_leino_lr'), [148.41, 149.95], [103.57, 105.04]],
  [on('d', 'msw041_04_mrcloseenough_hu_mtl'), [46.6, 48.94], [114.8, 116.45]],
  [on('e', 'msw043_12_lanonna_andersen_fr'), [70.48, 72.2], [119.16, 121.38]],
  [caller('R21-22-Cowboy Shouts at Cattle'), [14.54, 16.76], [1.52, 2.89]],
  [on('c', 'msw020_15_sphinx_po_la'), [55.59, 57.73], [42.75, 44.96]],
  [on('d', 'msw041_17_almohadon_quiroga_li'), [148.95, 150.72], [119.01, 120.81]],
  [on('d', 'msw041_07_nukarpiartekak_holm_is'), [145.94, 147.57], [26.64, 28.95]],
  [on('d', 'msw041_15_egrejadiabo_deassis_an'), [150.2, 152.05], [81.64, 83.71]],
  [on('b', 'german_lieddesfischerknaben_schiller_mbb'), [40.12, 41.89], [37.51, 39.49]],
  [on('e', 'msw043_05_arth_gupt_sie'), [36.44, 38.38], [31.69, 33.81]],
  [on('b', 'romanian_petampa_cosbuc_an'), [23.74, 25.92], [30.18, 31.76]],
  [on('d', 'msw041_02_ostajteovdje_santic_gvm'), [69.31, 71.04], [102.49, 104.8]],
  [on('c', 'msw020_06_undenherrperk_lentz_ss'), [87.71, 89.96], [38.41, 40.04]],
  [on('d', 'msw041_06_lalegendedesguerets_faubert_cz'), [115.47, 117.78], [140.05, 141.78]],
];

/** Somebody else's voice, with too much water in between for a word of it to be made out. */
const said = (from: Origin, at: Span, how: Omit<Layer, 'from' | 'at'> = {}): Layer => ({
  ...{ from, at, above: 130, below: 720, speed: 0.93, fade: [0.03, 0.12] },
  ...how,
});
const FAR = { seconds: 2.6, wet: 0.42, dull: 1000, wall: 0.07 };

/** The voice of one of them, by number. Any number will do. */
const spare = (index: number, how: Omit<Layer, 'from' | 'at'> = {}): Layer => {
  const [from, first, second] = PEOPLE[index % PEOPLE.length] ?? [caller(''), [0, 1], [0, 1]];
  return said(from, index % 2 ? first : second, how);
};

export const strangers: readonly Blend[] = [
  {
    // Two of each: 1 and 2 are the first of them, 3 and 4 the second.
    name: 'stranger',
    water: FAR,
    takes: PEOPLE.flatMap(([from, first, second]) => [[said(from, first)], [said(from, second)]]),
  },
  {
    // What they said last, as it runs down.
    name: 'stranger-sag',
    water: { ...FAR, wet: 0.3 },
    small: [150, 0.5, 1.3],
    takes: PEOPLE.map(([from, first]) => [
      said(from, first, { speed: [0.9, 0.2], below: 1100, fade: [0.02, 0.5] }),
    ]),
  },
  {
    // It starts as the voice of one more person.
    name: 'stranger-roar',
    water: { seconds: 4.6, wet: 0.24, dull: 1500, wall: 0.08 },
    small: [200, 0.4, 1.5],
    takes: [
      [
        spare(0, { speed: [0.8, 0.16], below: 2400, level: 1.1, fade: [0.02, 0.9] }),
        spare(8, { after: 0.12, speed: [0.7, 0.2], below: 2000, level: 0.7, fade: [0.05, 0.8] }),
        elephant([8.28, 10.34], { after: 0.42, speed: [0.6, 0.34], fade: [0.25, 1.6] }),
        lion([7.2, 9.4], { after: 0.5, speed: [0.56, 0.34], level: 0.95, fade: [0.2, 1.3] }),
        humpback([9.5, 13.16], { after: 0.3, speed: [0.7, 0.5], level: 0.7, fade: [0.4, 1.8] }),
        alligator([25.48, 28.3], { after: 0.42, speed: 0.55, level: 0.55, fade: [0.3, 1.8] }),
      ],
    ],
  },
  {
    // Two jaws, and all the water between them.
    name: 'stranger-shut',
    water: { seconds: 1.5, wet: 0.2, dull: 1800, wall: 0.03 },
    small: [170, 0.55, 1.6],
    takes: [
      [
        dirt([4.62, 5.6], { speed: 0.5 }),
        dirt([11.18, 12.06], { after: 0.09, speed: 0.4, level: 0.8 }),
        seal([13.38, 13.62], { after: 0.02, speed: 0.36, level: 0.6 }),
        spouts([4.8, 6.6], { after: 0.05, speed: 0.8, level: 0.6, below: 2500, fade: [0.02, 1] }),
      ],
    ],
  },
  {
    // Everybody that it has ever listened to, and what drives it.
    name: 'stranger-inside',
    water: { seconds: 1.1, wet: 0.3, dull: 1300, wall: 0.025 },
    small: [120, 0.6, 1.3],
    takes: [
      [
        ...[0.05, 1.25, 2.45].map((after) =>
          heartbeat([0.8, 1.38], { after, speed: 0.42, level: 1, fade: [0.03, 0.3] }),
        ),
        ...[2, 5, 7, 9, 12, 14, 16, 19, 21, 23, 4, 11].map((who, i) =>
          spare(who, {
            after: 0.16 + i * 0.19,
            speed: i % 3 === 2 ? 0.7 : 0.95,
            below: 1150,
            level: 0.5 + 0.12 * (i % 4),
            fade: [0.08, 0.3],
          }),
        ),
      ],
    ],
  },
  {
    // The same, and it goes round once. There is nothing left of it when all of them look.
    name: 'stranger-round',
    water: { seconds: 1.4, wet: 0.25, dull: 900, wall: 0.06 },
    small: [140, 0.5, 1.4],
    takes: [
      [
        spouts([14.2, 17.0], { speed: 0.42, level: 0.9, below: 900, fade: [1.2, 3.4] }),
        humpback([4.52, 7.4], {
          ...{ after: 0.6, speed: [0.5, 0.4], level: 0.45, below: 700, fade: [1.4, 3] },
        }),
      ],
    ],
  },
  {
    // Sixty metres of it going by.
    name: 'stranger-pass',
    water: { seconds: 3, wet: 0.35, dull: 900, wall: 0.06 },
    small: [140, 0.5, 1.4],
    takes: [
      [
        spouts([14.2, 17.4], { speed: 0.42, level: 0.9, below: 900, fade: [1.4, 3.6] }),
        spouts([4.8, 7.4], { after: 1.6, speed: 0.4, level: 0.7, below: 700, fade: [1.2, 3] }),
        humpback([4.52, 8.66], {
          ...{ after: 0.8, speed: [0.5, 0.36], level: 0.5, below: 700, fade: [1.4, 3.4] },
        }),
      ],
    ],
  },
];

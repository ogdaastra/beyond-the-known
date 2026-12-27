import type { Blend, Layer, Source } from './source';
import { usc } from './source';
import { rubble } from './zoo';

type From = Layer['from'];
type Span = Layer['at'];
type How = Omit<Layer, 'from' | 'at'>;
const of =
  (from: From, usual: How = {}) =>
  (at: Span, how: How = {}): Layer => ({ from, at, ...usual, ...how });

const field = (path: string, author: string): Omit<Source, 'cuts'> => ({
  page: `https://archive.org/details/${path.split('/')[3] ?? ''}`,
  file: `https://${path}`,
  author,
  licence: 'Public domain',
});

const bells = 'ia601606.us.archive.org/19/items/GOLD_TAPE_19_20_Bells_Buzzers';
const metals = 'ia600101.us.archive.org/35/items/Red_Library_Metal';
const works = 'ia601605.us.archive.org/2/items/Red_Library_Tools';

/** Small bells that are held in the hand. */
const bell = of(usc(bells, 'G20-20-Hand Bell Chimes', []), { above: 250, below: 2600 });
/** One bar of a toy piano, which is a note and nothing else. */
const bar = of(usc(bells, 'G19-18-Xylophone or Toy Piano', []), { above: 250, below: 3500 });
/** A stand for bicycles, struck by hand. Its pipes ring as ore does. */
const pipes = of(
  field(
    'dn601705.us.archive.org/0/items/aporee_51477_58736/Kolombiawegbikestand1sbanging1503edit2.mp3',
    'Peter Cusack',
  ),
  { above: 500, below: 4000 },
);
/** Something large and hollow, of thin steel. */
const drum = of(usc(metals, 'R19-46-Wood Hitting Metal Clang', []), { above: 90, below: 3400 });
/** Wind in the open end of a thick pipe that lies across a forest road. */
const mouth = of(
  field('ia601607.us.archive.org/18/items/aporee_66900_77408/pipegust.mp3', 'maciej janasik'),
  { above: 90, below: 900 },
);

/**
 * What the beat sets going: crystals, ore, old metal and caves. Nobody strikes any of it, so it comes
 * up a little more softly than a blow, and is left to ring.
 */
export const answers: readonly Blend[] = [
  {
    name: 'beat-crystal',
    takes: [
      [0.1, 1.65],
      [6.24, 7.8],
      [16.41, 18.1],
      [21.44, 23.2],
      [25.46, 27.1],
    ].map(([from = 0, to = 0]) => [bell([from, to], { speed: 0.6, fade: [0.03, 1.5] })]),
  },
  {
    name: 'beat-ore',
    takes: (
      [
        [55.2, 56],
        [65.1, 65.75],
        [123.28, 123.95],
        [130.83, 131.4],
        [140.27, 140.95],
      ] as const
    ).map((at) => [pipes(at, { speed: 0.5, fade: [0.012, 0.9] })]),
  },
  {
    name: 'beat-metal',
    takes: (
      [
        [6.38, 7.35],
        [9.98, 10.95],
        [15, 15.95],
        [17.34, 18.35],
      ] as const
    ).map((at) => [drum(at, { speed: 0.72, fade: [0.008, 0.9] })]),
  },
  {
    name: 'beat-cave',
    takes: (
      [
        [175.4, 179.8],
        [183.4, 187.8],
        [194.6, 199],
      ] as const
    ).map((at) => [mouth(at, { speed: 1.25, fade: [0.9, 2.2] })]),
  },
];

const pick = of(usc(works, 'R28-57-Dig Tunnel with Pick and Shovel', []), {
  above: 160,
  fade: [0.002, 0.18],
});
const pot = of(
  usc(
    'ia601608.us.archive.org/4/items/SSE_Library_CERAMICS',
    'CRASH & DEBRIS/CERMCrsh_Pottery fall and breaks; several takes_CS_USC',
    [],
  ),
  { above: 200, below: 5000, fade: [0.002, 0.16] },
);
const anvil = of(
  usc(
    'ia600408.us.archive.org/10/items/SSE_Library_METAL',
    'IMPACT/METLImpt_Shooting gallery or anvil_CS_USC',
    [],
  ),
  { above: 150, below: 3600, fade: [0.002, 0.3] },
);
const bottle = of(
  usc(
    'ia903106.us.archive.org/33/items/Red_Library_Foley_Props_5',
    'R28-32-Bottles Moving on Wood Surface',
    [],
  ),
  { above: 400, below: 5500, fade: [0.002, 0.18] },
);
const glass = of(
  usc(
    'ia601602.us.archive.org/15/items/SSE_Library_GLASS',
    'CRASH & DEBRIS/GLASCrsh_Small glass breaks_CS_USC',
    [],
  ),
  { above: 400, below: 6000 },
);
/** A chisel under a wooden hammer. It is dry and short, like a knock on a nut. */
const chisel = of(
  usc(
    'ia601606.us.archive.org/0/items/SSE_Library_TOOLS',
    'HAND/TOOLHand_Chiseling; Striking chisel with wooden hammer_CS_USC',
    [],
  ),
  { above: 150, below: 3600, fade: [0.002, 0.12] },
);
const nut = of(
  usc(
    'ia601601.us.archive.org/21/items/Red_Library_Foley_Props_4',
    'R21-39-Nut Shells Breaking',
    [],
  ),
  { above: 120, below: 4200, fade: [0.002, 0.06] },
);

/** The edge of the tool on the rock. What the rock says to that comes with it. */
const edges = [11.01, 33.6, 39.46] as const;
const edge = (i: number, level = 1, how: How = {}) => {
  const from = edges[i % edges.length] ?? 11.01;
  return pick([from, from + 0.32], { level, ...how });
};
const three = (take: (i: number) => readonly Layer[]) => [0, 1, 2].map(take);

/** Seconds at which each crack comes, sooner and sooner. The rock gives way right after the last. */
const run = [0, 0.15, 0.255, 0.325, 0.37] as const;
const shells = [21.63, 14.75, 80.42, 78.59, 81.89] as const;
const panes = [1.49, 2.32, 0.22, 10.7, 13.92] as const;

/** Every kind of rock under a tool, and what it does just before it breaks. */
export const rings: readonly Blend[] = [
  // Columns of basalt ring like the bars of an instrument, and there are some that are played.
  {
    name: 'rock-column',
    takes: three((i) => [
      edge(i),
      bar(
        [
          [4.55, 5.1],
          [8.61, 9.2],
          [15.32, 15.9],
        ][i] as [number, number],
        {
          ...{ speed: 0.56, level: 0.5, fade: [0.003, 0.5] },
        },
      ),
    ]),
  },
  // Thin beds, which clack like tiles.
  {
    name: 'rock-slate',
    takes: three((i) => [
      edge(i, 0.45),
      pot(
        [
          [8.32, 8.55],
          [11.18, 11.4],
          [10.58, 10.8],
        ][i] as [number, number],
        { speed: 0.85 },
      ),
    ]),
  },
  {
    name: 'rock-ore',
    takes: three((i) => [
      edge(i, 0.8),
      anvil(
        [
          [6.74, 7.12],
          [8.43, 8.83],
          [9.99, 10.4],
        ][i] as [number, number],
        {
          ...{ speed: 0.5, below: 2400, level: 0.8 },
        },
      ),
    ]),
  },
  {
    name: 'rock-spar',
    takes: three((i) => [
      edge(i, 0.5, { below: 3500 }),
      bottle(
        [
          [5.84, 6.03],
          [22.17, 22.45],
          [6.03, 6.24],
        ][i] as [number, number],
        { speed: 0.6 },
      ),
    ]),
  },
  {
    name: 'rock-bell',
    takes: three((i) => [
      edge(i, 0.5),
      pipes(
        [
          [123.28, 123.95],
          [130.83, 131.4],
          [140.27, 140.95],
        ][i] as [number, number],
        {
          ...{ speed: 0.42, fade: [0.002, 1] },
        },
      ),
    ]),
  },
  {
    name: 'rock-nut',
    takes: three((i) => [
      edge(i, 0.35),
      chisel(
        [
          [4.67, 4.85],
          [17.54, 17.72],
          [23.73, 23.92],
        ][i] as [number, number],
        { speed: 0.9 },
      ),
    ]),
  },
  // Hardly rock yet. It crumbles more than it rings.
  {
    name: 'rock-earth',
    takes: three((i) => [
      edge(i, 0.7, { below: 1100, speed: 0.8, above: 90 }),
      rubble(
        [
          [5.98, 6.4],
          [19.37, 19.75],
          [10.78, 11.15],
        ][i] as [number, number],
        {
          ...{ level: 0.7, below: 3200, fade: [0.004, 0.25] },
        },
      ),
    ]),
  },
  {
    name: 'crack-rock',
    takes: three((take) =>
      run.map((after, i) => {
        const from = shells[(i + take * 2) % shells.length] ?? 21.63;
        return nut([from, from + 0.13], { after, speed: 0.62, level: 0.45 + 0.14 * i });
      }),
    ),
  },
  {
    name: 'crack-spar',
    takes: three((take) =>
      run.map((after, i) => {
        const from = panes[(i + take * 2) % panes.length] ?? 1.49;
        return glass([from, from + 0.12], {
          ...{ after, speed: 0.5, below: 5200, level: 0.4 + 0.15 * i, fade: [0.002, 0.08] },
        });
      }),
    ),
  },
  {
    name: 'spar-parts',
    takes: three((i) => [
      edge(i, 0.8, { below: 2600 }),
      glass(
        [
          [3.66, 4.03],
          [3.94, 4.36],
          [13.72, 14.07],
        ][i] as [number, number],
        {
          ...{ speed: 0.55, below: 5200, fade: [0.002, 0.3] },
        },
      ),
      pot(
        [
          [4.52, 4.7],
          [7.89, 8.19],
          [12.84, 13.03],
        ][i] as [number, number],
        {
          ...{ after: 0.09, level: 0.35 },
        },
      ),
    ]),
  },
];

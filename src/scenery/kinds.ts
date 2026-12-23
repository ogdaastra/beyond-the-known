import { clamp, smooth } from './growth';
import * as land from './land-forms';
import * as sea from './sea-forms';
import {
  boulder,
  caveTone,
  columns,
  dryTone,
  ledges,
  rubble,
  seaTone,
  spires,
} from './stone-forms';
import type { GroundSample } from '../contracts';
import type { Form } from './land-forms';

/** One place on the ground, and what the ground is like there. */
export interface Spot {
  readonly x: number;
  /** Metres above the sea. */
  readonly y: number;
  readonly z: number;
  /** 1 is flat and 0 is a wall. */
  readonly up: number;
  readonly ground: GroundSample['kind'];
  /** 0 is dry, and 1 is where water runs or stands. */
  readonly damp: number;
  /** 1 under the whole sky, and 0 deep in a cave. */
  readonly open: number;
  /** Which patch of growth this is, at three sizes. 0 to 1. */
  readonly broad: number;
  readonly patch: number;
  readonly tuft: number;
  /** Metres that the land climbs within a few steps of here. Stones come to rest below a climb. */
  readonly rise: () => number;
}

export interface Kind {
  readonly name: string;
  readonly form: Form;
  /** Metres tall, from the smallest to the largest. */
  readonly size: readonly [number, number];
  /** Width as a share of height, from the narrowest to the widest. */
  readonly girth?: readonly [number, number];
  /** Every one of them is tinted somewhere between these two. */
  readonly tints: readonly [number, number];
  readonly glow?: number;
  /** Shines at any hour. The rest wait for dark, or for deep water. */
  readonly always?: true;
  /** Stands upright, lies square to the ground, or hangs down the slope. */
  readonly stance?: 'up' | 'ground' | 'hang';
  /** Turned across the current, not at random. */
  readonly across?: true;
  readonly stone?: 'dry' | 'wet';
  /** How many spots to try in each square of ground. */
  readonly tries: number;
  readonly cluster?: readonly [most: number, spread: number];
  /** Metres to keep from any path or find, on top of the space that those ask for. */
  readonly clear: number;
  /** Large enough to give a view its shape, so it is never thinned out. */
  readonly tall?: true;
  /** Also takes on ground that has rock over it. */
  readonly under?: true;
  /** Needs the sea over it. */
  readonly sea?: true;
  /** Large enough to be missed from the reflection in the water. */
  readonly mirrored?: true;
  /** Half of the solid part, as shares of its height. Only the large ones are solid. */
  readonly solid?: { readonly half: readonly [number, number, number]; readonly from: number };
  /** Radius of the soft dark under it, as a share of its height. */
  readonly shade?: number;
  /** Radius of the light it lets fall on the ground, as a share of its height. */
  readonly halo?: number;
  /** How far off the full shape is drawn, and how far off any of it is. */
  readonly near: number;
  readonly reach: number;
  readonly most: number;
  /** How likely it is to have taken here. */
  readonly chance: (spot: Spot) => number;
}

const between = (n: number, low: number, high: number, soft: number) =>
  smooth(n, low - soft, low + soft) * (1 - smooth(n, high - soft, high + soft));

/** How well each kind of ground holds a root. */
const bedding: Readonly<Record<Spot['ground'], number>> = {
  moss: 1,
  soil: 1,
  mud: 0.8,
  cave: 0.6,
  gravel: 0.5,
  sand: 0.4,
  rock: 0.14,
  ash: 0.06,
  salt: 0,
};
/** The same, less where water runs over it. */
const rooting = ({ ground, damp }: Spot) =>
  bedding[ground] *
  (ground === 'gravel' || ground === 'cave' ? 1 - 0.96 * smooth(damp, 0.8, 0.95) : 1);
/** Near water, or out of the sun and the wind. Most of the high ground is neither. */
const kept = ({ damp, open }: Spot) =>
  clamp(0.85 * smooth(damp, 0.05, 0.5) + 0.6 * (1 - smooth(open, 0.55, 0.96)));
const shade = ({ open }: Spot) => 1 - smooth(open, 0.5, 0.9);
/** The foot of a cliff. */
const below = ({ rise }: Spot) => smooth(rise(), 1.8, 5);

const onLand: readonly Kind[] = [
  {
    name: 'tussock',
    form: land.tussock,
    size: [0.26, 0.82],
    girth: [0.9, 1.4],
    tints: [0xffe9cf, 0xc99a86],
    tries: 150,
    cluster: [5, 1],
    clear: 0.1,
    near: 12,
    reach: 66,
    most: 7000,
    chance: (spot) =>
      smooth(spot.y, 0.9, 1.6) *
      smooth(spot.up, 0.74, 0.9) *
      smooth(spot.open, 0.2, 0.5) *
      rooting(spot) *
      (0.05 + 0.95 * smooth(0.5 * spot.patch + 0.3 * spot.tuft + 0.4 * kept(spot), 0.46, 0.74)),
  },
  {
    name: 'cushion',
    form: land.cushion,
    size: [0.16, 0.46],
    girth: [1.3, 2.3],
    tints: [0xf0ecd8, 0xc0948a],
    glow: 0xffb070,
    tries: 46,
    cluster: [4, 1.1],
    clear: 0.2,
    shade: 1.7,
    near: 10,
    reach: 46,
    most: 2600,
    chance: (spot) =>
      smooth(spot.y, 1.4, 2.4) *
      smooth(spot.up, 0.66, 0.86) *
      smooth(spot.open, 0.5, 0.8) *
      (spot.ground === 'rock' ? 0.7 : spot.ground === 'soil' ? 0.4 : 0.1) *
      (1 - 0.8 * kept(spot)) *
      smooth(spot.broad * 0.5 + spot.tuft * 0.5, 0.46, 0.68),
  },
  {
    name: 'reed',
    mirrored: true,
    form: land.reed,
    size: [0.8, 2],
    girth: [0.8, 1.2],
    tints: [0xf2f4d0, 0xb7b790],
    glow: 0xffc98a,
    tries: 52,
    cluster: [5, 0.8],
    clear: 0.4,
    near: 20,
    reach: 72,
    most: 2000,
    halo: 0.5,
    chance: (spot) =>
      smooth(spot.y, -0.35, 0.1) *
      smooth(spot.up, 0.84, 0.95) *
      smooth(spot.damp, 0.72, 0.95) *
      smooth(spot.open, 0.35, 0.6) *
      (spot.ground === 'rock' ? 0.1 : 1) *
      smooth(spot.patch * 0.6 + spot.broad * 0.4, 0.5, 0.62),
  },
  {
    name: 'plume',
    form: land.plume,
    size: [0.8, 2.2],
    girth: [0.9, 1.3],
    tints: [0xfff0e2, 0xd98f8a],
    glow: 0xffb79a,
    tries: 16,
    cluster: [4, 1.6],
    clear: 0.6,
    shade: 0.3,
    near: 17,
    reach: 90,
    most: 900,
    chance: (spot) =>
      smooth(spot.y, 1.8, 3) *
      smooth(spot.up, 0.72, 0.88) *
      smooth(spot.open, 0.4, 0.7) *
      rooting(spot) *
      smooth(kept(spot), 0.12, 0.6) *
      smooth(spot.patch * 0.5 + spot.broad * 0.5, 0.44, 0.62),
  },
  {
    name: 'coil',
    form: land.coil,
    size: [0.45, 1.25],
    girth: [0.9, 1.3],
    tints: [0xe6fff2, 0xb3a3d8],
    glow: 0x7fe8c9,
    tries: 14,
    cluster: [4, 0.9],
    clear: 0.5,
    shade: 0.4,
    near: 20,
    reach: 64,
    most: 900,
    under: true,
    chance: (spot) =>
      smooth(spot.y, 0.8, 1.6) *
      smooth(spot.up, 0.7, 0.86) *
      rooting(spot) *
      smooth(spot.damp, 0.2, 0.6) *
      shade(spot) *
      smooth(1 - spot.patch * 0.6 - spot.broad * 0.4, 0.42, 0.6),
  },
  {
    name: 'lantern',
    form: land.lantern,
    size: [0.35, 0.95],
    girth: [1, 1.4],
    tints: [0xffffff, 0xe0a8b8],
    glow: 0xffc06a,
    tries: 11,
    cluster: [4, 1],
    clear: 0.4,
    shade: 0.5,
    near: 16,
    reach: 85,
    most: 700,
    halo: 1.7,
    under: true,
    chance: (spot) =>
      smooth(spot.y, 1.2, 2) *
      smooth(spot.up, 0.7, 0.86) *
      rooting(spot) *
      smooth(shade(spot), 0.2, 0.7) *
      smooth(spot.tuft * 0.6 + spot.broad * 0.4, 0.46, 0.64),
  },
  {
    name: 'thorn',
    form: land.thorn,
    size: [0.22, 0.7],
    girth: [0.9, 1.2],
    tints: [0xfff3d8, 0xc6a49a],
    tries: 11,
    cluster: [3, 1.2],
    clear: 0.6,
    shade: 0.9,
    near: 20,
    reach: 60,
    most: 500,
    chance: (spot) =>
      smooth(spot.y, 3, 6) *
      smooth(spot.up, 0.6, 0.8) *
      smooth(spot.open, 0.6, 0.9) *
      (1 - kept(spot)) *
      (spot.ground === 'soil' ? 0.7 : spot.ground === 'ash' ? 0.35 : 0.2) *
      smooth(1 - spot.patch, 0.5, 0.7),
  },
  {
    name: 'crust',
    form: land.crust,
    size: [0.12, 0.36],
    girth: [0.9, 1.3],
    tints: [0xf2ece0, 0xb99a86],
    stance: 'ground',
    tries: 34,
    cluster: [6, 1.1],
    clear: 0,
    near: 11,
    reach: 46,
    most: 2000,
    chance: (spot) =>
      smooth(spot.y, 0.8, 1.6) *
      (spot.ground === 'rock' ? 1 : spot.ground === 'gravel' ? 0.4 : 0.05) *
      between(spot.up, 0.3, 0.97, 0.05) *
      smooth(spot.tuft, 0.4, 0.64),
  },
  {
    name: 'creeper',
    form: land.creeper,
    size: [1, 3],
    girth: [0.7, 1.2],
    tints: [0xf6ffe0, 0xd8b59a],
    stance: 'hang',
    tries: 58,
    cluster: [5, 1.6],
    clear: 0.2,
    near: 20,
    reach: 80,
    most: 2200,
    chance: (spot) =>
      smooth(spot.y, 1.6, 3) *
      between(spot.up, 0.2, 0.8, 0.05) *
      smooth(kept(spot), 0.14, 0.5) *
      smooth(spot.open, 0.15, 0.35) *
      smooth(spot.patch, 0.4, 0.62),
  },
  {
    name: 'brackets',
    form: land.brackets,
    size: [0.5, 1.9],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xd3a08c],
    glow: 0xffb890,
    stance: 'hang',
    tries: 26,
    cluster: [5, 1.8],
    clear: 0.6,
    near: 17,
    reach: 110,
    most: 1300,
    chance: (spot) =>
      smooth(spot.y, 1.4, 2.6) *
      (1 - smooth(spot.up, 0.6, 0.72)) *
      smooth(shade(spot), 0.1, 0.5) *
      smooth(spot.tuft * 0.6 + spot.broad * 0.4, 0.46, 0.62),
  },
  {
    name: 'parasol',
    mirrored: true,
    form: land.parasol,
    size: [3.4, 7.6],
    girth: [0.85, 1.25],
    tints: [0xffffff, 0xd6a5b4],
    glow: 0xffb27a,
    tries: 5,
    clear: 3,
    tall: true,
    solid: { half: [0.035, 0.45, 0.035], from: 0 },
    shade: 0.3,
    near: 42,
    reach: 300,
    most: 260,
    halo: 0.4,
    chance: (spot) =>
      0.8 *
      smooth(spot.y, 2.6, 4) *
      smooth(spot.up, 0.84, 0.94) *
      smooth(spot.open, 0.6, 0.8) *
      smooth(rooting(spot), 0.45, 0.9) *
      smooth(spot.broad * 0.8 + 0.55 * kept(spot), 0.52, 0.8),
  },
  {
    name: 'parasol-young',
    mirrored: true,
    form: land.parasolYoung,
    size: [1.3, 3.2],
    girth: [0.9, 1.3],
    tints: [0xfff6ea, 0xdba0a8],
    glow: 0xffb27a,
    tries: 8,
    cluster: [3, 2.2],
    clear: 1.4,
    tall: true,
    shade: 0.32,
    near: 24,
    reach: 170,
    most: 320,
    halo: 0.5,
    chance: (spot) =>
      0.6 *
      smooth(spot.y, 2.2, 3.4) *
      smooth(spot.up, 0.8, 0.92) *
      smooth(spot.open, 0.45, 0.7) *
      smooth(rooting(spot), 0.4, 0.9) *
      smooth(spot.broad * 0.6 + spot.tuft * 0.2 + 0.55 * kept(spot), 0.5, 0.78),
  },
  {
    name: 'weeper',
    mirrored: true,
    form: land.weeper,
    size: [2.8, 6.2],
    girth: [0.9, 1.3],
    tints: [0xf4ffe6, 0xc0b8d6],
    glow: 0xd8f0a0,
    tries: 5,
    clear: 2.6,
    tall: true,
    solid: { half: [0.035, 0.3, 0.035], from: 0 },
    shade: 0.34,
    near: 40,
    reach: 260,
    most: 220,
    halo: 0.36,
    chance: (spot) =>
      0.9 *
      smooth(spot.y, 1.1, 2) *
      smooth(spot.up, 0.8, 0.92) *
      smooth(spot.open, 0.5, 0.75) *
      smooth(spot.damp, 0.3, 0.75) *
      smooth(rooting(spot), 0.3, 0.6) *
      smooth(1 - spot.broad * 0.7 - spot.patch * 0.3, 0.42, 0.6),
  },
  ...[1, 2, 3].map((seed): Kind => ({
    name: `boulder-${seed}`,
    mirrored: true,
    form: boulder(
      seed * 17,
      dryTone,
      (
        [
          [0.72, 0.56, 0.6],
          [0.58, 0.72, 0.5],
          [0.9, 0.5, 0.58],
        ] as const
      )[seed - 1] ?? [0.7, 0.6, 0.6],
    ),
    size: [0.4, 2.4],
    girth: [0.85, 1.35],
    tints: [0xffffff, 0xb9a59a],
    stone: 'dry',
    tries: 5,
    cluster: [3, 1.8],
    clear: 1.6,
    solid: { half: [0.5, 0.44, 0.42], from: 0.75 },
    shade: 0.95,
    near: 30,
    reach: 150,
    most: 420,
    chance: (spot) =>
      smooth(spot.y, 0.3, 1.4) *
      smooth(spot.up, 0.62, 0.74) *
      (spot.ground === 'ash' || spot.ground === 'cave' ? 0.1 : 1) *
      (0.04 + 0.86 * below(spot)) *
      smooth(spot.patch * 0.4 + spot.tuft * 0.6, 0.38, 0.62),
  })),
  {
    name: 'rubble',
    form: rubble(29, dryTone),
    size: [0.3, 0.85],
    girth: [0.9, 1.4],
    tints: [0xffffff, 0xbfa596],
    stance: 'ground',
    stone: 'dry',
    tries: 24,
    cluster: [3, 1.5],
    clear: 0.5,
    shade: 1.1,
    near: 18,
    reach: 70,
    most: 1400,
    chance: (spot) =>
      smooth(spot.y, 0.2, 1) *
      smooth(spot.up, 0.6, 0.72) *
      (spot.ground === 'ash' ? 0.1 : 1) *
      (0.06 + 0.9 * below(spot)) *
      smooth(spot.tuft, 0.36, 0.6),
  },
  {
    name: 'columns',
    mirrored: true,
    form: columns(37, dryTone),
    size: [1.6, 6.4],
    girth: [0.8, 1.3],
    tints: [0xf2eef4, 0xa99aa2],
    stone: 'dry',
    tries: 6,
    cluster: [3, 3],
    clear: 2.6,
    tall: true,
    solid: { half: [0.24, 0.45, 0.24], from: 0 },
    shade: 0.42,
    near: 42,
    reach: 260,
    most: 320,
    chance: (spot) =>
      0.5 *
      (spot.ground === 'rock' ? 1 : 0) *
      smooth(spot.y, 9, 14) *
      between(spot.up, 0.72, 0.985, 0.03) *
      smooth(spot.open, 0.6, 0.85) *
      smooth(1 - spot.broad * 0.6 - spot.patch * 0.4, 0.54, 0.7),
  },
  {
    name: 'ledges',
    mirrored: true,
    form: ledges(43, dryTone),
    size: [0.7, 2.6],
    girth: [1, 1.7],
    tints: [0xfff4ea, 0xc3a294],
    stone: 'dry',
    tries: 6,
    cluster: [2, 2.4],
    clear: 2,
    solid: { half: [0.5, 0.42, 0.5], from: 0.8 },
    shade: 0.95,
    near: 34,
    reach: 170,
    most: 320,
    chance: (spot) =>
      0.6 *
      (spot.ground === 'rock' ? 1 : 0.06) *
      smooth(spot.y, 2, 4) *
      between(spot.up, 0.6, 0.985, 0.03) *
      smooth(spot.open, 0.5, 0.8) *
      smooth(spot.patch, 0.52, 0.72),
  },
  {
    name: 'fern',
    form: land.fern,
    size: [0.4, 1.35],
    girth: [0.9, 1.35],
    tints: [0xffffff, 0xc8d8a0],
    tries: 60,
    cluster: [4, 1.1],
    clear: 0.15,
    shade: 0.6,
    under: true,
    near: 15,
    reach: 62,
    most: 2400,
    chance: (spot) =>
      smooth(spot.y, 1.2, 2.2) *
      smooth(spot.up, 0.6, 0.8) *
      smooth(rooting(spot), 0.1, 0.5) *
      smooth(spot.damp, 0.12, 0.45) *
      between(spot.open, 0.14, 0.84, 0.08) *
      smooth(spot.patch * 0.5 + spot.tuft * 0.5, 0.3, 0.52),
  },
  {
    // A little light of its own, at any hour, on the wet floors where no other light comes.
    name: 'glimmer',
    form: sea.starlet,
    size: [0.1, 0.34],
    girth: [0.9, 1.5],
    tints: [0xffffff, 0xa6c8ff],
    glow: 0x6cd8f5,
    always: true,
    tries: 60,
    cluster: [6, 0.9],
    clear: 0.1,
    under: true,
    near: 14,
    reach: 48,
    most: 900,
    chance: (spot) =>
      smooth(spot.y, 0.5, 1.2) *
      smooth(spot.up, 0.5, 0.75) *
      (1 - smooth(spot.open, 0.1, 0.24)) *
      smooth(spot.damp, 0.3, 0.7) *
      smooth(spot.patch * 0.6 + spot.tuft * 0.4, 0.5, 0.64),
  },
  {
    name: 'spires',
    form: spires(83, caveTone),
    size: [0.5, 2.3],
    girth: [0.8, 1.2],
    tints: [0xffffff, 0xc9b49c],
    stone: 'dry',
    tries: 22,
    cluster: [4, 1.3],
    clear: 1.5,
    under: true,
    solid: { half: [0.17, 0.4, 0.17], from: 0.8 },
    near: 24,
    reach: 70,
    most: 420,
    chance: (spot) =>
      smooth(spot.y, 0.4, 1) *
      smooth(spot.up, 0.7, 0.88) *
      (1 - smooth(spot.open, 0.14, 0.3)) *
      smooth(spot.damp, 0.2, 0.6) *
      smooth(spot.tuft * 0.6 + spot.broad * 0.4, 0.5, 0.68),
  },
];

const inSea: readonly Kind[] = [
  {
    name: 'seagrass',
    form: sea.seagrass,
    size: [0.35, 1.15],
    girth: [0.8, 1.2],
    tints: [0xf4ffe0, 0x9fd6b4],
    tries: 170,
    cluster: [5, 0.8],
    clear: 0,
    near: 16,
    reach: 42,
    most: 6000,
    chance: ({ y, up, ground, patch, broad }) =>
      between(-y, 1.1, 11, 0.5) *
      smooth(up, 0.8, 0.93) *
      (ground === 'sand' ? 1 : 0.1) *
      smooth(patch * 0.55 + broad * 0.45, 0.5, 0.63),
  },
  {
    name: 'kelp',
    form: sea.kelp,
    // Never taller than the water over it. The planting sees to that.
    size: [3.4, 11],
    girth: [0.8, 1.2],
    tints: [0xffffff, 0xd2c078],
    glow: 0xd8ff9a,
    tries: 26,
    cluster: [4, 1.9],
    clear: 1.4,
    near: 20,
    reach: 74,
    most: 1100,
    chance: ({ y, up, ground, open, broad, patch }) =>
      between(-y, 5.2, 26, 0.8) *
      smooth(up, 0.6, 0.8) *
      smooth(open, 0.45, 0.7) *
      (ground === 'rock' ? 1 : 0.4) *
      smooth(broad * 0.7 + patch * 0.3, 0.52, 0.64),
  },
  {
    name: 'tables',
    form: sea.tables,
    size: [0.55, 1.9],
    girth: [0.9, 1.5],
    tints: [0xffffff, 0xe3b6d6],
    glow: 0xff9fb4,
    tries: 15,
    cluster: [3, 1.9],
    clear: 0.9,
    shade: 0.8,
    near: 20,
    reach: 60,
    most: 600,
    chance: ({ y, up, ground, open, patch, tuft }) =>
      between(-y, 2.4, 24, 0.6) *
      smooth(up, 0.42, 0.7) *
      smooth(open, 0.5, 0.75) *
      (ground === 'rock' ? 1 : 0.22) *
      smooth(1 - patch * 0.6 - tuft * 0.4, 0.44, 0.6),
  },
  {
    name: 'sea-fan',
    form: sea.seaFan,
    size: [0.5, 1.9],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xc58be0],
    glow: 0xff9a7a,
    across: true,
    tries: 22,
    cluster: [4, 1.6],
    clear: 0.6,
    near: 24,
    reach: 58,
    most: 800,
    chance: ({ y, up, ground, tuft, broad }) =>
      between(-y, 3, 40, 0.8) *
      smooth(up, 0.2, 0.45) *
      (ground === 'sand' ? 0.12 : 1) *
      smooth(tuft * 0.6 + broad * 0.4, 0.44, 0.6),
  },
  {
    name: 'chimneys',
    form: sea.chimneys,
    size: [0.35, 1.5],
    girth: [0.9, 1.4],
    tints: [0xffe2a8, 0xb7b0ff],
    glow: 0xffd27a,
    tries: 15,
    cluster: [3, 1.4],
    clear: 0.7,
    shade: 0.6,
    near: 24,
    reach: 56,
    most: 700,
    halo: 0.7,
    chance: ({ y, up, ground, patch, tuft }) =>
      between(-y, 4, 60, 0.8) *
      smooth(up, 0.35, 0.6) *
      (ground === 'sand' ? 0.2 : 1) *
      smooth(patch * 0.5 + tuft * 0.5, 0.48, 0.64),
  },
  {
    name: 'anemone',
    form: sea.anemone,
    size: [0.22, 0.75],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xb8c4ff],
    glow: 0xffb0d0,
    tries: 22,
    cluster: [5, 1],
    clear: 0.3,
    shade: 0.55,
    near: 15,
    reach: 46,
    most: 900,
    halo: 0.9,
    under: true,
    chance: ({ y, up, ground, tuft, patch }) =>
      between(-y, 1.4, 34, 0.4) *
      smooth(up, 0.3, 0.6) *
      (ground === 'sand' ? 0.1 : 1) *
      smooth(tuft * 0.7 + (1 - patch) * 0.3, 0.46, 0.62),
  },
  {
    name: 'whip',
    form: sea.whip,
    size: [0.8, 2.9],
    girth: [0.8, 1.3],
    tints: [0xffffff, 0xffa9a0],
    glow: 0xffa050,
    tries: 16,
    cluster: [4, 1.5],
    clear: 0.7,
    near: 22,
    reach: 56,
    most: 800,
    chance: ({ y, up, ground, broad, tuft }) =>
      between(-y, 7, 90, 2) *
      smooth(up, 0.35, 0.6) *
      (ground === 'sand' ? 0.4 : 1) *
      smooth(1 - broad * 0.6 - tuft * 0.4, 0.5, 0.64),
  },
  {
    name: 'labyrinth',
    form: sea.labyrinth,
    size: [0.3, 1.5],
    girth: [0.9, 1.4],
    tints: [0xffffff, 0xb7d6c4],
    glow: 0x9affd0,
    tries: 12,
    cluster: [3, 1.6],
    clear: 0.8,
    shade: 1,
    near: 18,
    reach: 56,
    most: 600,
    chance: ({ y, up, ground, patch, tuft }) =>
      between(-y, 1.6, 22, 0.4) *
      smooth(up, 0.5, 0.74) *
      (ground === 'sand' ? 0.2 : 1) *
      smooth(patch * 0.4 + tuft * 0.6, 0.46, 0.64),
  },
  {
    name: 'starlet',
    form: sea.starlet,
    size: [0.16, 0.6],
    girth: [0.9, 1.4],
    tints: [0xffffff, 0xa6c8ff],
    glow: 0x6cf5d6,
    always: true,
    tries: 44,
    cluster: [6, 1.2],
    clear: 0.2,
    near: 18,
    reach: 60,
    most: 2600,
    halo: 2,
    under: true,
    chance: ({ y, up, ground, open, tuft, patch }) =>
      smooth(-y, 1, 3) *
      (1 - 0.7 * smooth(-y, 90, 170)) *
      Math.max(smooth(-y, 10, 24), 1 - smooth(open, 0.15, 0.4)) *
      smooth(up, 0.1, 0.3) *
      (ground === 'sand' ? 0.3 : 1) *
      smooth(tuft * 0.6 + patch * 0.4, 0.48, 0.62),
  },
  // Below the light, stands of these are all that shows where the rock is.
  {
    name: 'lantern',
    form: sea.lantern,
    size: [1.2, 5.5],
    girth: [0.8, 1.3],
    tints: [0xb8d4ff, 0x9affe0],
    glow: 0x7fe4ff,
    always: true,
    tries: 14,
    cluster: [5, 3.2],
    clear: 0.8,
    tall: true,
    near: 26,
    reach: 90,
    most: 420,
    halo: 0.5,
    under: true,
    chance: ({ y, up, broad, patch }) =>
      between(-y, 36, 220, 8) *
      smooth(up, 0.35, 0.6) *
      smooth(broad * 0.55 + patch * 0.45, 0.5, 0.62),
  },
  {
    name: 'urchin',
    form: sea.urchin,
    size: [0.14, 0.42],
    girth: [0.9, 1.2],
    tints: [0xffffff, 0x9a80c0],
    glow: 0xb088ff,
    tries: 15,
    cluster: [4, 0.8],
    clear: 0.2,
    shade: 0.9,
    near: 16,
    reach: 40,
    most: 800,
    chance: ({ y, up, ground, tuft }) =>
      between(-y, 0.9, 20, 0.3) *
      smooth(up, 0.5, 0.75) *
      (ground === 'rock' ? 1 : 0.25) *
      smooth(1 - tuft, 0.5, 0.68),
  },
  ...[1, 2].map((seed): Kind => ({
    name: `sunken-boulder-${seed}`,
    form: boulder(seed * 23 + 4, seaTone, seed === 1 ? [0.76, 0.6, 0.58] : [0.6, 0.74, 0.66]),
    size: [0.4, 2.8],
    girth: [0.85, 1.4],
    tints: [0xffffff, 0x9fb4c0],
    stone: 'wet',
    tries: 6,
    cluster: [3, 2],
    clear: 1.6,
    solid: { half: [0.5, 0.44, 0.42], from: 0.9 },
    shade: 0.95,
    near: 26,
    reach: 64,
    most: 420,
    chance: (spot) =>
      smooth(-spot.y, 0.8, 2) *
      smooth(spot.up, 0.5, 0.7) *
      (0.05 + 0.85 * below(spot)) *
      smooth(spot.tuft * 0.6 + spot.patch * 0.4, 0.4, 0.62),
  })),
  {
    name: 'sunken-rubble',
    form: rubble(59, seaTone),
    size: [0.3, 0.9],
    girth: [0.9, 1.4],
    tints: [0xffffff, 0xa8bcc0],
    stance: 'ground',
    stone: 'wet',
    tries: 20,
    cluster: [3, 1.5],
    clear: 0.5,
    shade: 1.1,
    near: 18,
    reach: 46,
    most: 900,
    chance: (spot) =>
      smooth(-spot.y, 0.5, 1.4) *
      smooth(spot.up, 0.5, 0.7) *
      (0.06 + 0.9 * below(spot)) *
      smooth(spot.tuft, 0.38, 0.62),
  },
  {
    name: 'sunken-columns',
    form: columns(67, seaTone, 13),
    size: [1.6, 6],
    girth: [0.8, 1.3],
    tints: [0xffffff, 0x8fa4b4],
    stone: 'wet',
    tries: 5,
    cluster: [3, 3],
    clear: 2.8,
    tall: true,
    solid: { half: [0.24, 0.45, 0.24], from: 0 },
    shade: 0.42,
    near: 34,
    reach: 80,
    most: 200,
    chance: ({ y, up, ground, broad, patch }) =>
      0.6 *
      (ground === 'rock' ? 1 : 0.04) *
      between(-y, 8, 60, 1.5) *
      smooth(up, 0.45, 0.7) *
      smooth(1 - broad * 0.6 - patch * 0.4, 0.52, 0.68),
  },
  {
    name: 'sunken-ledges',
    form: ledges(73, seaTone),
    size: [0.7, 2.6],
    girth: [1, 1.7],
    tints: [0xffffff, 0xa3b8bc],
    stone: 'wet',
    tries: 6,
    cluster: [2, 2.4],
    clear: 2,
    solid: { half: [0.5, 0.42, 0.5], from: 0.9 },
    shade: 0.95,
    near: 28,
    reach: 66,
    most: 260,
    chance: ({ y, up, ground, patch }) =>
      0.6 *
      (ground === 'rock' ? 1 : 0.06) *
      between(-y, 2, 90, 1) *
      smooth(up, 0.4, 0.66) *
      smooth(patch, 0.5, 0.7),
  },
];

export const kinds: readonly Kind[] = [
  ...onLand,
  ...inSea.map((kind): Kind => ({ ...kind, sea: true })),
];

/** Metres tall for one of a kind at this depth. Nothing that grows in the sea stands out of it. */
export function heightFor({ name, size: [low, high] }: Kind, roll: number, y: number): number {
  const want = low + (high - low) * roll ** 1.7;
  return name === 'kelp' ? clamp(low + (high - low) * (0.45 + 0.55 * roll), 1.5, -y - 0.7) : want;
}

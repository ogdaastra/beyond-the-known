import * as far from './far-forms';
import { smooth } from './growth';
import { between, kept, rooting, shade, type Kind, type Spot } from './kind';
import * as land from './land-forms';
import * as reef from './reef-forms';
import * as sea from './sea-forms';
import * as own from './sounding-forms';
import * as small from './small-forms';

/** Flat enough to stand on, and out of the reach of the waves. */
const footing = ({ y, up }: Spot, from = 1.6) =>
  smooth(y, from, from + 1.2) * smooth(up, 0.72, 0.88);
const deep = ({ y }: Spot, from: number, to = 400) => between(-y, from, to, 7);

/** Everything in the red country is the colour of rust, straw or embers, and most of it is dry. */
const red: readonly Kind[] = [
  {
    name: 'tether',
    mirrored: true,
    form: far.tether,
    size: [1.1, 5.4],
    girth: [0.85, 1.2],
    tints: [0xffffff, 0xffb48c],
    glow: 0xffa04c,
    tries: 9,
    cluster: [5, 2.8],
    clear: 0.8,
    tall: true,
    shade: 0.1,
    near: 26,
    reach: 190,
    most: 420,
    chance: (spot) => 0.75 * footing(spot) * smooth(spot.broad * 0.5 + spot.tuft * 0.5, 0.48, 0.64),
  },
  {
    name: 'ribs',
    mirrored: true,
    form: far.ribs,
    size: [0.45, 2.7],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xf0b89c],
    glow: 0xffc27a,
    tries: 5,
    cluster: [2, 3.4],
    clear: 1.8,
    tall: true,
    shade: 0.6,
    shell: { from: 1, pieces: 21 },
    near: 28,
    reach: 170,
    most: 220,
    chance: (spot) =>
      0.6 * footing(spot) * smooth(1 - spot.broad * 0.4 - spot.patch * 0.6, 0.46, 0.62),
  },
  {
    name: 'saucers',
    mirrored: true,
    form: far.saucers,
    size: [0.7, 4.6],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xffc49a],
    glow: 0xff9850,
    tries: 8,
    cluster: [4, 2.2],
    clear: 1.5,
    tall: true,
    solid: { half: [0.09, 0.45, 0.09], from: 1.4 },
    shade: 0.34,
    shell: { from: 1.2, pieces: 10, cuts: 3 },
    near: 30,
    reach: 210,
    most: 340,
    chance: (spot) =>
      0.7 *
      footing(spot) *
      (0.35 + 0.65 * kept(spot)) *
      smooth(spot.patch * 0.55 + spot.broad * 0.45, 0.48, 0.64),
  },
  {
    name: 'shards',
    form: far.shards,
    size: [0.2, 1.15],
    girth: [0.9, 1.4],
    tints: [0xffffff, 0xffa070],
    glow: 0xff6a3a,
    drifts: true,
    tries: 34,
    cluster: [5, 1.6],
    clear: 0.5,
    shade: 0.5,
    near: 15,
    reach: 84,
    most: 1200,
    chance: (spot) =>
      smooth(spot.y, 1.2, 2.4) *
      smooth(spot.up, 0.55, 0.78) *
      smooth(spot.tuft * 0.55 + (1 - spot.broad) * 0.45, 0.47, 0.62),
  },
  {
    name: 'rust-mane',
    page: null,
    form: small.mane,
    soft: true,
    size: [0.2, 0.68],
    girth: [0.9, 1.5],
    tints: [0xf2b06a, 0xc4583c],
    lee: true,
    drifts: true,
    tries: 150,
    cluster: [7, 1.2],
    clear: 0,
    near: 9,
    reach: 52,
    most: 4200,
    chance: (spot) =>
      footing(spot) *
      smooth(spot.open, 0.3, 0.6) *
      (spot.ground === 'rock' ? 0.5 : 1) *
      smooth(spot.broad * 0.5 + spot.patch * 0.5, 0.42, 0.56),
  },
  {
    name: 'rust-thatch',
    page: null,
    form: small.thatch,
    soft: true,
    size: [0.4, 1.4],
    girth: [0.9, 1.5],
    tints: [0xe89a5c, 0xb0503c],
    stance: 'hang',
    drifts: true,
    tries: 80,
    cluster: [6, 1.5],
    clear: 0,
    near: 11,
    reach: 66,
    most: 1700,
    chance: (spot) =>
      smooth(spot.y, 1.6, 2.8) *
      between(spot.up, 0.4, 0.88, 0.05) *
      smooth(spot.patch * 0.55 + spot.tuft * 0.45, 0.44, 0.6),
  },
  {
    name: 'rust-swag',
    form: small.swag,
    size: [1, 4],
    girth: [0.9, 1.3],
    tints: [0xffb880, 0xe07860],
    glow: 0xffb060,
    stance: 'wall',
    tries: 50,
    cluster: [9, 3],
    stands: true,
    perch: (jut) => smooth(jut, 0.06, 0.4),
    climb: 34,
    clear: 0.2,
    near: 20,
    reach: 120,
    most: 1300,
    chance: (spot) => smooth(spot.patch * 0.5 + spot.tuft * 0.5, 0.32, 0.5),
  },
  {
    name: 'rust-mat',
    page: null,
    form: small.sedum,
    size: [0.3, 1.1],
    girth: [0.9, 1.4],
    tints: [0xe0a050, 0xa83c34],
    stance: 'ground',
    drifts: true,
    tries: 60,
    cluster: [6, 1.9],
    clear: 0,
    near: 10,
    reach: 58,
    most: 1500,
    chance: (spot) =>
      smooth(spot.y, 1.4, 2.6) *
      smooth(spot.up, 0.5, 0.75) *
      smooth(1 - spot.patch * 0.5 - spot.tuft * 0.5, 0.45, 0.6),
  },
];

/** Where no daylight comes, whatever stands still makes a light of its own or eats what does. */
const abyss: readonly Kind[] = [
  {
    name: 'candle',
    form: far.candle,
    size: [1.2, 8],
    girth: [0.8, 1.2],
    tints: [0xffffff, 0xb8fff0],
    glow: 0xb6e79a,
    tries: 7,
    cluster: [4, 3],
    clear: 1,
    tall: true,
    halo: 0.24,
    shell: { from: 2.5, foot: true, cuts: 6 },
    near: 34,
    reach: 130,
    most: 340,
    chance: (spot) =>
      0.7 *
      deep(spot, 52) *
      smooth(spot.up, 0.6, 0.8) *
      smooth(spot.broad * 0.5 + spot.patch * 0.5, 0.46, 0.62),
  },
  {
    name: 'candelabra',
    form: far.candelabra,
    size: [1, 6.5],
    girth: [0.9, 1.4],
    tints: [0xffffff, 0xe0a8ff],
    glow: 0x7fe0d8,
    tries: 6,
    cluster: [3, 3.4],
    clear: 1.6,
    tall: true,
    solid: { half: [0.05, 0.42, 0.05], from: 2.4 },
    shell: { from: 1.6, foot: true, cuts: 3 },
    near: 32,
    reach: 120,
    most: 260,
    chance: (spot) =>
      0.65 *
      deep(spot, 44) *
      smooth(spot.up, 0.5, 0.72) *
      smooth(1 - spot.broad * 0.5 - spot.tuft * 0.5, 0.46, 0.62),
  },
  {
    name: 'vase',
    form: far.vase,
    size: [0.4, 2.8],
    girth: [0.85, 1.25],
    tints: [0xffffff, 0xffd8b0],
    glow: 0xffd890,
    tries: 10,
    cluster: [4, 1.8],
    clear: 0.9,
    halo: 0.5,
    shell: { from: 0.9, pieces: 3 },
    near: 22,
    reach: 90,
    most: 480,
    chance: (spot) =>
      0.8 *
      deep(spot, 60) *
      smooth(spot.up, 0.55, 0.78) *
      smooth(spot.patch * 0.6 + spot.tuft * 0.4, 0.5, 0.65),
  },
  {
    name: 'deep-starlet',
    page: null,
    form: sea.starlet,
    size: [0.16, 0.6],
    girth: [1, 1.5],
    tints: [0xffffff, 0x90e0ff],
    glow: 0x9fe8c0,
    drifts: true,
    tries: 44,
    cluster: [6, 1.6],
    clear: 0.2,
    halo: 0.6,
    near: 14,
    reach: 64,
    most: 1700,
    chance: (spot) =>
      deep(spot, 46) *
      smooth(spot.up, 0.4, 0.66) *
      smooth(spot.tuft * 0.55 + spot.broad * 0.45, 0.48, 0.62),
  },
  {
    name: 'deep-swag',
    form: small.swag,
    size: [0.8, 4.4],
    girth: [0.8, 1.2],
    tints: [0x70a8b0, 0x9070b0],
    glow: 0x86f0d0,
    stance: 'wall',
    tries: 34,
    cluster: [8, 3.4],
    stands: true,
    perch: (jut) => smooth(jut, 0.06, 0.4),
    climb: 190,
    clear: 0.2,
    near: 22,
    reach: 96,
    most: 900,
    chance: (spot) => smooth(spot.patch * 0.5 + spot.tuft * 0.5, 0.36, 0.52),
  },
  {
    name: 'deep-fan',
    form: sea.seaFan,
    size: [1.2, 5.6],
    girth: [0.9, 1.3],
    tints: [0xff9ab0, 0xa088e0],
    glow: 0xff9c80,
    across: true,
    tries: 8,
    cluster: [3, 2.6],
    clear: 0.9,
    tall: true,
    near: 26,
    reach: 96,
    most: 320,
    chance: (spot) =>
      0.7 *
      deep(spot, 34, 210) *
      smooth(spot.up, 0.3, 0.6) *
      smooth(1 - spot.patch * 0.6 - spot.tuft * 0.4, 0.46, 0.6),
  },
  {
    name: 'deep-feathers',
    form: reef.feathers,
    size: [0.4, 1.9],
    girth: [0.9, 1.4],
    tints: [0xffffff, 0xff8060],
    glow: 0xff8a60,
    folds: 'shy',
    tries: 12,
    cluster: [5, 1.4],
    clear: 0.5,
    near: 16,
    reach: 62,
    most: 560,
    chance: (spot) =>
      deep(spot, 120) *
      smooth(spot.up, 0.5, 0.74) *
      smooth(spot.broad * 0.35 + spot.tuft * 0.65, 0.54, 0.68),
  },
];

/** Only under a roof, in the halls below the slopes. All the light that there is in them is theirs. */
const caves: readonly Kind[] = [
  {
    name: 'hall-beard',
    form: own.glassbeard,
    size: [2.2, 13],
    girth: [0.5, 0.95],
    tints: [0xffffff, 0x9fe6d2],
    glow: 0x9ff0e0,
    keeps: 0.5,
    stance: 'roof',
    tries: 22,
    cluster: [6, 3.2],
    clear: 0,
    near: 36,
    reach: 130,
    most: 420,
    stands: true,
    chance: ({ broad, patch }) => smooth(0.6 * broad + 0.4 * patch, 0.36, 0.5),
    perch: (jut) => smooth(jut, 0.3, 1.4),
  },
  {
    name: 'hall-rime',
    form: own.rimeshelf,
    size: [0.7, 3],
    girth: [0.9, 1.4],
    tints: [0xffffff, 0xffc9a0],
    glow: 0xffd9a0,
    keeps: 0.35,
    stance: 'wall',
    tries: 40,
    cluster: [9, 3.6],
    climb: 26,
    clear: 0,
    shell: { from: 1.5, pieces: 5 },
    near: 20,
    reach: 90,
    most: 520,
    stands: true,
    chance: ({ broad, patch }) => smooth(1 - 0.6 * broad - 0.4 * patch, 0.44, 0.58),
    perch: (jut) => smooth(jut, 0.05, 0.4),
  },
];

/** Under the land it is always the same warm evening, and all of it has grown towards one light. */
const inner: readonly Kind[] = [
  {
    name: 'belltree',
    mirrored: true,
    form: far.belltree,
    size: [3, 13],
    girth: [0.85, 1.2],
    tints: [0xffffff, 0xe8e0b0],
    glow: 0xffdc8a,
    always: true,
    tries: 6,
    cluster: [3, 5],
    clear: 2.6,
    tall: true,
    solid: { half: [0.045, 0.32, 0.045], from: 0 },
    shade: 0.22,
    halo: 0.36,
    shell: { from: 0, foot: true, cuts: 5 },
    near: 44,
    reach: 300,
    most: 300,
    chance: (spot) =>
      0.62 *
      footing(spot, 2.6) *
      smooth(spot.open, 0.12, 0.3) *
      smooth(spot.broad * 0.6 + spot.tuft * 0.4, 0.46, 0.62),
  },
  {
    name: 'gilt',
    form: far.gilt,
    size: [0.35, 2],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xf0d090],
    glow: 0xffd070,
    always: true,
    faces: 'heart',
    tries: 22,
    cluster: [5, 1.7],
    clear: 0.6,
    shade: 0.6,
    near: 17,
    reach: 110,
    most: 1100,
    chance: (spot) =>
      footing(spot, 0.8) *
      smooth(rooting(spot), 0.06, 0.4) *
      smooth(spot.patch * 0.6 + spot.broad * 0.4, 0.45, 0.6),
  },
  {
    name: 'chorister',
    page: 'hollow_chorus_blooms',
    form: far.chorister,
    size: [0.3, 1.1],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xffe8b8],
    glow: 0xffe09a,
    always: true,
    folds: 'breath',
    faces: 'heart',
    tries: 34,
    cluster: [7, 1.4],
    clear: 0.2,
    halo: 0.8,
    near: 14,
    reach: 84,
    most: 1700,
    chance: (spot) =>
      footing(spot, 0.4) * smooth(1 - spot.tuft * 0.45 - spot.patch * 0.55, 0.45, 0.6),
  },
  {
    name: 'strings',
    form: far.strings,
    size: [5, 30],
    girth: [0.7, 1.1],
    tints: [0xffffff, 0xffe0a0],
    glow: 0xffe2a0,
    always: true,
    stance: 'roof',
    tries: 7,
    cluster: [3, 3.5],
    clear: 0,
    tall: true,
    near: 50,
    reach: 260,
    most: 420,
    chance: (spot) => smooth(spot.tuft * 0.5 + spot.broad * 0.5, 0.46, 0.62),
  },
  {
    name: 'hush',
    page: null,
    form: small.mane,
    soft: true,
    size: [0.14, 0.46],
    girth: [1, 1.6],
    tints: [0xb8c084, 0xe8cc7c],
    drifts: true,
    tries: 170,
    cluster: [7, 1.2],
    clear: 0,
    near: 9,
    reach: 52,
    most: 4600,
    chance: (spot) =>
      footing(spot, 0.4) *
      (spot.ground === 'rock' ? 0.3 : 1) *
      smooth(spot.broad * 0.45 + spot.patch * 0.55, 0.36, 0.5),
  },
  {
    name: 'inner-reed',
    page: null,
    form: land.reed,
    size: [0.8, 2.6],
    girth: [0.9, 1.3],
    tints: [0xf0e8b0, 0xb8c890],
    glow: 0xffe0a0,
    always: true,
    tries: 26,
    cluster: [6, 1.2],
    clear: 0.3,
    near: 15,
    reach: 90,
    most: 1000,
    chance: (spot) =>
      between(spot.y, -0.5, 1.1, 0.3) *
      smooth(spot.up, 0.7, 0.86) *
      smooth(spot.tuft * 0.5 + spot.patch * 0.5, 0.46, 0.6),
  },
  {
    name: 'inner-frills',
    page: null,
    form: small.frills,
    size: [0.2, 0.9],
    girth: [0.9, 1.4],
    tints: [0xffe8b8, 0xc8a888],
    glow: 0xffc880,
    always: true,
    tries: 26,
    cluster: [5, 1.2],
    clear: 0.2,
    near: 12,
    reach: 60,
    most: 900,
    chance: (spot) =>
      footing(spot, 0.6) *
      (0.25 + 0.75 * shade(spot)) *
      smooth(1 - spot.tuft * 0.6 - spot.broad * 0.4, 0.48, 0.62),
  },
];

export const farKinds: readonly Kind[] = [
  ...red.map((kind): Kind => ({ ...kind, home: ['the_fracture'] })),
  ...abyss.map((kind): Kind => ({
    ...kind,
    ...{ sea: true, deep: true, home: ['drowned_expanse', 'deep_halls'] },
  })),
  ...caves.map((kind): Kind => ({ ...kind, sea: true, deep: true, home: ['deep_halls'] })),
  ...inner.map((kind): Kind => ({ ...kind, home: ['the_hollow'] })),
];

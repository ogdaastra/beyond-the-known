import * as bold from './bold-forms';
import { grounds, stands } from './cover';
import { smooth } from './growth';
import { below, between, kept, rooting, shade, type Kind, type Spot } from './kind';
import * as reef from './reef-forms';
import * as small from './small-forms';

/** Flat enough to stand on, and out of the reach of the waves. */
const footing = ({ y, up }: Spot, from = 1.8) =>
  smooth(y, from, from + 1.4) * smooth(up, 0.74, 0.9);
/** Out in the open, where it can be seen from far off. */
const outside = ({ open }: Spot) => smooth(open, 0.5, 0.75);

/** Long grass, on whatever there is that is neither wet nor bare rock. */
const carpet = (spot: Spot) =>
  footing(spot) *
  outside(spot) *
  (1 - 0.9 * smooth(spot.damp, 0.6, 0.85)) *
  (spot.ground === 'rock' ? 0.4 : spot.ground === 'ash' ? 0.1 : 1) *
  stands.mane(spot.broad, spot.patch);

/** What gives each part of the land an outline that no other part has. */
const outlines: readonly Kind[] = [
  {
    name: 'bottle',
    mirrored: true,
    form: bold.bottle,
    size: [2.6, 7.4],
    girth: [0.85, 1.25],
    tints: [0xffffff, 0xe8b9a4],
    glow: 0xffe0a0,
    area: ['karst'],
    tries: 5,
    cluster: [2, 6],
    clear: 2.8,
    tall: true,
    solid: { half: [0.11, 0.4, 0.11], from: 0 },
    shade: 0.34,
    shell: { from: 0, foot: true, cuts: 5 },
    near: 40,
    reach: 300,
    most: 200,
    chance: (spot) =>
      0.62 *
      footing(spot, 3) *
      outside(spot) *
      smooth(1 - spot.broad * 0.5 - spot.tuft * 0.5, 0.4, 0.6),
  },
  {
    name: 'sail',
    mirrored: true,
    form: bold.sail,
    size: [0.9, 3.8],
    girth: [0.85, 1.15],
    tints: [0xffffff, 0xf2c46a],
    glow: 0xff8f6a,
    area: ['flats'],
    lee: true,
    drifts: true,
    tries: 20,
    cluster: [6, 3.6],
    clear: 1.2,
    tall: true,
    shade: 0.26,
    halo: 0.5,
    near: 30,
    reach: 260,
    most: 560,
    chance: (spot) =>
      0.8 *
      footing(spot) *
      outside(spot) *
      smooth(spot.broad * 0.55 + spot.patch * 0.45, 0.42, 0.58),
  },
  {
    name: 'wire',
    form: bold.wire,
    size: [0.4, 1.5],
    girth: [0.9, 1.4],
    tints: [0xffffff, 0xd8a8c8],
    glow: 0xff7a3c,
    area: ['flats', 'ridge', 'crest'],
    tries: 20,
    cluster: [4, 2],
    clear: 0.6,
    shade: 0.3,
    halo: 0.7,
    near: 16,
    reach: 80,
    most: 900,
    chance: (spot) =>
      footing(spot) * outside(spot) * smooth(1 - spot.patch * 0.6 - spot.tuft * 0.4, 0.42, 0.6),
  },
  {
    name: 'corkscrew',
    mirrored: true,
    form: bold.corkscrew,
    size: [3, 9.5],
    girth: [0.9, 1.35],
    tints: [0xffffff, 0xffb0a0],
    glow: 0xffcf80,
    area: ['fins', 'terrace', 'landing'],
    tries: 6,
    cluster: [3, 4],
    clear: 2.6,
    tall: true,
    solid: { half: [0.03, 0.45, 0.03], from: 0 },
    shade: 0.2,
    halo: 0.3,
    shell: { from: 0, foot: true, cuts: 7 },
    near: 38,
    reach: 280,
    most: 300,
    chance: (spot) =>
      0.6 *
      footing(spot, 5) *
      outside(spot) *
      // Tests and first homes stand round the landing itself.
      smooth(Math.hypot(spot.x - 16, spot.z - 84), 30, 38) *
      smooth(1 - spot.broad * 0.65 - spot.tuft * 0.35, 0.42, 0.6),
  },
  {
    name: 'flag',
    mirrored: true,
    form: bold.flag,
    size: [1.8, 5.2],
    girth: [0.9, 1.2],
    tints: [0xffffff, 0xf4c890],
    glow: 0xd8ffb0,
    area: ['hill', 'headland', 'ridge', 'strand', 'crest'],
    lee: true,
    tries: 6,
    cluster: [2, 4.4],
    clear: 2.4,
    tall: true,
    solid: { half: [0.04, 0.3, 0.04], from: 0 },
    shade: 0.3,
    shell: { from: 0, foot: true, cuts: 5 },
    near: 34,
    reach: 260,
    most: 260,
    chance: (spot) =>
      0.6 *
      footing(spot, 3) *
      smooth(spot.open, 0.7, 0.9) *
      (spot.ground === 'sand' ? 0.3 : 1) *
      smooth(spot.broad * 0.4 + spot.tuft * 0.6, 0.46, 0.64),
  },
  {
    name: 'pipes',
    mirrored: true,
    form: bold.pipes,
    size: [0.8, 3.6],
    girth: [0.8, 1.2],
    tints: [0xffffff, 0xffb8a8],
    glow: 0xc78cff,
    area: ['ridge', 'headland', 'landing', 'crest'],
    drifts: true,
    tries: 9,
    cluster: [3, 2.6],
    clear: 1.6,
    tall: true,
    solid: { half: [0.17, 0.3, 0.17], from: 1.3 },
    shade: 0.5,
    halo: 0.9,
    shell: { from: 1.2, pieces: 8, foot: true },
    near: 26,
    reach: 180,
    most: 340,
    chance: (spot) =>
      0.7 *
      footing(spot, 2.4) *
      outside(spot) *
      smooth(Math.hypot(spot.x - 16, spot.z - 84), 24, 32) *
      smooth(spot.patch * 0.6 + spot.tuft * 0.4, 0.52, 0.68),
  },
  {
    name: 'broadleaf',
    mirrored: true,
    form: bold.broadleaf,
    size: [1.1, 4.2],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xd8c0ff],
    glow: 0xb8ff9a,
    area: ['gorge', 'tarn', 'hollow', 'terrace', 'lee'],
    tries: 12,
    cluster: [4, 2.4],
    clear: 1.1,
    tall: true,
    under: true,
    shade: 0.5,
    near: 24,
    reach: 150,
    most: 420,
    chance: (spot) =>
      0.85 *
      footing(spot, 1) *
      smooth(spot.damp, 0.12, 0.42) *
      smooth(spot.open, 0.24, 0.5) *
      smooth(rooting(spot), 0.12, 0.6) *
      smooth(spot.patch * 0.5 + spot.tuft * 0.5, 0.42, 0.6),
  },
  {
    name: 'puff',
    form: bold.puff,
    size: [0.35, 1.5],
    girth: [0.9, 1.25],
    tints: [0xffffff, 0xffc0d0],
    glow: 0xffcf9a,
    area: ['tarn', 'terrace', 'gorge', 'karst', 'lee'],
    folds: 'breath',
    tries: 16,
    cluster: [5, 1.5],
    clear: 0.5,
    shade: 0.5,
    halo: 1.1,
    near: 16,
    reach: 90,
    most: 700,
    chance: (spot) =>
      footing(spot, 1.4) *
      smooth(rooting(spot), 0.1, 0.6) *
      smooth(kept(spot), 0.05, 0.4) *
      smooth(1 - spot.tuft * 0.5 - spot.patch * 0.5, 0.42, 0.6),
  },
  {
    name: 'log',
    form: bold.log,
    size: [0.5, 1.05],
    girth: [0.9, 1.25],
    tints: [0xffffff, 0xd8c0b0],
    glow: 0xffb070,
    area: ['terrace', 'tarn', 'gorge', 'fins'],
    stance: 'ground',
    tries: 2,
    clear: 1,
    solid: { half: [1.55, 0.3, 0.32], from: 0 },
    shade: 1.4,
    shell: { from: 0 },
    near: 24,
    reach: 90,
    most: 120,
    chance: (spot) =>
      0.4 *
      footing(spot) *
      smooth(spot.up, 0.94, 0.985) *
      outside(spot) *
      smooth(rooting(spot), 0.2, 0.7),
  },
];

/** What covers the ground between them. */
const carpets: readonly Kind[] = [
  {
    name: 'mane',
    page: null,
    form: small.mane,
    soft: true,
    size: [0.24, 0.74],
    girth: [0.9, 1.4],
    tints: [0xfff4dc, 0xf08a94],
    area: grounds.mane,
    lee: true,
    drifts: true,
    tries: 200,
    cluster: [7, 1.1],
    clear: 0,
    near: 9,
    reach: 52,
    most: 5200,
    chance: (spot) => carpet(spot),
  },
  {
    name: 'mist-mane',
    page: null,
    form: small.mane,
    soft: true,
    size: [0.2, 0.66],
    girth: [0.9, 1.4],
    tints: [0xb4e4d4, 0xb4a4e0],
    area: grounds.mist,
    lee: true,
    drifts: true,
    tries: 190,
    cluster: [7, 1.1],
    clear: 0,
    near: 9,
    reach: 52,
    most: 5200,
    chance: (spot) => carpet(spot) * (spot.ground === 'moss' ? 0.3 : 1),
  },
  {
    name: 'thatch',
    page: null,
    form: small.thatch,
    soft: true,
    size: [0.45, 1.3],
    girth: [0.9, 1.5],
    tints: [0xa8dcb4, 0xf0a47c],
    stance: 'hang',
    drifts: true,
    tries: 90,
    cluster: [6, 1.5],
    clear: 0,
    near: 11,
    reach: 64,
    most: 1800,
    chance: (spot) =>
      smooth(spot.y, 1.8, 3) *
      between(spot.up, 0.46, 0.9, 0.05) *
      smooth(spot.open, 0.3, 0.55) *
      (spot.ground === 'ash' || spot.ground === 'salt' ? 0.06 : spot.ground === 'sand' ? 0.4 : 1) *
      (1 - 0.8 * smooth(spot.damp, 0.75, 0.95)) *
      smooth(spot.patch * 0.55 + spot.tuft * 0.45, 0.4, 0.58),
  },
  {
    name: 'sprig',
    page: null,
    form: small.sprig,
    soft: true,
    size: [0.07, 0.2],
    girth: [3.2, 5.5],
    tints: [0x8fd0b8, 0xd890b8],
    drifts: true,
    tries: 110,
    cluster: [5, 1.5],
    clear: 0,
    near: 9,
    reach: 34,
    most: 2600,
    chance: (spot) =>
      smooth(spot.y, 1.5, 2.6) *
      smooth(spot.up, 0.7, 0.88) *
      smooth(spot.open, 0.3, 0.6) *
      (spot.ground === 'ash' ? 0.12 : spot.ground === 'rock' ? 0.5 : 1) *
      (1 - 0.9 * smooth(spot.damp, 0.75, 0.95)) *
      (0.12 + 0.88 * smooth(spot.tuft * 0.6 + (1 - spot.broad) * 0.4, 0.4, 0.6)),
  },
  {
    name: 'bloom',
    page: null,
    form: small.bloom,
    size: [0.22, 0.62],
    girth: [0.9, 1.35],
    tints: [0xff7ab4, 0xffc850],
    glow: 0xffb0c0,
    area: ['landing', 'terrace', 'tarn', 'hill', 'gorge', 'lee'],
    folds: 'dark',
    drifts: true,
    tries: 70,
    cluster: [8, 1.2],
    clear: 0.1,
    near: 10,
    reach: 60,
    most: 2600,
    chance: (spot) =>
      footing(spot) *
      outside(spot) *
      (spot.ground === 'rock' ? 0.35 : 1) *
      stands.bloom(spot.broad, spot.patch),
  },
  {
    name: 'bloom-pale',
    page: null,
    form: small.bloom,
    size: [0.18, 0.5],
    girth: [1, 1.5],
    tints: [0x8fa8ff, 0xffffff],
    glow: 0xa0b8ff,
    area: ['karst', 'headland', 'ridge', 'strand', 'fins', 'lee', 'crest'],
    folds: 'dark',
    drifts: true,
    tries: 60,
    cluster: [8, 1.1],
    clear: 0.1,
    near: 10,
    reach: 54,
    most: 2200,
    chance: (spot) =>
      footing(spot) *
      outside(spot) *
      (spot.ground === 'rock' ? 0.6 : 1) *
      smooth(1 - spot.broad * 0.3 - spot.patch * 0.3 - spot.tuft * 0.4, 0.5, 0.64),
  },
  {
    name: 'nightbell',
    form: small.nightbell,
    size: [0.35, 1],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xffb8e8],
    glow: 0x9fb4ff,
    area: ['gorge', 'fins', 'terrace', 'karst', 'tarn', 'hollow', 'landing', 'lee'],
    folds: 'day',
    tries: 22,
    cluster: [4, 1.2],
    clear: 0.3,
    shade: 0.4,
    halo: 1.8,
    near: 13,
    reach: 70,
    most: 800,
    chance: (spot) =>
      footing(spot) *
      smooth(spot.open, 0.2, 0.45) *
      smooth(rooting(spot), 0.08, 0.5) *
      smooth(spot.tuft * 0.7 + spot.broad * 0.3, 0.47, 0.64),
  },
  {
    name: 'rosette',
    page: null,
    form: small.rosette,
    size: [0.16, 0.7],
    girth: [0.9, 1.15],
    tints: [0xffffff, 0xffa8b8],
    glow: 0xffa890,
    area: ['karst', 'hill', 'headland', 'flats', 'landing', 'ridge', 'crest'],
    tries: 26,
    cluster: [5, 1.3],
    clear: 0.3,
    shade: 1.1,
    near: 10,
    reach: 52,
    most: 1000,
    chance: (spot) =>
      footing(spot) * outside(spot) * smooth(spot.tuft * 0.6 + (1 - spot.broad) * 0.4, 0.5, 0.68),
  },
  {
    name: 'sedum',
    page: null,
    form: small.sedum,
    size: [0.32, 0.95],
    girth: [0.9, 1.4],
    tints: [0xff8a84, 0xffd27c],
    stance: 'ground',
    drifts: true,
    tries: 60,
    cluster: [6, 1.9],
    clear: 0,
    near: 10,
    reach: 60,
    most: 1700,
    chance: (spot) =>
      smooth(spot.y, 1.8, 3) *
      smooth(spot.up, 0.55, 0.8) *
      outside(spot) *
      (spot.ground === 'rock' || spot.ground === 'gravel' ? 1 : spot.ground === 'moss' ? 0 : 0.3) *
      (1 - 0.8 * smooth(spot.damp, 0.3, 0.7)) *
      stands.sedum(spot.patch, spot.tuft),
  },
  {
    name: 'moss',
    page: null,
    form: small.moss,
    size: [0.3, 0.85],
    girth: [0.9, 1.4],
    tints: [0xffffff, 0xb8e0c0],
    glow: 0xffc070,
    stance: 'ground',
    under: true,
    tries: 54,
    cluster: [5, 1.5],
    clear: 0,
    near: 10,
    reach: 56,
    most: 1500,
    chance: (spot) =>
      smooth(spot.y, 0.9, 1.6) *
      smooth(spot.up, 0.4, 0.7) *
      smooth(spot.open, 0.08, 0.2) *
      (spot.ground === 'sand' || spot.ground === 'ash' ? 0 : 1) *
      Math.max(smooth(spot.damp, 0.2, 0.55), 0.8 * shade(spot)) *
      smooth(1 - spot.tuft * 0.5 - spot.patch * 0.5, 0.4, 0.58),
  },
  {
    name: 'cups',
    form: small.cups,
    size: [0.25, 0.95],
    girth: [0.85, 1.2],
    tints: [0xffffff, 0xd8a0d8],
    glow: 0x9ae8ff,
    area: ['karst', 'tarn', 'hollow', 'gorge'],
    tries: 26,
    cluster: [5, 0.9],
    clear: 0.3,
    shade: 0.5,
    halo: 0.7,
    near: 13,
    reach: 56,
    most: 700,
    chance: (spot) =>
      footing(spot, 1) *
      smooth(spot.open, 0.2, 0.4) *
      (spot.ground === 'moss' || spot.ground === 'soil' || spot.ground === 'mud' ? 1 : 0.12) *
      between(spot.damp, 0.23, 0.86, 0.12) *
      smooth(spot.tuft * 0.5 + (1 - spot.patch) * 0.5, 0.48, 0.64),
  },
  {
    name: 'runner',
    page: null,
    form: small.runner,
    size: [0.5, 1.4],
    girth: [1, 1.2],
    tints: [0xffffff, 0xffd0b8],
    glow: 0xff80c8,
    area: ['strand', 'beach', 'landing'],
    folds: 'dark',
    tries: 34,
    cluster: [4, 1.7],
    clear: 0,
    near: 12,
    reach: 60,
    most: 900,
    chance: (spot) =>
      smooth(spot.y, 1.5, 2.2) *
      smooth(spot.up, 0.8, 0.92) *
      outside(spot) *
      (spot.ground === 'sand' || spot.ground === 'gravel' ? 1 : 0.15) *
      smooth(spot.patch * 0.5 + spot.tuft * 0.5, 0.48, 0.64),
  },
  {
    name: 'litter',
    page: null,
    form: small.litter,
    size: [0.4, 0.8],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xffc0a0],
    area: ['terrace', 'gorge', 'fins', 'tarn', 'hollow'],
    stance: 'ground',
    tries: 34,
    cluster: [3, 1.4],
    clear: 0,
    near: 10,
    reach: 40,
    most: 700,
    chance: (spot) =>
      footing(spot) *
      smooth(rooting(spot), 0.2, 0.7) *
      smooth(spot.broad * 0.7 + 0.5 * kept(spot), 0.48, 0.76),
  },
  {
    name: 'lily',
    form: small.lily,
    size: [0.7, 1.7],
    girth: [1, 1],
    tints: [0xffffff, 0xe8d0ff],
    glow: 0xffb0e0,
    stance: 'afloat',
    folds: 'dark',
    tries: 30,
    cluster: [3, 2],
    clear: 0,
    near: 16,
    reach: 90,
    most: 200,
    chance: ({ patch, tuft }) => smooth(patch * 0.5 + tuft * 0.5, 0.42, 0.56),
  },
  {
    name: 'barnacles',
    page: null,
    form: small.barnacles,
    size: [0.3, 0.9],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xd0b8c8],
    stance: 'ground',
    tries: 60,
    cluster: [6, 1],
    clear: 0,
    near: 10,
    reach: 40,
    most: 900,
    chance: (spot) =>
      between(spot.y, -0.4, 1.2, 0.25) *
      (spot.ground === 'sand' || spot.ground === 'gravel' ? 0.06 : 1) *
      smooth(spot.tuft, 0.36, 0.56),
  },
  {
    name: 'wrack',
    page: null,
    form: small.wrack,
    size: [0.6, 1.5],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xd0a888],
    stance: 'ground',
    tries: 60,
    cluster: [3, 1.8],
    clear: 0,
    near: 13,
    reach: 54,
    most: 700,
    chance: (spot) =>
      between(spot.y, 0.75, 1.35, 0.14) *
      smooth(spot.up, 0.86, 0.95) *
      (spot.ground === 'sand' || spot.ground === 'gravel' ? 1 : 0.2) *
      smooth(spot.tuft, 0.3, 0.5),
  },
];

/** What has found a hold where there is no ground at all, or no sun. */
const holds: readonly Kind[] = [
  {
    name: 'swag',
    form: small.swag,
    size: [0.9, 4],
    girth: [0.9, 1.4],
    tints: [0xffffff, 0xffc0a8],
    glow: 0xffb870,
    stance: 'wall',
    drifts: true,
    under: true,
    tries: 60,
    // It hangs from ledges, where rain drips, and not out of the middle of a wall.
    stands: true,
    perch: (jut) => smooth(jut, 0.06, 0.4),
    cluster: [10, 3],
    clear: 0,
    near: 18,
    reach: 150,
    most: 1600,
    chance: (spot) =>
      smooth(spot.open, 0.12, 0.3) *
      (0.25 + 0.75 * smooth(kept(spot), 0.05, 0.5)) *
      Math.max(below(spot), shade(spot)) *
      smooth(spot.patch * 0.6 + spot.tuft * 0.4, 0.32, 0.52),
  },
  {
    name: 'curtain',
    form: small.curtain,
    size: [0.7, 4.6],
    girth: [0.5, 0.9],
    tints: [0xffffff, 0xffc8b0],
    glow: 0xd8ff9a,
    stance: 'roof',
    under: true,
    tries: 40,
    cluster: [5, 1],
    clear: 0,
    near: 18,
    reach: 70,
    most: 600,
    chance: (spot) => smooth(spot.open, 0.12, 0.3) * smooth(spot.tuft, 0.3, 0.52),
  },
  {
    name: 'roots',
    form: small.roots,
    size: [0.6, 3.4],
    girth: [0.5, 0.9],
    tints: [0xffffff, 0xffd0a8],
    glow: 0x8fe0ff,
    always: true,
    stance: 'roof',
    under: true,
    tries: 34,
    cluster: [5, 1.4],
    clear: 0,
    near: 15,
    reach: 50,
    most: 600,
    chance: (spot) =>
      (1 - smooth(spot.open, 0.3, 0.5)) *
      (0.2 + 0.8 * smooth(1 - spot.tuft * 0.6 - spot.patch * 0.4, 0.34, 0.54)),
  },
  {
    name: 'frills',
    page: null,
    form: small.frills,
    size: [0.18, 0.75],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xffa8d8],
    glow: 0x2f7a86,
    always: true,
    drifts: true,
    under: true,
    tries: 40,
    cluster: [5, 1],
    clear: 0.3,
    halo: 1.4,
    near: 13,
    reach: 46,
    most: 700,
    chance: (spot) =>
      smooth(spot.y, 0.4, 1) *
      smooth(spot.up, 0.5, 0.75) *
      (1 - smooth(spot.open, 0.28, 0.5)) *
      (0.35 + 0.65 * smooth(spot.damp, 0.1, 0.5)) *
      (0.1 + 0.9 * smooth(spot.patch * 0.5 + spot.tuft * 0.5, 0.38, 0.54)),
  },
];

/** And under the sea, where there was only sand and kelp. */
const reefs: readonly Kind[] = [
  {
    name: 'barrel',
    form: reef.barrel,
    size: [0.5, 2.3],
    girth: [0.85, 1.25],
    tints: [0xffffff, 0xb090ff],
    glow: 0xff8a70,
    tries: 9,
    cluster: [3, 2.6],
    clear: 1,
    tall: true,
    shade: 0.5,
    shell: { from: 0.75, pieces: 3 },
    near: 22,
    reach: 70,
    most: 260,
    chance: ({ y, up, open, broad, tuft }) =>
      0.7 *
      between(-y, 4, 44, 1.2) *
      smooth(up, 0.6, 0.8) *
      smooth(open, 0.4, 0.7) *
      smooth(broad * 0.4 + tuft * 0.6, 0.5, 0.66),
  },
  {
    name: 'feathers',
    form: reef.feathers,
    size: [0.24, 0.85],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xa8d8ff],
    glow: 0xff90b0,
    folds: 'shy',
    tries: 24,
    cluster: [4, 1.4],
    clear: 0.3,
    halo: 0.6,
    near: 14,
    reach: 46,
    most: 700,
    under: true,
    chance: ({ y, up, ground, patch, tuft }) =>
      between(-y, 1.6, 50, 0.4) *
      smooth(up, 0.35, 0.6) *
      (ground === 'sand' ? 0.25 : 1) *
      smooth(1 - patch * 0.5 - tuft * 0.5, 0.48, 0.62),
  },
  {
    name: 'quill',
    form: reef.quill,
    size: [0.4, 1.9],
    girth: [0.85, 1.2],
    tints: [0xffffff, 0xc0a0ff],
    glow: 0xffa06a,
    across: true,
    tries: 26,
    cluster: [6, 3],
    clear: 0.4,
    halo: 0.6,
    near: 16,
    reach: 60,
    most: 900,
    chance: ({ y, up, ground, broad, patch }) =>
      between(-y, 5, 80, 1) *
      smooth(up, 0.8, 0.92) *
      (ground === 'sand' || ground === 'mud' ? 1 : 0.1) *
      smooth(1 - broad * 0.5 - patch * 0.5, 0.46, 0.62),
  },
  {
    name: 'antlers',
    form: reef.antlers,
    size: [0.5, 2.1],
    girth: [1, 1.6],
    tints: [0xffffff, 0x9ad0ff],
    glow: 0xffc890,
    drifts: true,
    tries: 13,
    cluster: [4, 2.4],
    clear: 0.9,
    tall: true,
    shade: 0.7,
    shell: { from: 0.9, whole: 0.84 },
    near: 16,
    reach: 64,
    most: 420,
    chance: ({ y, up, ground, open, patch, broad }) =>
      between(-y, 2.6, 22, 0.5) *
      smooth(up, 0.5, 0.75) *
      smooth(open, 0.5, 0.75) *
      (ground === 'rock' ? 1 : 0.35) *
      smooth(patch * 0.6 + broad * 0.4, 0.5, 0.64),
  },
  {
    name: 'streamers',
    form: reef.streamers,
    size: [0.6, 2.4],
    girth: [0.8, 1.2],
    tints: [0xffffff, 0xffb060],
    glow: 0xff7060,
    tries: 24,
    cluster: [4, 1.4],
    clear: 0.5,
    near: 16,
    reach: 54,
    most: 800,
    chance: ({ y, up, ground, open, patch, tuft }) =>
      between(-y, 2.6, 18, 0.5) *
      smooth(up, 0.35, 0.6) *
      smooth(open, 0.4, 0.7) *
      (ground === 'sand' ? 0.3 : 1) *
      smooth(1 - patch * 0.5 - tuft * 0.5, 0.46, 0.6),
  },
  {
    name: 'necks',
    form: reef.necks,
    size: [0.28, 0.75],
    girth: [1.6, 2.6],
    tints: [0xffffff, 0xffc0a0],
    folds: 'shy',
    across: true,
    tries: 26,
    cluster: [4, 2.2],
    clear: 0.2,
    near: 16,
    reach: 48,
    most: 500,
    chance: ({ y, up, ground, open, tuft, broad }) =>
      between(-y, 3.4, 40, 0.6) *
      smooth(up, 0.86, 0.95) *
      smooth(open, 0.5, 0.75) *
      (ground === 'sand' ? 1 : 0) *
      smooth(tuft * 0.5 + broad * 0.5, 0.48, 0.64),
  },
  {
    // The same low beads as on dry rock, but here each of them is an animal.
    name: 'polyps',
    page: null,
    form: small.sedum,
    size: [0.3, 1],
    girth: [0.9, 1.3],
    tints: [0xc070e8, 0x60d0c8],
    glow: 0x70a8ff,
    stance: 'ground',
    drifts: true,
    tries: 40,
    cluster: [6, 1.8],
    clear: 0,
    near: 10,
    reach: 40,
    most: 900,
    chance: ({ y, up, ground, tuft, patch }) =>
      between(-y, 1.4, 34, 0.4) *
      smooth(up, 0.35, 0.6) *
      (ground === 'sand' ? 0.12 : 1) *
      smooth(tuft * 0.5 + patch * 0.5, 0.46, 0.6),
  },
];

export const character: readonly Kind[] = [
  ...outlines,
  ...carpets,
  ...holds,
  ...reefs.map((kind): Kind => ({ ...kind, sea: true })),
];

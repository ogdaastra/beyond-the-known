import { soundingMaterials } from './sounding';
import type { Spot } from './survey';

/** Look for `n` places within `r` metres of a point. `below` is under the roof of a cave. */
export type Zone = readonly [x: number, z: number, r: number, n: number, below?: number];

export interface Rule {
  /** How well a place suits it. Nothing at 0 or under. */
  readonly suits: (spot: Spot) => number;
  /** Metres between two of them. */
  readonly gap?: number;
  /** Metres that it keeps from everything else. Only what is large needs to say so. */
  readonly room?: number;
  readonly size?: readonly [least: number, most: number];
  /** Up to so many lie together, within this many metres of the largest of them. */
  readonly bunch?: readonly [count: number, spread: number];
  /** Where to look, in the order that the sites are numbered. */
  readonly zones: readonly Zone[];
  /** The same in the last three regions. A kind that the city has sites of cannot have any. */
  readonly beyond?: readonly Zone[];
  /** The same in the rooms under the trench. */
  readonly sounding?: readonly Zone[];
  /** Sites from this number on belong to the city, and stay where they are. */
  readonly city?: number;
}

/** 1 in the middle of a range, and 0 outside it. */
const within = (v: number, low: number, high: number, soft = 0) =>
  Math.max(0, Math.min(1, soft ? Math.min(v - low, high - v) / soft : +(v >= low && v <= high)));
const over = (v: number, from: number, to: number) =>
  Math.max(0, Math.min(1, (v - from) / (to - from)));
const under = (v: number, from: number, to: number) => 1 - over(v, from, to);
const level = ({ up }: Spot, least = 0.94) => over(up, least - 0.04, least + 0.03);
const loose = ({ kind }: Spot) => +(kind === 'sand' || kind === 'gravel');
const stony = ({ kind }: Spot) => +(kind === 'rock' || kind === 'gravel' || kind === 'cave');
const earthy = ({ kind }: Spot) => +(kind === 'soil' || kind === 'moss' || kind === 'mud');

/**
 * Where each material is found. Every rule says what the item's own description says, and the zones
 * give each part of the land something that is worth the walk.
 */
export const materials: Readonly<Record<string, Rule>> = {
  ...soundingMaterials,
  // ---- The shore. The first things anybody needs are all within a minute of the landing.
  dep_glass_sand: {
    suits: (s) => level(s) * over(s.open, 0.7, 0.9) * +(s.kind === 'sand') * over(s.y, 1.2, 3),
    zones: [
      [14, 60, 18, 5],
      [62, 6, 24, 4],
      [84, -58, 16, 1],
      [-150, 22, 40, 6],
      [-226, 24, 22, 2],
    ],
  },
  dep_iron_slate: {
    suits: (s) =>
      over(s.wall, 1.6, 4) * over(s.up, 0.72, 0.86) * +(s.y > 1) * under(s.drop, 1.5, 3),
    zones: [
      [18, 97, 26, 5],
      [84, 74, 18, 3],
      [-58, 100, 18, 3],
      [-150, 50, 36, 3],
      [-190, -4, 16, 2],
      [26, 252, 30, 3],
      [-300, 120, 24, 2],
      [-264, 334, 14, 1],
    ],
    beyond: [
      [-150, 470, 60, 3],
      [80, 470, 50, 2],
      [-420, 480, 50, 2],
      [-392, 30, 34, 2],
    ],
  },
  dep_copper_bloom: {
    suits: (s) => within(s.y, 0.25, 3.4, 0.5) * stony(s) * over(s.up, 0.55, 0.75),
    gap: 2.2,
    zones: [
      [-44, 52, 24, 4],
      [88, -78, 24, 3],
      [106, -52, 10, 2, 5],
      [-86, 14, 18, 3],
      [-128, -14, 22, 2],
      [-200, -24, 24, 3],
      [-342, 96, 26, 4],
    ],
    beyond: [
      [-186, 522, 30, 2],
      [90, 490, 40, 2],
      [-430, 390, 70, 2],
      [165, 295, 40, 2],
      [-398, 196, 40, 2],
    ],
  },
  dep_tide_salt: {
    suits: (s) => within(s.y, 0.5, 2.8, 0.4) * level(s) * over(s.open, 0.6, 0.85),
    zones: [
      [4, 40, 24, 4],
      [-66, 40, 26, 3],
      [-170, 6, 40, 3],
      [66, -80, 18, 1],
      [-252, 6, 18, 1],
    ],
  },
  dep_horn_fibre: {
    suits: (s) => level(s, 0.9) * earthy(s) * within(s.y, 3, 24, 2) * under(s.damp, 0.55, 0.9),
    zones: [
      [22, 84, 16, 3],
      [62, 70, 18, 3],
      [92, 44, 14, 2],
      [34, 150, 30, 3],
      [-30, 200, 24, 3],
      [-110, 280, 40, 3],
      [-136, 110, 34, 2],
      [-292, 220, 34, 2],
    ],
    beyond: [
      [165, 295, 34, 2],
      [-392, 30, 34, 2],
    ],
  },
  dep_amber_resin: {
    suits: (s) =>
      under(s.open, 0.62, 0.86) * over(s.up, 0.8, 0.92) * +(s.y > 2) * +(s.kind !== 'sand'),
    zones: [
      [14, 105, 14, 3, 15],
      [46, 104, 16, 2],
      [-103, 170, 8, 2, 14],
      [-312, 325, 30, 3],
      [8, 256, 10, 2, 24],
      [-110, 306, 14, 1],
      [-148, 216, 14, 2],
    ],
    beyond: [
      [-150, 500, 60, 2],
      [-210, 470, 50, 1],
    ],
  },
  dep_clear_spar: {
    suits: (s) =>
      over(s.open, 0.86, 0.96) * over(s.y, 14, 20) * over(s.up, 0.8, 0.92) * (0.3 + s.drop),
    zones: [
      [40, 122, 24, 3],
      [70, 196, 16, 1],
      [112, 108, 30, 2],
      [112, -20, 26, 2],
      [20, 310, 50, 3],
      [-320, 6, 44, 2],
      [-160, -66, 44, 2],
    ],
    beyond: [
      [-40, 410, 60, 2],
      [-350, 440, 60, 2],
      [110, 420, 50, 2],
      [80, 440, 50, 1],
    ],
  },

  // ---- Inland.
  dep_rust_clay: {
    suits: (s) => level(s, 0.97) * earthy(s) * over(s.damp, 0.2, 0.5) * over(s.y, 5, 9),
    zones: [
      [46, 176, 34, 5],
      [-34, 180, 24, 2],
      [-120, 250, 44, 3],
      [-170, 300, 50, 2],
      [-206, 184, 40, 2],
    ],
    beyond: [
      [-394, 200, 40, 2],
      [165, 295, 40, 1],
    ],
  },
  dep_grey_basalt: {
    suits: (s) =>
      over(s.up, 0.82, 0.92) * over(s.open, 0.6, 0.8) * (0.2 + under(s.wall, 4, 7) * s.wall),
    gap: 5,
    zones: [
      [32, 176, 15, 2],
      [64, 198, 14, 2],
      [-122, 198, 16, 2],
      [-212, -54, 14, 1],
      [-262, 264, 16, 2],
      [122, 182, 14, 1],
      [-12, 302, 15, 1],
    ],
  },
  dep_pale_tin: {
    suits: (s) => within(s.up, 0.5, 0.86, 0.1) * stony(s) * over(s.y, 4, 7) * +!s.roofed,
    gap: 5,
    zones: [
      [40, 118, 20, 2],
      [-60, 150, 26, 2],
      [92, 168, 18, 1],
      [-50, 316, 22, 2],
      [-280, 306, 34, 2],
      [-172, 152, 22, 1],
      [-338, 180, 26, 1],
    ],
    beyond: [
      [-300, 430, 60, 2],
      [90, 440, 50, 2],
      [-392, 30, 34, 1],
    ],
  },
  dep_storm_glass: {
    suits: (s) =>
      over(s.open, 0.9, 0.98) * over(s.y, 17, 24) * over(s.up, 0.84, 0.94) * under(s.wall, 1, 3),
    zones: [
      [114, 96, 26, 2],
      [112, -34, 22, 2],
      [30, 322, 42, 2],
      [-324, -6, 34, 2],
      [-312, 292, 34, 1],
      [-176, -76, 34, 1],
    ],
    beyond: [
      [-200, 410, 60, 2],
      [50, 420, 60, 1],
      [-350, 440, 50, 1],
      [-70, 440, 50, 1],
    ],
  },
  dep_cloud_moss: {
    suits: (s) =>
      under(s.sunny, -0.5, -0.08) *
      over(s.up, 0.62, 0.8) *
      over(s.y, 3, 6) *
      (0.3 + s.damp) *
      +(s.kind !== 'sand'),
    zones: [
      [22, 250, 40, 4],
      [-60, 130, 34, 3],
      [-104, 176, 12, 2, 18],
      [-174, 152, 24, 3, 17],
      [-312, 346, 24, 2],
      [-150, 226, 24, 2],
    ],
  },
  dep_dusk_oil: {
    suits: (s) =>
      within(s.open, 0.35, 0.86, 0.14) *
      level(s, 0.88) *
      under(s.damp, 0.45, 0.8) *
      over(s.y, 3, 5),
    zones: [
      [20, 100, 26, 3],
      [82, 96, 16, 2],
      [92, 150, 9, 2, 38],
      [-312, 325, 32, 2],
      [-300, 150, 34, 3],
      [-228, 134, 34, 4],
    ],
  },
  dep_rain_nectar: {
    suits: (s) => level(s, 0.88) * earthy(s) * over(s.damp, 0.35, 0.65) * over(s.y, 3, 6),
    zones: [
      [-32, 212, 26, 2],
      [-150, 236, 26, 2],
      [-120, 280, 44, 3],
      [50, 226, 34, 1],
      [-62, 130, 26, 2],
    ],
    city: 10,
  },

  // ---- The sea, from the surf down.
  dep_charge_spar: {
    suits: (s) =>
      within(s.y, -14, -3, 1.5) *
      (0.25 + stony(s)) *
      over(s.up, 0.55, 0.8) *
      (0.4 + over(s.wall, 1, 3)),
    zones: [
      [8, -76, 18, 2],
      [-52, -34, 16, 3],
      [-72, -92, 14, 2],
      [-92, -40, 24, 2],
      [-210, -92, 34, 2],
      [-20, -186, 34, 3],
      [48, -196, 30, 2],
    ],
    beyond: [
      [-100, 470, 40, 2],
      [60, 590, 60, 2],
      [500, 560, 60, 2],
      [430, -380, 60, 2],
    ],
  },
  dep_glow_gel: {
    suits: (s) => within(s.y, -9.5, -2.8, 1) * over(s.up, 0.8, 0.92),
    zones: [
      [-16, 14, 28, 5],
      [26, -50, 26, 3],
      [-108, -8, 24, 2],
      [-236, -22, 22, 2],
      [-203, 72, 12, 2],
      [16, -146, 36, 4],
      [96, -196, 26, 2],
    ],
  },
  dep_shell_chalk: {
    suits: (s) => within(s.y, -4.4, -1.1, 0.7) * level(s, 0.92) * loose(s),
    zones: [
      [2, 34, 22, 5],
      [30, -14, 28, 4],
      [-62, 12, 26, 3],
      [-238, -8, 20, 2],
      [66, -108, 24, 3],
    ],
  },
  dep_ribbon_weed: {
    suits: (s) => within(s.y, -8.5, -2.4, 1) * level(s, 0.9) * +(s.kind === 'sand'),
    gap: 1.8,
    zones: [
      [6, 16, 26, 5],
      [18, -34, 28, 4],
      [-64, -8, 28, 4],
      [-240, -26, 20, 3],
      [48, -128, 34, 4],
    ],
  },
  dep_black_nodule: {
    suits: (s) => within(s.y, -30, -13, 2) * level(s, 0.88) * under(s.wall, 2, 4),
    zones: [
      [-20, -96, 40, 5],
      [-30, -134, 36, 3],
      [-300, -96, 44, 2],
      [-60, -216, 40, 3],
      [20, -226, 40, 4],
    ],
    beyond: [
      [-40, 720, 60, 2],
      [-560, 600, 70, 2],
      [620, -320, 70, 2],
      [-540, -160, 70, 2],
      [300, -400, 70, 2],
    ],
  },
  // Two fields of warm water, one in the bay and one out on the shelf, and a vent by itself.
  dep_vent_sulphur: {
    suits: (s) => within(s.y, -26, -8, 2) * over(s.up, 0.8, 0.9),
    gap: 4,
    zones: [
      [2, -56, 15, 4],
      [-90, -196, 18, 4],
      [40, -224, 16, 2],
    ],
    beyond: [[-560, 140, 50, 2]],
  },
  dep_weightstone: {
    suits: (s) => within(s.y, -56, -23, 2) * over(s.up, 0.8, 0.92),
    zones: [
      [-56, -232, 34, 5],
      [-152, -207, 13, 1],
      [-190, -226, 40, 4],
      [-30, -212, 16, 2],
      [-300, -200, 34, 2],
    ],
    beyond: [
      [500, -520, 80, 3],
      [-600, 650, 80, 2],
      [-600, -500, 80, 3],
      [720, 420, 70, 2],
    ],
  },
  dep_sponge_glass: {
    suits: (s) =>
      within(s.y, -25, -10, 2) * over(s.up, 0.72, 0.88) * (0.4 + under(s.open, 0.6, 0.95)),
    zones: [
      [-46, -88, 18, 3],
      [8, -80, 18, 2],
      [-96, -76, 24, 2],
      [-120, -172, 24, 3],
      [-250, -160, 34, 2],
      [44, -206, 24, 3],
    ],
    beyond: [
      [110, 690, 60, 2],
      [540, 520, 60, 2],
      [600, -300, 70, 2],
      [-480, -140, 60, 2],
    ],
  },
  dep_tide_pearl: {
    suits: (s) => within(s.y, -14, -4.4, 1.5) * level(s, 0.9) * +(s.kind === 'sand'),
    gap: 5,
    zones: [
      [-20, -14, 28, 3],
      [20, -70, 24, 2],
      [-250, -190, 16, 3],
      [-100, -24, 24, 2],
      [70, -160, 34, 4],
    ],
    beyond: [
      [-230, 560, 50, 1],
      [450, -340, 70, 2],
    ],
  },
  dep_ember_glass: {
    suits: (s) => within(s.y, -28, -9, 2) * over(s.up, 0.84, 0.94),
    gap: 7,
    zones: [
      [2, -56, 13, 3],
      [-90, -196, 16, 4],
      [40, -224, 14, 1],
    ],
  },
  dep_ring_stone: {
    suits: (s) => within(s.y, -36, -9, 2) * level(s, 0.9) * over(s.open, 0.4, 0.8),
    gap: 12,
    zones: [
      [0, -204, 40, 4],
      [-216, -196, 16, 2],
    ],
  },
  dep_old_alloy: {
    suits: (s) => +(s.y < -2) * over(s.up, 0.78, 0.9),
    gap: 6,
    zones: [
      [-33, -74, 10, 1],
      [-46, -88, 9, 1],
      [4, -186, 20, 2],
    ],
    city: 4,
  },

  // ---- The slopes under the edge of the shelf.
  dep_trench_iron: {
    suits: (s) => within(s.y, -92, -60, 4) * over(s.up, 0.8, 0.92),
    gap: 5,
    zones: [
      [-100, -290, 34, 3],
      [-20, -296, 34, 2],
      [50, -296, 34, 2],
    ],
    beyond: [
      [180, -600, 70, 2],
      [-280, -320, 50, 2],
      [330, 470, 60, 2],
      [-690, 210, 60, 2],
    ],
  },
  dep_fire_ice: {
    suits: (s) => within(s.y, -96, -58, 4) * over(s.up, 0.74, 0.88) * (0.3 + over(s.wall, 1.5, 4)),
    gap: 5,
    zones: [
      [-104, -286, 34, 3],
      [-160, -300, 34, 2],
      [10, -290, 34, 2],
    ],
    beyond: [
      [200, -620, 60, 2],
      [-580, -250, 50, 2],
      [-560, 300, 60, 2],
    ],
  },
  dep_abyss_floss: {
    suits: (s) => within(s.y, -84, -43, 3) * over(s.up, 0.6, 0.8) * (0.3 + over(s.drop, 1, 4)),
    zones: [
      [-30, -238, 26, 4],
      [-104, -290, 34, 4],
      [-60, -286, 30, 3],
      [40, -280, 34, 2],
    ],
    beyond: [
      [300, 470, 60, 2],
      [180, -640, 70, 2],
      [-620, 60, 60, 3],
      [-460, -470, 60, 2],
    ],
  },
  dep_citron_spar: {
    suits: (s) => within(s.y, -110, -66, 4) * over(s.up, 0.74, 0.88) * (0.3 + over(s.wall, 1, 4)),
    gap: 8,
    zones: [
      [-110, -312, 34, 3],
      [-20, -316, 34, 2],
      [60, -316, 34, 1],
    ],
    beyond: [
      [-600, -250, 40, 1],
      [-160, -640, 50, 1],
      [210, -610, 50, 1],
      [310, 640, 50, 1],
    ],
  },

  // ---- The bed under those, and the halls under that. Both kinds are as big as a room.
  dep_keel_iron: {
    suits: (s) =>
      within(s.y, -138, -58, 6) * level(s, 0.96) * under(s.wall, 1.5, 3) * under(s.drop, 1.5, 3),
    gap: 30,
    room: 6.5,
    size: [0.95, 1.2],
    zones: [
      [-300, -360, 34, 1],
      [-190, -440, 34, 1],
      [-404, -408, 34, 1],
      [176, -470, 34, 1],
      [-620, -196, 30, 1],
      [330, 640, 34, 1],
    ],
  },
  dep_night_glass: {
    suits: (s) => level(s, 0.96) * under(s.wall, 1.5, 3) * under(s.drop, 1.5, 3),
    gap: 26,
    room: 6.5,
    size: [0.95, 1.25],
    zones: [
      [-290, -402, 34, 1, -240],
      [-70, -396, 34, 1, -240],
      [122, -570, 38, 1, -250],
      [-548, -404, 28, 1, -208],
      [-578, 20, 34, 1, -196],
      [298, 690, 28, 1, -212],
    ],
  },

  // ---- The red country, the great trench, and the land under the land.
  dep_ember_ochre: {
    suits: (s) =>
      // At the foot of the red cliffs, and of those that the sea has closed over.
      Math.max(over(s.y, 3, 6), within(s.y, -26, -7, 2)) *
      over(s.wall, 1.4, 3.4) *
      over(s.up, 0.72, 0.86) *
      under(s.drop, 2, 4),
    gap: 6,
    zones: [],
    beyond: [
      [-130, 580, 40, 3],
      [-250, 430, 46, 3],
      [110, 580, 50, 3],
      [-350, 540, 50, 3],
      [530, 470, 50, 2],
      [470, 590, 60, 2],
      [-60, 650, 40, 1],
    ],
  },
  dep_tether_snarl: {
    suits: (s) => over(s.y, 8, 16) * level(s, 0.92) * over(s.open, 0.8, 0.94) * under(s.wall, 1, 3),
    gap: 7,
    zones: [],
    beyond: [
      [-80, 410, 50, 4],
      [100, 440, 50, 3],
      [-330, 460, 60, 3],
      [-20, 440, 50, 2],
      [-230, 440, 50, 2],
      [-150, 430, 40, 2],
    ],
  },
  // Under the rounds of the lamplines, where the cord has caught on something.
  dep_shed_bell: {
    suits: (s) => within(s.y, -118, -46, 6) * over(s.up, 0.74, 0.88) * (0.4 + over(s.wall, 0.3, 2)),
    gap: 11,
    zones: [],
    beyond: [
      [139, -345, 44, 4],
      [-535, -120, 44, 4],
      [-448, -391, 44, 4],
      [264, -570, 44, 4],
      [-602, 319, 40, 3],
      [246, 648, 46, 4],
    ],
  },
  dep_lamp_tallow: {
    suits: (s) => within(s.y, -330, -58, 6) * over(s.up, 0.8, 0.92),
    gap: 7,
    zones: [],
    beyond: [
      [-280, -312, 40, 3],
      [-60, -300, 50, 3],
      [170, -620, 60, 3],
      [330, 460, 40, 2],
      [-690, 220, 50, 2],
      [-200, -330, 50, 3],
      [70, -340, 50, 3],
      [-90, -400, 60, 4],
      // And in the caves under the shelf, for whoever has looked into them.
      [582, -86, 20, 2, -48],
      [-604, 618, 18, 2, -60],
      [326, -566, 16, 2, -56],
      [-618, -564, 17, 2, -58],
    ],
  },
  dep_fathom_stone: {
    suits: (s) => within(s.y, -330, -106, 6) * level(s, 0.93) * under(s.wall, 2, 5),
    gap: 9,
    zones: [],
    beyond: [
      [-290, -402, 34, 2, -240],
      [122, -566, 40, 2, -250],
      [-40, -460, 50, 3],
      [290, 612, 30, 2, -166],
      [-578, 20, 36, 2, -196],
      [-616, -292, 36, 2, -196],
      [150, -470, 50, 2],
      [-120, -430, 70, 4],
    ],
  },
  dep_heart_resin: {
    suits: (s) => within(s.y, -236, -190, 2) * over(s.up, 0.7, 0.86) * +s.roofed,
    gap: 9,
    zones: [],
    beyond: [
      [-200, 200, 50, 4, -96],
      [-60, 190, 50, 3, -96],
      [-40, 60, 50, 3, -96],
      [-240, 60, 50, 3, -96],
      [-130, 0, 60, 3, -96],
    ],
  },
};

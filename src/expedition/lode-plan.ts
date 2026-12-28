import type { ItemAmount } from '../contracts';

/** A lode is this many loads, each of this many pieces. */
export const LOADS = 20;
export const LOAD = 10;
/** Seconds of play until what is down there has settled within reach of a drill again. */
export const SETTLES = 10_800;
/** Metres from the middle to where the ground is whole again, and how high it bulges. */
export const LODE_WIDE = 3.4;
export const LODE_HIGH = 0.34;

/** One buried lode: too much of it for a pick, and too deep. */
export interface Lode {
  readonly key: string;
  readonly at: readonly [x: number, z: number];
  /** Items by share: the first is most of it. */
  readonly holds: readonly [most: string, rest: string];
  /** The stain that it has left in the ground over it, and the ground itself. */
  readonly stain: number;
  readonly ground: number;
}

/** They stand in the widest stretches where there is nothing but plants and animals. */
export const lodes: readonly Lode[] = [
  {
    key: 'lode_ash_shelf',
    at: [-236, 304],
    holds: ['itm_grey_basalt', 'itm_iron_slate'],
    stain: 0x4a4d57,
    ground: 0x6d6a6b,
  },
  {
    key: 'lode_far_soil',
    at: [-67, 343],
    holds: ['itm_iron_slate', 'itm_pale_tin'],
    stain: 0x8a4b33,
    ground: 0x8f7a5e,
  },
  {
    key: 'lode_ash_field',
    at: [-306, 213],
    holds: ['itm_grey_basalt', 'itm_copper_bloom'],
    stain: 0x4f8f7b,
    ground: 0x6f6b6c,
  },
  {
    key: 'lode_low_soil',
    at: [-268, 107],
    holds: ['itm_iron_slate', 'itm_indigo_slate'],
    stain: 0x4a5078,
    ground: 0x86745c,
  },
  {
    key: 'lode_east_soil',
    at: [55, 233],
    holds: ['itm_copper_bloom', 'itm_rust_clay'],
    stain: 0x4f9a80,
    ground: 0x917a5c,
  },
  {
    key: 'lode_gravel_reach',
    at: [-192, 35],
    holds: ['itm_glass_sand', 'itm_iron_slate'],
    stain: 0xd6c79c,
    ground: 0x8f8266,
  },
];

const lot = (key: string, n: number): number => {
  let seed = n * 374761393;
  for (let i = 0; i < key.length; i++) seed = Math.imul(seed ^ key.charCodeAt(i), 2654435761);
  seed ^= seed >>> 15;
  return ((seed >>> 0) % 1000) / 1000;
};
const ramp = (x: number, from: number, to: number) => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * How hard the rock is at a share of the way through one load. There is one band of it in most loads,
 * somewhere else in each, and it comes on slowly enough to be felt.
 */
export function hardness(key: string, load: number, done: number): number {
  if (lot(key, load * 3 + 1) < 0.25) return 0.1;
  const middle = 0.35 + 0.4 * lot(key, load * 3 + 2);
  const half = 0.14 + 0.08 * lot(key, load * 3 + 3);
  return 0.1 + 0.9 * (1 - ramp(Math.abs(done - middle), half * 0.6, half));
}

/** What comes out with one load. */
export function haul({ holds: [most, rest] }: Lode, load: number): readonly ItemAmount[] {
  // Three loads in four are mostly the one, and the fourth is mostly the other.
  const share = load % 4 === 3 ? 3 : 8;
  return [
    { item: most, count: share },
    { item: rest, count: LOAD - share },
  ];
}

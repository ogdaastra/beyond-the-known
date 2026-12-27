/**
 * What can take hold on a hull, by the names the plants have on the sea bed. Everything else there
 * needs sand to root in, hangs from a roof of rock, or is as large as the home itself.
 */
export interface Settler {
  /** Metres tall when it is grown, from the smallest to the largest. They stay smaller than on rock. */
  readonly size: readonly [number, number];
  /** Where it holds on: only where it can stand, only on a wall, or on both. */
  readonly on: 'top' | 'side' | 'both';
  /** The share of the whole time that has to pass before the first of them comes. */
  readonly after: number;
}

export const settlers: Readonly<Record<string, Settler>> = {
  // Thin and small ones first, that live on what drifts by.
  polyps: { size: [0.24, 0.62], on: 'both', after: 0 },
  starlet: { size: [0.12, 0.42], on: 'both', after: 0 },
  pearls: { size: [0.14, 0.55], on: 'both', after: 0.05 },
  feathers: { size: [0.18, 0.6], on: 'both', after: 0.05 },
  urchin: { size: [0.12, 0.3], on: 'top', after: 0.12 },
  anemone: { size: [0.18, 0.55], on: 'both', after: 0.12 },
  streamers: { size: [0.35, 1.3], on: 'both', after: 0.12 },
  tubes: { size: [0.3, 1.2], on: 'both', after: 0.2 },
  chimneys: { size: [0.25, 1], on: 'top', after: 0.25 },
  whip: { size: [0.5, 1.8], on: 'both', after: 0.25 },
  kelp: { size: [1.2, 3.4], on: 'top', after: 0.3 },
  // The slow ones that make the shape of a reef.
  'sea-fan': { size: [0.4, 1.5], on: 'both', after: 0.3 },
  harp: { size: [0.5, 1.7], on: 'top', after: 0.35 },
  antlers: { size: [0.4, 1.4], on: 'top', after: 0.35 },
  labyrinth: { size: [0.18, 0.8], on: 'top', after: 0.35 },
  tables: { size: [0.4, 1.3], on: 'top', after: 0.4 },
  barrel: { size: [0.35, 1.3], on: 'top', after: 0.45 },
  // Where no daylight comes.
  'deep-starlet': { size: [0.12, 0.45], on: 'both', after: 0 },
  underleaf: { size: [0.2, 0.8], on: 'both', after: 0 },
  oozefelt: { size: [0.07, 0.2], on: 'top', after: 0 },
  saltlip: { size: [0.14, 0.6], on: 'both', after: 0.05 },
  'deep-feathers': { size: [0.28, 1], on: 'both', after: 0.08 },
  oozeball: { size: [0.14, 0.6], on: 'top', after: 0.1 },
  clinker: { size: [0.2, 0.9], on: 'top', after: 0.15 },
  'deep-swag': { size: [0.5, 1.5], on: 'side', after: 0.18 },
  'hall-rime': { size: [0.4, 1.2], on: 'side', after: 0.18 },
  tinder: { size: [0.4, 1.4], on: 'side', after: 0.18 },
  rimeshelf: { size: [0.4, 1.3], on: 'side', after: 0.2 },
  gillshelf: { size: [0.4, 1.3], on: 'side', after: 0.2 },
  vase: { size: [0.3, 1.4], on: 'both', after: 0.25 },
  spillcup: { size: [0.4, 1.5], on: 'top', after: 0.3 },
  crozier: { size: [0.6, 2.2], on: 'top', after: 0.35 },
  kilnpipe: { size: [0.5, 2], on: 'top', after: 0.35 },
  candle: { size: [0.7, 2.6], on: 'top', after: 0.4 },
  boneflower: { size: [0.35, 1.4], on: 'top', after: 0.4 },
  'deep-fan': { size: [0.6, 2.2], on: 'both', after: 0.4 },
  candelabra: { size: [0.6, 2], on: 'top', after: 0.5 },
};

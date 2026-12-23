import { BODY } from './strider';

/** What tells one class of vehicle from another, for everybody who is not driving it. */
export interface CraftClass {
  /** It stands as the ground lies, on land or on the sea bed. Everything else floats. */
  readonly stands: boolean;
  /** How much film it wears, next to the roof of the Strider. */
  readonly film: number;
  /** What a blow damages. */
  readonly body: 'Hull' | 'Frame';
  /** How deep it goes, given in metres. */
  readonly depth: (metres: number) => string;
  /** How one is made, where that is done, and what else holds its drawings. */
  readonly make: 'Launch' | 'Put together';
  readonly where: string;
  readonly plates: string;
  /** Somebody on top of it: metres from its middle, and the heights over its origin. */
  readonly deck: readonly [across: number, low: number, high: number];
}

const rated = (metres: number) => `Rated for ${String(Math.round(metres))} metres of water`;
const manta: CraftClass = {
  stands: false,
  film: 0,
  body: 'Hull',
  depth: rated,
  make: 'Launch',
  where: 'It is put together in open water, from the shore or while swimming.',
  plates: 'Other equipment sleds carry the rest.',
  deck: [2.4, -0.1, 1.65],
};
const classes: Readonly<Record<string, CraftClass>> = {
  manta,
  strider: {
    stands: true,
    film: 1,
    body: 'Frame',
    depth: (metres) => `Wades ${metres.toFixed(1)} metres of water`,
    make: 'Put together',
    where: 'It is put together on open ground, wherever there is room for it to stand.',
    plates: 'Other scouts carry the rest.',
    deck: [2.7, 0.2, BODY.roof + 0.6],
  },
  atlas: {
    stands: true,
    film: 0.45,
    body: 'Frame',
    depth: rated,
    make: 'Put together',
    where: 'It is put together on flat, open ground, on land or on the sea bed.',
    plates: 'Other wrecks carry the rest.',
    deck: [1.9, 1.4, 4.7],
  },
};

export const craftClass = (craft: string): CraftClass => classes[craft] ?? manta;

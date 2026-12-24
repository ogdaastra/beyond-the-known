import { DECK } from './horizon-plan';
import { BODY } from './strider';

/** What tells one class of vehicle from another, for everybody who is not driving it. */
export interface CraftClass {
  /** It stands as the ground lies, on land or on the sea bed. Everything else floats. */
  readonly stands: boolean;
  /** Somebody can live in it. Its cell is fed by whoever looks after it, and not by the water. */
  readonly cabin: boolean;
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
  /**
   * Somebody on top of it: metres from its middle, the heights over its origin, and metres from
   * its middle along it when it is not as broad as it is long.
   */
  readonly deck: readonly [across: number, low: number, high: number, long?: number];
}

const rated = (metres: number) => `Rated for ${String(Math.round(metres))} metres of water`;
const manta: CraftClass = {
  stands: false,
  cabin: false,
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
    cabin: true,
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
    cabin: true,
    film: 0.45,
    body: 'Frame',
    depth: rated,
    make: 'Put together',
    where: 'It is put together on flat, open ground, on land or on the sea bed.',
    plates: 'Other wrecks carry the rest.',
    deck: [1.9, 1.4, 4.7],
  },
  horizon: {
    stands: false,
    cabin: true,
    film: 2.6,
    body: 'Hull',
    depth: rated,
    make: 'Launch',
    where: 'Its frame is put together in deep, open water, within sight of the shore.',
    plates: 'Other wrecks carry the rest.',
    deck: [4.6, DECK - 0.4, DECK + 1, 18],
  },
};

export const craftClass = (craft: string): CraftClass => classes[craft] ?? manta;

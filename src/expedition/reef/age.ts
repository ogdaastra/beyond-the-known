import type { Piece } from '../habitats';

/** Seconds until a hull that is new carries all that it ever will: twelve days there. */
export const WHOLE = 12 * 28 * 60;

/** From 0 for new to 1 for as grown over as it gets, and on from there. */
export const ageOf = ({ since }: Pick<Piece, 'since'>, hour: number): number =>
  since === undefined ? 0 : Math.max(0, (hour - since) / WHOLE);

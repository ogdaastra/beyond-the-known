import type { Box, Paint, Piece } from './shapes';

/** The charted land: tiles 128 m across, counted from the middle of the map. */
export const TILE = 128;

export interface Tile {
  readonly x: number;
  readonly z: number;
  readonly low: number;
  readonly high: number;
  /** Metres that its finest surface may stray, where nobody sees it clearly. */
  readonly loose?: number;
  /**
   * Lies below another tile, with rock all along the join except where a way leads through it. Its
   * top two layers are the lowest two of the tile above, so that both make the same surface there.
   */
  readonly under?: boolean;
}
export const nameOf = ({ x, z, under }: Pick<Tile, 'x' | 'z' | 'under'>) =>
  `${x},${z}${under ? ',under' : ''}`;

export interface Land {
  /** Tiles to make, and the lowest and highest rock that matters in each. */
  readonly tiles: readonly Tile[];
  /** Open ground, before anything is built on it or cut from it. */
  readonly height: (x: number, z: number) => number;
  /** How bare and broken the open ground is, 0 to 1, over what its slope already gives it. */
  readonly bare?: (x: number, z: number) => number;
  /** How far soft beds in the open cliffs are worn back here, 0 to 1. */
  readonly worn?: (x: number, z: number) => number;
  /** How rough bare open ground is, in metres in and out, given what it would be anywhere else. */
  readonly grain?: (x: number, y: number, z: number, usual: () => number) => number;
  /** Metres that they are worn back at a level, given what it would be anywhere else. */
  readonly hollow?: (x: number, y: number, z: number, usual: number) => number;
  readonly pieces: readonly Piece[];
  /** Where rock may hang in the air with nothing under it. */
  readonly adrift?: readonly Box[];
  /** Standing water, highest first where two lie over each other. */
  readonly water: readonly {
    readonly min: readonly [x: number, z: number];
    readonly max: readonly [x: number, z: number];
    readonly surfaceY: number;
    readonly current?: readonly [number, number, number];
  }[];
  /** What lies on the surface. The last that covers a point wins. */
  readonly cover: readonly Cover[];
}
export interface Cover {
  readonly paint: Paint;
  readonly box: Box;
  /** 0 to 1. */
  readonly at: (x: number, y: number, z: number) => number;
}

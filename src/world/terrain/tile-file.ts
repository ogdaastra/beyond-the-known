/**
 * One tile of the land as it is stored: a compressed mesh that is already cut into squares, each at
 * several levels of detail. The tool that makes the land writes it and the terrain worker reads it.
 */

/** Squares along each side of a tile. Each is drawn, and simplified, by itself. */
export const SQUARES = 4;
/** Metres that the land may stray from its true shape at each level of detail. */
export const STRAYS = [0.07, 0.25, 0.75, 2] as const;
/** Fractions of a metre that places are stored in, along and up. */
export const ALONG = 256;
export const UPWARD = 128;
/** Metres past the west and north edge of its tile that a corner may lie. */
export const OVERHANG = 32;

export interface TileHead {
  readonly version: 1;
  /** Height that stored heights count from. */
  readonly low: number;
  readonly corners: number;
  /** For each level of detail, how many indices each square has, in rows from the north-west. */
  readonly squares: readonly (readonly number[])[];
  /** Bytes in each stream: places, looks, and one list of indices for each level. */
  readonly streams: readonly number[];
}

/** Bytes for each corner in the two streams. */
export const PLACE_BYTES = 8;
export const LOOK_BYTES = 8;

/** What the ground is made of at a corner. */
export const KINDS = [
  'rock',
  'sand',
  'gravel',
  'soil',
  'moss',
  'salt',
  'ash',
  'mud',
  'cave',
] as const;
export type Kind = (typeof KINDS)[number];
/** How stony, how loose and how overgrown each kind looks, 0 to 1. */
export const SHOWN: Readonly<Record<Kind, readonly [number, number, number]>> = {
  rock: [0.35, 0, 0.7],
  sand: [0, 1, 0.45],
  gravel: [1, 0, 0.1],
  soil: [0.3, 0, 1],
  moss: [0.1, 0, 1],
  salt: [0, 0.2, 0],
  ash: [0.1, 0.9, 0],
  mud: [0, 0, 0.3],
  cave: [0.75, 0, 0],
};

/** A direction folded into two numbers from -1 to 1. */
export function fold(x: number, y: number, z: number): [number, number] {
  const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  const u = x / sum,
    v = z / sum;
  if (y >= 0) return [u, v];
  return [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
}
export function unfold(u: number, v: number, out: Float32Array, at: number): void {
  const y = 1 - Math.abs(u) - Math.abs(v);
  let x = u,
    z = v;
  if (y < 0) {
    x = (1 - Math.abs(v)) * (u < 0 ? -1 : 1);
    z = (1 - Math.abs(u)) * (v < 0 ? -1 : 1);
  }
  const length = Math.hypot(x, y, z) || 1;
  out[at] = x / length;
  out[at + 1] = y / length;
  out[at + 2] = z / length;
}

/** What this tile's own corner of the world is made of, ready to draw and to stand on. */
export interface TerrainTile {
  /** Metres from the north-west corner of the tile at sea level. */
  readonly positions: Float32Array<ArrayBuffer>;
  /** Directions, four bytes each with the last unused. */
  readonly normals: Int8Array<ArrayBuffer>;
  /** Colour in linear light, then how much of the open sky each corner can see. */
  readonly colours: Uint16Array<ArrayBuffer>;
  /** Kind of ground in the high half, and how damp it is in the low half. */
  readonly kinds: Uint8Array<ArrayBuffer>;
  /** For the eye: how stony, how loose, how damp and how overgrown each corner is. */
  readonly floors: Uint8Array<ArrayBuffer>;
  /** From the finest that was asked for: what each square is made of. Empty squares have none. */
  readonly levels: readonly {
    readonly stray: number;
    readonly squares: readonly Uint16Array<ArrayBuffer>[];
  }[];
  /** Middle and radius of each square. */
  readonly spheres: Float32Array<ArrayBuffer>;
  /** Every face at full detail, or null in the distance. */
  readonly solid: Uint32Array<ArrayBuffer> | null;
  /** The faces that somebody could stand on, by which of `BINS` squared columns they lie in. */
  readonly starts: Uint32Array<ArrayBuffer>;
  readonly faces: Uint32Array<ArrayBuffer>;
}
/** Columns are 2 m wide, and start this far outside the tile. */
export const BIN = 2;
export const BIN_RIM = 4;
export const BINS = 128 / BIN + 2 * BIN_RIM;

import type { Camera, Group, Matrix4, MeshLambertMaterial } from 'three';
import type { Vec3 } from './math';
import type { GroundSample } from './services';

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
  /** Worked out only once no more land is waited for. */
  readonly lows?: Promise<Lows>;
}

/**
 * Where a tile is rock all the way across a column, whatever caves there are. It has a rim of columns
 * for the faces that reach into the next tile.
 */
export interface Lows {
  /**
   * Four heights for each column, in rows from the north-west. All is rock under the first, and from
   * the second up to the third. No face of the tile is higher than the last.
   */
  readonly metres: Float32Array<ArrayBuffer>;
  /** Columns along each side of the tile, those past each edge of it, and metres across one. */
  readonly columns: number;
  readonly rim: number;
  readonly size: number;
}

/** Consecutive indices of a shape. */
export interface Run {
  readonly start: number;
  readonly count: number;
}
/**
 * One piece of a shape that is a single object in the scene, but whose pieces are each left out or
 * simplified by themselves. A geometry lists them in `userData.parts`. Its own draw range covers all
 * of the finest, so whoever does not know of them draws the whole shape.
 */
export interface Part {
  readonly center: Vec3;
  readonly radius: number;
  /** How far it reaches above and below its centre, which is less than the radius for a flat one. */
  readonly tall?: number;
  readonly finest: Run;
  /** From fine to coarse, and how far each strays from the real shape. */
  readonly simpler: readonly (Run & { readonly error: number })[];
}

/**
 * Says which parts of a shape walls hide from an eye, where `userData.sight` of the geometry holds
 * one. It is asked before each drawing, for the parts in their own order.
 */
export type InSight = (eye: Camera, matrixWorld: Matrix4) => (part: number) => boolean;

/** One tile of land as it stands in the scene. */
export interface LandTile {
  readonly chunk: { readonly x: number; readonly z: number };
  readonly tile: TerrainTile;
  /** Holds the squares. Whatever else belongs to this tile can hang from it. */
  readonly root: Group;
  /** The highest ground at a point of this tile, in world metres. Null in the distance. */
  readonly groundAt: (x: number, z: number) => Readonly<GroundSample> | null;
}
/** How the land looks. Without one it is plain grey. */
export interface LandSkin {
  readonly material: MeshLambertMaterial;
  /** Adds what lies on a tile, and returns how to take it away again. */
  dress?(land: LandTile): () => void;
}

import type { Group, MeshLambertMaterial } from 'three';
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
  readonly finest: Run;
  /** From fine to coarse, and how far each strays from the real shape. */
  readonly simpler: readonly (Run & { readonly error: number })[];
}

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

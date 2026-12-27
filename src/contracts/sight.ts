import type { Matrix4 } from 'three';
import type { Vec3 } from './math';

/** Something that both hands hold up to the eyes, to aim through a finder. */
export interface Sight {
  /** 0 while it hangs before the chest, and 1 where they look through it. */
  readonly lift: number;
  /** The middle of the finder, seen from the middle of the thing, and how far it is from the eyes. */
  readonly finder: Vec3;
  readonly far: number;
  /** Where each fist goes round it, the left one first, and from the middle of a grip to its skin. */
  readonly grips: readonly [Matrix4, Matrix4];
  readonly thick: number;
  /** How far the first finger has gone down, and how far the thumb has gone round with a lever. */
  readonly press: number;
  readonly wind: number;
}

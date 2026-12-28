import type { Material, Matrix4, Mesh, Object3D, Quaternion, SkinnedMesh } from 'three';
import type { Handles } from './ride';

/**
 * The first joints of the explorer as they are seen from outside. A trunk bends between the hips and
 * the chest, and a neck between that and the head. All of it is drawn in the frame of their eyes:
 * from the middle between those, facing -Z, with +Y up, in metres.
 */
export const [HIPS, WAIST, CHEST, NECK, HEAD] = [0, 1, 2, 3, 4] as const;
/** Where the head turns on the neck. */
export const NECK_AT = [0, -0.12, 0.085] as const;

/** What carries the skin of a neck at that height: the head down to -0.12, and the neck from -0.17. */
export function neckHold(y: number): readonly (readonly [bone: number, share: number])[] {
  const t = Math.min(1, Math.max(0, (-0.12 - y) / 0.05));
  const down = t * t * (3 - 2 * t);
  return [
    [HEAD, 1 - down],
    [NECK, down],
  ];
}

/** Somebody at the controls of a craft that is seen from outside, or adrift in the water. */
export interface Rider {
  readonly mesh: SkinnedMesh;
  /**
   * Puts them in the seat of `handles`, leaning from the hips to their left and forward, in
   * radians. They look the way of `gaze`, which is given in the world, or straight ahead. A hand
   * that is `open` is only where its grip is, and does not close round it.
   */
  sit(
    dt: number,
    handles: Handles,
    left: number,
    forward: number,
    gaze?: Quaternion | null,
    how?: {
      readonly afloat?: boolean;
      readonly still?: boolean;
      readonly open?: readonly [left: boolean, right: boolean];
    },
  ): void;
  /** Nobody is there, or nobody can see them. */
  leave(): void;
  dispose(): void;
}

/** Makes the explorer, for whatever they are seen in from outside, in whatever they wear. */
export type Cast = (into: Object3D, material: Material, plain?: boolean) => Rider;

/** The explorer on their own feet, as a mirror has them. */
export interface Likeness {
  readonly mesh: SkinnedMesh;
  /** What they have in their hand, and where that is in the world. */
  readonly held: readonly { readonly mesh: Mesh; readonly at: Matrix4 }[];
  /**
   * Every joint stands in the world after that, with their eyes where the camera is. A `bare` head
   * is left to whoever asks for it: then the skin ends in an open collar round the neck.
   */
  update(dt: number, bare: boolean): void;
  /** They have not been looked at for a while, and stand wherever they are now. */
  forget(): void;
  dispose(): void;
}

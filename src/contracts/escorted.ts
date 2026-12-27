import type { Quaternion, Vector3 } from 'three';

/** A hull with wings, as it is drawn in this frame, for small company that swims along with it. */
export interface Escorted {
  readonly id: number;
  /** Its middle, and how it lies. Its nose is along -Z. */
  readonly position: Vector3;
  readonly turn: Quaternion;
  /** Somebody is at the controls. */
  readonly flown: boolean;
  /** Its motors give all that they have. */
  readonly rushed: boolean;
  /** Where its wings are in waiting for a swell: 1 is all the way up. */
  readonly beat: number;
  /** How long somebody has had it, from 0 to 1. */
  readonly grown: number;
  /** How low and how high it reaches at a place in its own frame, or null beside it. */
  over(x: number, z: number): readonly [low: number, high: number] | null;
}

import type { Matrix4 } from 'three';
import type { Vec3 } from './math';

/**
 * How a hand uses something: a fingertip on a button, two fingers on a knob or a stalk, a fist round
 * a bar, an open palm, or a fingertip that knocks.
 */
export type GraspWay = 'press' | 'pinch' | 'grip' | 'lay' | 'tap';

/**
 * The very part of something that a hand goes to. The hand stays with it, so whatever moves when it
 * is used only has to move by itself.
 */
export interface Grasp {
  readonly way: GraspWay;
  /**
   * Where that part is in this frame, in the world. +Z comes out of it towards whoever uses it, and
   * +Y is up on it, or runs along the bar for a grip. False once it is gone.
   */
  readonly at: (out: Matrix4) => boolean;
  /** Seconds that the hand stays on it. */
  readonly holds?: number;
  /** From the middle of a bar to its skin, in metres. */
  readonly thick?: number;
  /** How far round the bar the hand comes from the side, in radians, where little room is behind it. */
  readonly hooks?: number;
  /** Radians that two fingers turn it meanwhile, clockwise as they see it. */
  readonly turns?: number;
  /** Metres that the hand draws back with it, and that it strokes along +Y. */
  readonly pulls?: number;
  readonly strokes?: number;
}

/**
 * The part of something that a hand goes to, for whoever looks at that point of it. It is null for what no
 * hand is sent to, and undefined for a hand that is only laid where they look.
 */
export type Grasping = (spot: Vec3, eye: Vec3) => Grasp | null | undefined;

/** Seconds from the key to the moment that the hand is there. What it does happens then. */
export const HAND_COMES = 0.26;

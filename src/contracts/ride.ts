import type { Vec3 } from './math';
import type { MovementMode } from './player';

/** How far up or down anybody can look, in radians. */
export const PITCH_LIMIT = Math.PI / 2 - 0.01;

/** Where a vehicle has put its pilot's head after one step. */
export interface Seat {
  readonly eye: Vec3;
  /** Where the pilot is looking, in radians: the same as before unless the seat turned them. */
  readonly yaw: number;
  readonly pitch: number;
  /** How far the head leans with the hull. */
  readonly roll: number;
  /** The air aboard is not being cleaned. */
  readonly stale: boolean;
  /** Metres of water over the pilot's eyes, when the cabin has flooded. */
  readonly under?: number;
  /** How they move, when they are on their feet in there. Left out for somebody who is seated. */
  readonly mode?: Extract<MovementMode, 'walking' | 'crouching' | 'airborne'> | undefined;
}

/** What the player's legs are being asked to do. A vehicle with a room to walk in needs to know. */
export interface Stride {
  /** Each from -1 to 1. */
  readonly forward: number;
  readonly right: number;
  /** Asked for within the last moment. */
  readonly jump: boolean;
  readonly crouch: boolean;
}

/** A vehicle, as the player's controls see it. It moves the player instead of their legs. */
export interface Ride {
  step(dt: number, yaw: number, pitch: number, stride: Stride): Seat;
}

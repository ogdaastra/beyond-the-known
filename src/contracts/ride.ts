import type { Object3D, Quaternion } from 'three';
import type { Grasp } from './grasp';
import type { Vec3 } from './math';
import type { MovementMode } from './player';
import type { InputAction } from './services';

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
  /**
   * How the seat itself lies, for a hull that can lie any way up. `yaw` and `pitch` are then from
   * straight ahead in that seat, both here and in the next step.
   */
  readonly mount?: Quaternion | undefined;
  /** The air aboard is not being cleaned. */
  readonly stale: boolean;
  /** Metres of water over the pilot's eyes, when the cabin has flooded. */
  readonly under?: number;
  /** How they move, when they are on their feet in there. Left out for somebody who is seated. */
  readonly mode?: Extract<MovementMode, 'walking' | 'crouching' | 'airborne'> | undefined;
}

/**
 * What somebody at the controls has their hands on, as it stands in the scene. All of it has to be
 * where it is drawn by the time that the explorer is.
 */
export interface Handles {
  /** Turns with the hull: -Z is ahead of whoever sits there, and +Y up. */
  readonly seat: Object3D;
  /**
   * The middle of what the left and the right hand close round, as short lengths of a rail: +Y runs
   * along it, and -Z is the far side, where the fingers go.
   */
  readonly grips: readonly [left: Object3D, right: Object3D];
  /** The middle of the sole of the left and the right foot, with the toes along -Z. */
  readonly soles: readonly [left: Object3D, right: Object3D];
  /** They are on their feet, as at the wheel of a ship. */
  readonly stands?: boolean;
  /**
   * It is only somewhere to sit. `seat` is then where the eyes are drawn from, and each grip is the
   * middle of an open palm, with the fingers along -Z and the palm down. Folded legs are crossed.
   */
  readonly rests?: 'chair' | 'folded';
  /** How hard each of them pulls at a trigger, from 0 to 1. */
  readonly triggers?: readonly [left: number, right: number];
  /** What works each key that is not for steering, for a hand that lets go for a moment. */
  readonly switches?: readonly (readonly [action: InputAction, at: Grasp])[];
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
  /** The mouse in this frame, in radians of the view. True if it flew the vehicle instead. */
  steer?(right: number, down: number): boolean;
}

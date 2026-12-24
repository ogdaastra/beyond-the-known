import { MathUtils } from 'three';
import type { Vec3 } from '../contracts';

/** How the eyes of somebody go who climbs into something. */
export interface StepIn {
  readonly eye: Vec3;
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
}

export const smooth = (t: number) => t * t * (3 - 2 * t);
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Metres that they stoop under the edge of a door, and radians that they look down at the step. */
const STOOPS = 0.24;
const DOWN = -0.3;

/**
 * From where they stand and look to a door. At `t` 1 it is dark, and they are nearly there. Their
 * eyes find the step first, then a foot goes up on it, and last they bow their head.
 */
export function stepIn(from: Vec3, door: Vec3, t: number, yaw: number, pitch: number): StepIn {
  const at = MathUtils.clamp(t, 0, 1);
  if (at === 0) return { eye: from, yaw, pitch, roll: 0 };
  const near = 0.78 * at ** 1.7;
  const stoop = smooth(MathUtils.clamp((at - 0.35) / 0.65, 0, 1));
  const [dx, dy, dz] = [door[0] - from[0], door[1] - from[1], door[2] - from[2]];
  const far = Math.hypot(dx, dz);
  const step = Math.sin(Math.PI * MathUtils.clamp((at - 0.2) / 0.6, 0, 1));
  // They turn a little on each step of the way, wherever they were looking.
  const turn = far > 0.3 ? wrap(Math.atan2(-dx, -dz) - yaw) * 0.12 * Math.sin(Math.PI * at) : 0;
  return {
    eye: [
      from[0] + dx * near,
      from[1] + dy * near + 0.04 * step - STOOPS * stoop,
      from[2] + dz * near,
    ],
    yaw: yaw + turn,
    pitch: pitch + (DOWN - pitch) * 0.09 * Math.sin(Math.PI * at),
    roll: 0.035 * step,
  };
}

/** Down into a seat that somebody has come to from above, and up with their eyes. */
export class SettleIn {
  private bowed = 0;

  /**
   * `t` goes from 0 to 1. The first number is how far their eyes are above the seat's. The second is
   * how far they look up since the last time that this was asked.
   */
  step(t: number): readonly [up: number, nod: number] {
    const left = 1 - smooth(MathUtils.clamp(t, 0, 1));
    // The seat gives a little under them, and then it carries them.
    const give = Math.sin(Math.PI * MathUtils.clamp((t - 0.55) / 0.45, 0, 1));
    const bowed = DOWN * left;
    const nod = bowed - this.bowed;
    this.bowed = bowed;
    return [0.2 * left - 0.018 * give, nod];
  }
}

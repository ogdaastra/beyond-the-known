import { Euler, Quaternion, Vector3 } from 'three';

import type { ColliderHandle, PhysicsService, SeaWaves, Vec3 } from '../contracts';
import { STILL_WATER } from '../core';
import { carried } from './bedrock';

const { atan2, cos, exp, hypot, max, min, sin } = Math;
const smooth = (value: number, from: number, to: number) => {
  const t = max(0, min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Metres in which the share of a wave that a hull goes up and down with falls to a third. */
const FADES = 7.5;
/** How far a hull lies over with the water under it. The rest is taken up by its weight. */
const GIVES = 0.85;
/** And for whoever asked for less movement. */
const STEADY = 0.35;
/** Metres from the middle of a hull to where the water carries its ends and its wings. */
const [ENDS, WINGS] = [2.2, 1.7];

/** How a hull lies on the sea: metres over calm water, and radians nose up and right side up. */
export interface Lying {
  rise: number;
  nod: number;
  list: number;
}

/** How much of a wave a hull goes up and down with whose middle is this far under calm water. */
export const rides = (depth: number): number =>
  exp(-max(0, depth) / FADES) * (1 - smooth(depth, 0.45 * STILL_WATER, STILL_WATER));

/**
 * What the waves do to a hull whose middle would be here in calm water. It is carried by the water
 * under its ends and wings, so a wave shorter than the hull does not throw it about. Where the bed
 * or a roof is known, it goes no further than to that.
 */
export function lieOn(
  waves: SeaWaves | undefined,
  [x, y, z]: Vec3,
  heading: number,
  still: boolean,
  out: Lying,
  physics?: PhysicsService,
): Lying {
  out.rise = out.nod = out.list = 0;
  const share = rides(-y);
  if (!waves?.height || !share) return out;
  const [s, c] = [sin(heading), cos(heading)];
  const over = (right: number, back: number) =>
    waves.at(x + right * c + back * s, z - right * s + back * c).rise;
  out.rise = share * waves.at(x, z).rise;
  if (physics) out.rise = carried(physics, [x, y, z], out.rise);
  const tilt = share * GIVES * (still ? STEADY : 1);
  out.nod = tilt * atan2(over(0, -ENDS) - over(0, ENDS), 2 * ENDS);
  out.list = tilt * atan2(over(WINGS, 0) - over(-WINGS, 0), 2 * WINGS);
  return out;
}

/** Somebody's body in the water or on their feet, in metres. */
const [ROUND, TALL] = [0.35, 1.7];
/** Metres that they may stand over a hull and still be on it, and metres a second to come clear. */
const [ON, FREED] = [0.14, 0.12];
/** Metres a second at which a hull washes off somebody that it has rolled against. */
const WASHED = 2.2;

interface Part {
  readonly handle: ColliderHandle;
  /** Its middle and half of its size, in the hull's frame. */
  readonly at: Vec3;
  readonly half: Vec3;
}

/** A hull that nobody steers, with the solid parts it has. It goes up and down with the sea. */
export class Moored {
  readonly parts: Part[] = [];
  private readonly at = new Vector3();
  private readonly turn = new Quaternion();
  private readonly was = { at: new Vector3(), turn: new Quaternion() };
  private readonly euler = new Euler(0, 0, 0, 'YXZ');
  private readonly lying: Lying = { rise: 0, nod: 0, list: 0 };
  private readonly local = new Vector3();
  private stirred = false;
  private physics: PhysicsService | undefined;

  /** Where its solid parts are from now on, without moving them. */
  place(position: Vec3, heading: number): void {
    this.at.set(...position);
    this.turn.setFromEuler(this.euler.set(0, heading, 0, 'YXZ'));
    this.stirred = false;
  }

  /** It has turned round by itself. Its solid parts follow in the next step. */
  stir(): void {
    this.stirred = true;
  }

  /** Where it lies with the sea as it is at this moment. */
  private look(waves: SeaWaves | undefined, position: Vec3, heading: number, still: boolean) {
    const { rise, nod, list } = lieOn(waves, position, heading, still, this.lying, this.physics);
    this.at.set(position[0], position[1] + rise, position[2]);
    this.turn.setFromEuler(this.euler.set(nod, heading, list, 'YXZ'));
  }

  /** Takes its solid parts along. Before that, `carry` says what it does to somebody. */
  settle(
    physics: PhysicsService,
    waves: SeaWaves | undefined,
    position: Vec3,
    heading: number,
    still: boolean,
  ): void {
    const rough = !!waves?.height;
    if (!this.parts.length || !physics.moveCollider || (!rough && !this.stirred)) return;
    this.stirred = rough;
    this.physics = physics;
    this.look(waves, position, heading, still);
    const { at, local, turn } = this;
    for (const part of this.parts) {
      local
        .set(...part.at)
        .applyQuaternion(turn)
        .add(at);
      physics.moveCollider(
        part.handle,
        [local.x, local.y, local.z],
        [turn.x, turn.y, turn.z, turn.w],
      );
    }
  }

  /**
   * How far it takes somebody in this step who stands on it, or whom it has rolled against, in
   * metres. False for anybody else.
   */
  carry(
    dt: number,
    waves: SeaWaves,
    position: Vec3,
    heading: number,
    still: boolean,
    feet: Vec3,
    out: [number, number, number],
  ): boolean {
    if (!this.stirred) return false;
    const { at, local, turn, was } = this;
    was.at.copy(at);
    was.turn.copy(turn);
    this.look(waves, position, heading, still);
    // Where they are on it as it lies now, and where that goes to.
    local
      .set(...feet)
      .sub(was.at)
      .applyQuaternion(was.turn.clone().invert());
    let [met, stands] = [false, false];
    for (const {
      at: [x, y, z],
      half,
    } of this.parts) {
      const [dx, dz] = [Math.abs(local.x - x) - half[0], Math.abs(local.z - z) - half[2]];
      const near = hypot(max(0, dx), max(0, dz)) < ROUND;
      const over = local.y - (y + half[1]);
      if (!near) continue;
      if (over > -2 * ON && over < ON) stands = true;
      else if (over < 0 && local.y + TALL > y - half[1]) met = true;
    }
    if (stands) {
      local.applyQuaternion(turn).add(at);
      out[0] = local.x - feet[0];
      out[1] = local.y - feet[1] + FREED * dt;
      out[2] = local.z - feet[2];
    } else if (met) {
      const [x, z] = [feet[0] - at.x, feet[2] - at.z];
      const far = max(0.05, hypot(x, z));
      out[0] = (x / far) * WASHED * dt;
      out[1] = 0;
      out[2] = (z / far) * WASHED * dt;
    }
    at.copy(was.at);
    turn.copy(was.turn);
    return stands || met;
  }
}

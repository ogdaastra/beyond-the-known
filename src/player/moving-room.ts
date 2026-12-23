import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import type { CharacterBody, ColliderHandle, GameServices, Vec3 } from '../contracts';
import { PITCH_LIMIT } from './player-save';
import type { Seat, Stride } from './ride';

/** One thing to bump into or to use, in the room's own frame. */
export interface Fixture {
  readonly at: Vec3;
  readonly half: Vec3;
  /** What it answers to, for somebody who looks at it. */
  readonly name?: string;
}

/** Where the room is and how it lies. */
export interface Frame {
  readonly position: Vector3;
  readonly turn: Quaternion;
}

type Physics = Pick<GameServices['physics'], 'addCollider' | 'removeCollider' | 'createCharacter'>;
type Triple = [number, number, number];

const STANDING = 1.8;
const STOOPED = 1.2;
const EYE = { standing: 1.62, stooped: 1.05 } as const;
const GRAVITY = 18;
const JUMP = 6;
const WALK = 3.1;
const STOOP = 1.65;
/** How much of the hull's lean the eyes follow. The rest is a neck doing its work. */
const NECK = 0.6;
/** Radians of lean between which the whole view starts to go over with the hull. */
const [EASY, STEEP] = [0.45, 1.2];
/** Where somebody in a seat looks first. */
const DASH = -0.15;
/** Seconds to get into a seat, or out of one. */
const SEATING = 0.5;
/**
 * A copy of the room's walls stands still up here, far above any land. Whoever walks about in the
 * room really walks here, so nothing that the vehicle does can put them through a wall.
 */
const ALOFT = 2400;

const Y = new Vector3(0, 1, 0);
const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * A room that moves, with somebody in it. They walk, jump, crouch, sit and use what is in there
 * exactly as they would in a room that stands still, and are carried along with it.
 */
export class MovingRoom {
  private readonly solids: ColliderHandle[] = [];
  private readonly body: CharacterBody;
  private readonly base: Vec3;
  private fall = 0;
  private stooped = false;
  private height: number = EYE.standing;
  private mode: 'walking' | 'crouching' | 'airborne' = 'walking';
  /** Where they look, against the room: what the mouse has done and nothing else. */
  private yaw = 0;
  private pitch = 0;
  /** What was handed back last time, so that only the mouse's part of it is taken in again. */
  private given: readonly [yaw: number, pitch: number] | null = null;
  private chair: Vec3 | null = null;
  private settling = 1;
  private readonly from = new Vector3();
  private readonly head = new Vector3();
  private readonly lean = new Quaternion();
  private readonly view = new Quaternion();
  private readonly flat = new Quaternion();
  private readonly spare = new Quaternion();
  private readonly gaze = new Euler(0, 0, 0, 'YXZ');
  private readonly out = new Vector3();

  constructor(
    private readonly physics: Physics,
    fixtures: readonly Fixture[],
    /** Rooms of vehicles that are both in use stand apart. */
    berth = 0,
  ) {
    this.base = [berth * 60, ALOFT, 0];
    const [bx, by, bz] = this.base;
    for (const { at, half, name } of fixtures)
      this.solids.push(
        physics.addCollider({
          group: 'static',
          position: [bx + at[0], by + at[1], bz + at[2]],
          shape: { kind: 'box', halfExtents: half },
          ...(name && { userData: name }),
        }),
      );
    this.body = physics.createCharacter({
      position: this.base,
      radius: 0.26,
      height: STANDING,
      stepHeight: 0.3,
      maxSlope: Math.PI / 4,
    });
  }

  /** On their feet here, facing this way: 0 is the front of the room. */
  stand(feet: Vec3, yaw = this.yaw): void {
    const [x, y, z] = this.base;
    this.body.teleport([x + feet[0], y + feet[1], z + feet[2]]);
    this.chair = null;
    this.settling = 1;
    this.fall = 0;
    this.look(yaw);
    this.settle();
  }
  /** Into a seat with their eyes here. At once, or as somebody would climb into it. */
  sit(eye: Vec3, at = false): void {
    this.from.copy(this.head);
    this.chair = eye;
    this.settling = at ? 1 : 0;
    this.look(at ? 0 : this.yaw);
    this.settle();
  }
  /** Out of the seat, to stand here. */
  rise(feet: Vec3): void {
    const eye = this.head.clone();
    this.stand(feet, this.yaw);
    this.from.copy(eye);
    this.settling = 0;
  }
  private look(yaw: number): void {
    this.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    this.given = null;
  }

  get seated(): boolean {
    return this.chair !== null;
  }
  /** Their feet in the room, for a save. */
  get feet(): Vec3 {
    const [x, y, z] = this.body.position;
    return [x - this.base[0], y - this.base[1], z - this.base[2]];
  }
  get facing(): number {
    return this.yaw;
  }
  /** Where the eyes are in the room that stands still. It moves only when they do. */
  get place(): Vec3 {
    const { x, y, z } = this.head;
    return [this.base[0] + x, this.base[1] + y, this.base[2] + z];
  }

  /** Turns a look into the world into one at the room that stands still, for whatever it meets. */
  aim(frame: Frame, origin: Triple, direction: Triple): void {
    const { out } = this;
    out.fromArray(direction).applyQuaternion(this.spare.copy(frame.turn).invert());
    out.toArray(direction);
    const { place } = this;
    for (const i of [0, 1, 2] as const) origin[i] = place[i];
  }

  /** One step of whoever is in here. The room has moved already. */
  step(dt: number, yaw: number, pitch: number, stride: Stride, frame: Frame, still: boolean) {
    // Only the mouse has touched these since they were handed out.
    if (this.given) {
      this.yaw += yaw - this.given[0];
      this.pitch += pitch - this.given[1];
    } else this.pitch = pitch;
    this.pitch = MathUtils.clamp(this.pitch, -PITCH_LIMIT, PITCH_LIMIT);
    this.settling = Math.min(1, this.settling + dt / SEATING);
    if (!this.chair) this.walk(dt, stride);
    else if (this.settling < 1) {
      // Sitting down turns somebody to the front, with the dashboard under their eyes.
      this.yaw -= Math.sin(this.yaw) * Math.min(1, 6 * dt);
      this.pitch += (DASH - this.pitch) * Math.min(1, 6 * dt);
    }
    this.settle();
    return this.show(dt, frame, still);
  }

  private walk(dt: number, { forward, right, jump, crouch }: Stride): void {
    const { body } = this;
    if (this.stooped !== crouch && (body.trySetHeight?.(crouch ? STOOPED : STANDING) ?? true))
      this.stooped = crouch;
    const pace = ((this.stooped ? STOOP : WALK) * dt) / (forward && right ? Math.SQRT2 : 1);
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    if (body.grounded && jump) this.fall = JUMP;
    this.fall = Math.max(-30, this.fall - GRAVITY * dt);
    const lift = this.fall * dt;
    const moved = body.move([
      (right * cos - forward * sin) * pace,
      lift,
      (-forward * cos - right * sin) * pace,
    ]);
    if (moved.grounded || (lift > 0 && moved.applied[1] < lift - 0.001)) this.fall = 0;
    this.mode = !moved.grounded ? 'airborne' : this.stooped ? 'crouching' : 'walking';
    const goal = this.stooped ? EYE.stooped : EYE.standing;
    this.height += MathUtils.clamp(goal - this.height, -4 * dt, 4 * dt);
  }

  private settle(): void {
    const { head } = this;
    if (this.chair) head.fromArray(this.chair);
    else {
      const [x, y, z] = this.feet;
      head.set(x, y + this.height, z);
    }
    if (this.settling < 1) head.lerpVectors(this.from, head, smooth(this.settling));
  }

  private show(dt: number, { position, turn }: Frame, still: boolean): Seat {
    // How the room lies, apart from which way it faces.
    const { out, flat, lean, view, spare, gaze } = this;
    out.set(0, 0, -1).applyQuaternion(turn);
    const heading = Math.atan2(-out.x, -out.z);
    flat.setFromAxisAngle(Y, heading);
    spare.copy(flat).invert().premultiply(turn);
    // The eyes ride out the jolts that the floor does not.
    lean.slerp(spare, this.given ? 1 - Math.exp(-9 * dt) : 1);
    const angle = 2 * Math.acos(Math.min(1, Math.abs(lean.w)));
    const steep = MathUtils.smoothstep(angle, EASY, STEEP);
    const share = (still ? 0 : NECK) * (1 - steep) + steep;
    view.identity().slerp(lean, share).multiply(flat);
    view.multiply(spare.setFromEuler(gaze.set(this.pitch, this.yaw, 0, 'YXZ')));
    gaze.setFromQuaternion(view, 'YXZ');
    const pitch = MathUtils.clamp(gaze.x, -PITCH_LIMIT, PITCH_LIMIT);
    this.given = [gaze.y, pitch];
    out.copy(this.head).applyQuaternion(turn).add(position);
    return {
      eye: [out.x, out.y, out.z],
      yaw: gaze.y,
      pitch,
      roll: gaze.z,
      stale: false,
      mode: this.chair ? undefined : this.mode,
    };
  }

  dispose(): void {
    for (const solid of this.solids.splice(0)) this.physics.removeCollider(solid);
    this.body.dispose();
  }
}

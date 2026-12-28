import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import {
  PITCH_LIMIT,
  type CharacterBody,
  type ColliderHandle,
  type GameServices,
  type Seat,
  type Stride,
  type Vec3,
} from '../contracts';
import { smooth } from './step-in';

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
/** Seconds to get into a seat, and out of one. */
const SEATING = 0.72;
const RISING = 0.6;
/** Seconds in which somebody who came in stands up straight, and how far they bow. In radians. */
const ARRIVING = 0.75;
const BOW = 0.1;
/**
 * A copy of the room's walls stands still up here, far above any land. Whoever walks about in the
 * room really walks here, so nothing that the vehicle does can put them through a wall.
 */
const ALOFT = 2400;

const Y = new Vector3(0, 1, 0);
const halted: Stride = { forward: 0, right: 0, jump: false, crouch: false };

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
  /** How far they are on their way from one place to another, from 0 to 1, and in how long. */
  private settling = 1;
  private taking = SEATING;
  /** Where somebody who is on their way out goes. */
  private goal: Vec3 | null = null;
  private bow = 0;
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
    this.chair = this.goal = null;
    this.settling = 1;
    this.fall = 0;
    this.look(yaw);
    this.settle();
  }
  /** The same, for somebody who has only just come in. `by` is where from, as seen from there. */
  arrive(feet: Vec3, yaw: number, by: Vec3): void {
    this.stand(feet, yaw);
    this.from.fromArray(by).applyAxisAngle(Y, yaw).add(this.head);
    this.begin(ARRIVING);
  }
  /** Out of here by way of this, in so many seconds. Nobody gets quite that far. */
  depart(to: Vec3, seconds: number): void {
    this.from.copy(this.head);
    this.goal = to;
    this.begin(seconds);
  }
  private begin(seconds: number): void {
    this.taking = seconds;
    this.settling = 0;
  }
  /** Into a seat with their eyes here. At once, or as somebody would climb into it. */
  sit(eye: Vec3, at = false): void {
    this.from.copy(this.head);
    this.chair = eye;
    this.begin(SEATING);
    if (at) this.settling = 1;
    this.look(at ? 0 : this.yaw);
    this.settle();
  }
  /** Out of the seat, to stand here. */
  rise(feet: Vec3): void {
    const eye = this.head.clone();
    this.stand(feet, this.yaw);
    this.from.copy(eye);
    this.begin(RISING);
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

  /** A point of the room that stands still, in the frame of the vehicle that this is the inside of. */
  within([x, y, z]: Vec3): Vec3 {
    return [x - this.base[0], y - this.base[1], z - this.base[2]];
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
    this.settling = Math.min(1, this.settling + dt / this.taking);
    if (this.goal) this.walk(dt, halted);
    else if (!this.chair) this.walk(dt, stride);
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
    const pace = ((this.stooped ? STOOP : WALK) * dt) / Math.max(1, Math.hypot(forward, right));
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
    const { goal, from, settling: t } = this;
    this.bow = 0;
    if (goal) {
      const far = 0.6 * smooth(t);
      head.copy(from).lerp(this.out.fromArray(goal), far);
      this.bow = BOW * far;
    } else if (t < 1) {
      // First across and then down into a seat. First up and then across, to get out of one.
      const down = head.y < from.y;
      const across = smooth(Math.min(1, down ? t / 0.82 : Math.max(0, t - 0.14) / 0.86));
      const over = smooth(Math.min(1, down ? Math.max(0, t - 0.2) / 0.8 : t / 0.84));
      head.set(
        MathUtils.lerp(from.x, head.x, across),
        MathUtils.lerp(from.y, head.y, over),
        MathUtils.lerp(from.z, head.z, across),
      );
      // Nobody sits down or gets up with a straight back.
      this.bow = 1.6 * BOW * Math.sin(Math.PI * t) ** 2;
    }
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
    view.multiply(
      spare.setFromEuler(gaze.set(this.pitch - (still ? 0 : this.bow), this.yaw, 0, 'YXZ')),
    );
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

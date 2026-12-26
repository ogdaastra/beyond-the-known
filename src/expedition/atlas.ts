import { Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../contracts';
import { away, going, type GroundKind, type Pose, type Strike, type Terrain } from './strider';

/** What the pilot is asking for on this step. */
export interface Pilot {
  /** Each from -1 to 1, seen from where the pilot looks. */
  readonly forward: number;
  readonly right: number;
  /** The jets, for as long as it is held. */
  readonly rise: boolean;
  /** Let the brake go: fall faster, or let go of a wall. */
  readonly drop: boolean;
  readonly fast: boolean;
  readonly quiet: boolean;
  /** Where the pilot looks. 0 is along -Z and positive turns left. Positive pitch looks up. */
  readonly yaw: number;
  readonly pitch: number;
  /** The point in the world that the right arm works on, and the one the left claw reaches for. */
  readonly work: Vec3 | null;
  readonly grasp: Vec3 | null;
}

/** What this suit can do once its modules are counted. */
export interface WalkerTraits {
  /** Metres of water that the sphere is built for. The legs do not care how deep it is. */
  readonly depth: number;
  /** Metres per second at a walk on level ground. It runs at 1.6 times that. */
  readonly speed: number;
  /** Charge used each second at that walk. */
  readonly drain: number;
  readonly noise: number;
  readonly wear: number;
  /** 1 is the sole it was built with. */
  readonly grip: number;
  /** How hard the jets push, next to the pair it was built with. */
  readonly thrust?: number;
}

/** Metres between its joints, with the soles at 0 while it stands easy. */
export const FRAME = {
  hip: 2.32,
  hips: 0.85,
  thigh: 1.15,
  shin: 1.15,
  /** From the sole up to the ankle, on to the ball of the foot, and back to the heel. */
  ankle: 0.44,
  ball: 0.46,
  heel: 0.42,
  shoulder: 3.42,
  shoulders: 1.55,
  upper: 1.15,
  fore: 1.2,
  /** From the wrist to the end of the claw, or of the cutter. */
  hand: 0.7,
} as const;
/** The pilot's eyes, in the suit's own frame. */
export const EYE = new Vector3(0, 3.3, -0.12);

export type Mode = 'kneel' | 'stand' | 'walk' | 'air' | 'sink' | 'climb' | 'haul' | 'float';
/** What an arm or a leg is busy with. */
export type Task =
  'stand' | 'swing' | 'hang' | 'hold' | 'reach' | 'work' | 'grasp' | 'brace' | 'spread';

/** One arm or leg, for whoever draws it and hears it. */
export interface Limb {
  /** -1 is on the left. */
  readonly side: -1 | 1;
  /** On the sole under the ankle, or the very end of the hand. In the world. */
  readonly at: Vector3;
  /** Where that was one step ago, for a picture between two steps. */
  readonly was: Vector3;
  /** Out of the ground or the wall under it. A foot in the air already faces what it will meet. */
  readonly normal: Vector3;
  /** Which way a hand points, from the wrist to its end. */
  readonly along: Vector3;
  /** Which way the toes point, as a heading. */
  yaw: number;
  /** Radians that the heel is up on the ball of the foot, or below 0 the toes on the heel. */
  pitch: number;
  /** 0 on the ground, and 1 at the top of its swing. */
  lift: number;
  /** Share of the whole weight that it carries. A blow can make that more than 1. */
  press: number;
  /** It stands on something, or holds it, and does not move. */
  down: boolean;
  task: Task;
  /** Radians that each toe bends up from the sole, inside to outside. */
  readonly toes: [number, number, number];
}

/** One foot coming down. */
export interface Footfall {
  readonly at: Vec3;
  /** 1 is a step at a walk. */
  readonly weight: number;
  readonly kind: GroundKind;
  readonly wet: boolean;
  /** Metres of water over the foot, or 0. */
  readonly water: number;
}

/** Why it will not go on. */
export type Edge = 'edge' | null;

const GRAVITY = 11;
/** Anything whose normal leans further over than this is a wall. Half way to a right angle and a bit. */
const STEEP = 0.64;
/** A top has to be a little flatter than that before it stands up on it. */
const TOP = 0.7;
/** Metres that a foot goes up or down in one step. */
const STEP_UP = 1.25;
/** Metres ahead at which a wall can be told from a slope. */
const SEES = 5;
const STEP_DOWN = 1.3;
const RUN = 1.6;
const QUIET = 0.5;
const ASTERN = 0.68;
/** What is left of its stride with a flat cell, on springs and the pilot's own legs, or lame. */
const LIMP = 0.36;
const LAME = 0.55;
const PUSH = 5.4;
const BRAKE = 6.4;
/** Radians per second that the whole body follows the pilot's look. */
const TURN = 2;
/** Metres that the pilot's head may stay behind the seat, whatever that does. */
const NECK = 0.09;
/** Hip height on one knee, radians that the heel behind it stands up, and seconds down and up. */
export const KNEELING = 1.36;
const HEEL_UP = 1.12;
const LOWER = 2.1;
const STAND = 1.6;
/** Metres of water over its hips at which it stops rising. The canopy then stands clear of the sea. */
const DRAUGHT = 0.2;
/** Seconds on one knee in which it may still shift its feet. */
const FIDGET = 2;
/** Metres per second through the water: down, down with the brake let go, and up. */
const SINK = 3;
const PLUNGE = 7;
const LIFT = 3.6;
const SWIM = 2.3;
/** And down with its tanks open, once the ballast is gone. */
const VENT = 1.5;
/** Metres from the edge of the chart at which one that has stopped there goes on again. */
const WARY = 7;
/** Metres per second off the ground with both legs behind it. */
const LEAP = 5;
/** Metres that its hips go down to reach the ground, and radians that a shoulder comes forward. */
const SQUAT = 0.86;
const ROUND = 0.52;
/** Seconds of jet that it may use in the open air before its feet are on the ground again. */
const RESERVE = 1.25;
/** Metres per second that it lands at with the brake on, that it takes on its legs, and unharmed. */
const SETDOWN = 4.6;
const HARD = 6.8;
const SOUND = 9;
/** Metres per second up a wall, and from the wall to the hips. */
const CLIMB = 1.05;
const CLOSE = 1.28;
const HOLDS = 1.5;
/** Metres that a rock may stand out over it before it is a roof. */
const JUT = 1.5;
/** Metres between the middles of both feet, across the way that it walks. */
const APART = 0.86;
/** Charge used each second by the air, the instruments and the light, and by both arms. */
const IDLE = 0.012;
/** How far a leg goes from the hip to the ankle before it is straight, and an arm to the wrist. */
const LEG = FRAME.thigh + FRAME.shin - 0.04;
const ARM = FRAME.upper + FRAME.fore - 0.06;

const DOWN: Vec3 = [0, -1, 0];
const UP: Vec3 = [0, 1, 0];
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x));
const mix = (from: number, to: number, t: number) => from + (to - from) * t;
const smooth = (x: number, from = 0, to = 1) => {
  const t = clamp((x - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const tuple = (v: Vector3): Vec3 => [v.x, v.y, v.z];

const [a, b, c, d] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [e, f] = [new Vector3(), new Vector3()];
const [q, r] = [new Quaternion(), new Quaternion()];

/** Moves a value like a weight on a spring. */
class Spring {
  value = 0;
  speed = 0;
  constructor(
    private readonly rate: number,
    private readonly damping: number,
  ) {}
  step(goal: number, dt: number): number {
    this.speed +=
      ((goal - this.value) * this.rate - 2 * this.damping * this.speed) * this.rate * dt;
    this.value += this.speed * dt;
    return this.value;
  }
  still(value = 0): void {
    this.value = value;
    this.speed = 0;
  }
}

/** An arm or a leg, and everything about it that nobody else needs to know. */
class Member implements Limb {
  readonly at = new Vector3();
  readonly was = new Vector3();
  readonly normal = new Vector3(0, 1, 0);
  readonly along = new Vector3(0, -1, 0);
  readonly toes: [number, number, number] = [0, 0, 0];
  yaw = 0;
  pitch = 0;
  lift = 0;
  press = 0;
  down = false;
  task: Task = 'hang';
  /** The step or the reach that it is in the middle of: from where, to where and how far along. */
  readonly from = new Vector3();
  readonly to = new Vector3();
  readonly goal = new Vector3();
  readonly facing = new Vector3(0, 1, 0);
  readonly left = new Vector3(0, 1, 0);
  turned = 0;
  heel = 0;
  time = 1;
  peak = 0.3;
  /** Nothing under where it wanted to go. */
  lost = false;
  /** While it hangs free: where it is and how it moves, seen from the body. */
  readonly own = new Vector3();
  readonly pace = new Vector3();
  constructor(readonly side: -1 | 1) {}
}

/** From the wall to its top, by its own hands. */
interface Haul {
  readonly from: Vector3;
  readonly over: Vector3;
  readonly to: Vector3;
  readonly seconds: number;
  readonly holds: readonly [Vector3, Vector3];
  readonly feet: readonly [Vector3, Vector3];
  time: number;
}

/** Somebody who asks for nothing. */
const easy: Pilot = {
  ...{ forward: 0, right: 0, rise: false, drop: false, fast: false, quiet: false },
  ...{ yaw: 0, pitch: 0, work: null, grasp: null },
};

/** Where the body would touch, from its middle at the hips: to the front, the sides and behind. */
const reaches = Array.from({ length: 8 }, (_, i) => {
  const angle = (i * Math.PI) / 4;
  const [x, z] = [Math.sin(angle), -Math.cos(angle)];
  return { x, z, metres: 1 / Math.hypot(x / 1.78, z / (z < 0 ? 1.28 : 1.2)) };
});

/**
 * The Atlas's motion: a very heavy body on two legs that are planted on real ground and stay
 * there until they are lifted. What the feet and the hands can reach decides where the body goes.
 * It knows nothing about scenery, input or saves.
 */
export class Atlas {
  readonly position = new Vector3();
  readonly turn = new Quaternion();
  readonly velocity = new Vector3();
  /** Its hips: where they are, and how they lie. The thighs hang from their two ends. */
  readonly hip = new Vector3();
  readonly pelvis = new Quaternion();
  /** Which way the body faces, and which way the legs do. */
  heading = 0;
  waist = 0;
  mode: Mode = 'stand';
  load = 0;
  noise = 0;
  harm = 0;
  knock = 0;
  asleep = false;
  halt: Edge = null;
  /** 0 is upright and 1 is down on one knee. */
  bow = 0;
  /** How hard the jets burn, from 0 to 1, whoever lit them. */
  jets = 0;
  /** What is left of the jump, from 0 to 1. */
  reserve = 1;
  /** How much of its sway and its tread it keeps from whoever sits in it: 0 is none, 1 is all. */
  calm = 0;
  readonly legs: readonly [Limb, Limb];
  readonly arms: readonly [Limb, Limb];
  footfalls: Footfall[] = [];

  private readonly feet: readonly [Member, Member] = [new Member(-1), new Member(1)];
  private readonly hands: readonly [Member, Member] = [new Member(-1), new Member(1)];
  /** On a wall: whose turn it is, whether that is a hand, and how far into the stride it comes. */
  private readonly turns: readonly (readonly [limb: Member, hand: boolean, after: number])[] = [
    [this.hands[1], true, 0],
    [this.feet[0], false, 0.14],
    [this.hands[0], true, 0.5],
    [this.feet[1], false, 0.64],
  ];
  /** The hips without their sway. */
  private readonly path = new Vector3();
  private readonly want = new Vector3();
  private readonly before = new Vector3();
  private readonly push = new Vector3();
  /** Kept from one step to the next only so that none has to be made anew. */
  private readonly route = new Vector3();
  private readonly spot = new Vector3();
  private readonly inward = new Vector3();
  private readonly upward = new Vector3();
  private readonly across = new Vector3();
  private turning = 0;
  private wound = 0;
  /** Through the two steps that make a stride, from 0 to 1. */
  private beat = 0;
  private stepping = false;
  private lastFoot = 0;
  private readonly lean = new Spring(6.4, 0.62);
  private readonly tilt = new Spring(6, 0.62);
  private readonly sway = new Spring(6.5, 0.8);
  private readonly drop = new Spring(9, 0.7);
  private readonly twist = new Spring(9, 0.75);
  private readonly look = new Spring(5, 0.9);
  private readonly head = [new Spring(7, 0.9), new Spring(9, 1), new Spring(7, 0.9)] as const;
  /** Seconds left on one knee after a hard landing, and before it takes hold of a wall again. */
  private stunned = 0;
  private shy = 0;
  private crouch = 0;
  /** How far it is down over its work, from 0 to 1, and how far round to bring one arm to it. */
  private bent = 0;
  private round = 0;
  private still = 0;
  /** Seconds since its knee touched the ground. */
  private knelt = 0;
  private pushed = 0;
  private charged = 0;
  private readonly wall = new Vector3(0, 0, 1);
  private haul: Haul | null = null;
  private buoyed = false;
  private wet = 0;
  private floor = 0;
  private age = 0;

  constructor(private readonly land: Terrain) {
    this.legs = this.feet;
    this.arms = this.hands;
  }

  /** Metres per second out of its front. Backwards is negative. */
  get pace(): number {
    return -this.velocity.x * Math.sin(this.heading) - this.velocity.z * Math.cos(this.heading);
  }
  get speed(): number {
    return this.velocity.length();
  }
  /** Metres of water over its hips. */
  get depth(): number {
    return this.wet;
  }
  /** It is on its way up and cannot stop until something is under its feet. */
  get climbing(): boolean {
    return this.mode === 'climb' || this.mode === 'haul';
  }
  /** Ballast is gone, and it will not stay down. */
  get light(): boolean {
    return this.buoyed;
  }

  /** The pilot's eye. Their head comes a moment behind whatever the suit does. */
  eye(into: Vector3): Vector3 {
    const [x, y, z] = this.head;
    into.copy(EYE).applyQuaternion(this.turn).add(this.position);
    into.x -= clamp(x.value, -NECK, NECK);
    into.y -= NECK * Math.tanh(y.value / NECK);
    into.z -= clamp(z.value, -NECK, NECK);
    return into;
  }
  /** Where a thigh hangs from the hips. */
  socket(side: number, into: Vector3): Vector3 {
    return into
      .set(side * FRAME.hips, 0, 0)
      .applyQuaternion(this.pelvis)
      .add(this.hip);
  }
  shoulder(side: number, into: Vector3): Vector3 {
    into.set(side * FRAME.shoulders, FRAME.shoulder, 0.05);
    return into.applyQuaternion(this.turn).add(this.position);
  }

  capture(): Pose {
    const { x, y, z, w } = this.turn;
    return { position: tuple(this.position), turn: [x, y, z, w] };
  }
  /**
   * Put down here with nobody in it, on one knee if there is anything to kneel on. With somebody
   * at its controls it goes on from there instead: on both feet, or by its hands on a wall.
   */
  place({ position, turn }: Pose, manned = false): void {
    this.turn.fromArray(turn).normalize();
    this.position.fromArray(position);
    this.heading = this.waist = this.facing(this.turn);
    this.hip.set(0, FRAME.hip, 0).applyQuaternion(this.turn).add(this.position);
    this.path.copy(this.hip);
    this.velocity.setScalar(0);
    this.push.setScalar(0);
    this.before.setScalar(0);
    a.set(0, 1, 0).applyQuaternion(this.turn);
    const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)];
    this.lean.still(Math.atan2(-a.x * sin - a.z * cos, a.y));
    this.tilt.still(Math.asin(clamp(a.x * cos - a.z * sin, -1, 1)));
    for (const spring of [this.sway, this.drop, this.twist, this.look, ...this.head])
      spring.still();
    this.turning = this.wound = this.load = this.noise = this.harm = this.knock = this.jets = 0;
    this.still = this.stunned = this.shy = this.crouch = this.pushed = this.charged = 0;
    this.bent = this.round = 0;
    this.stepping = this.asleep = this.buoyed = false;
    this.halt = null;
    this.haul = null;
    this.reserve = 1;
    this.footfalls = [];
    this.wet = this.land.water(this.hip.x, this.hip.y, this.hip.z);
    this.pelvis.setFromAxisAngle(Y, this.waist);
    const ground = this.under(this.path.x, this.path.z, this.path.y + 0.5, 3.4);
    this.bow = ground ? 1 : 0;
    this.mode = ground ? 'kneel' : this.wet > 0 ? 'sink' : 'air';
    this.floor = ground?.point[1] ?? this.path.y - FRAME.hip;
    for (const foot of this.feet) {
      this.home(foot, this.path, this.waist, b);
      const hit = this.under(b.x, b.z, this.path.y + 0.5, 3.6);
      foot.down = !!hit;
      foot.time = 1;
      foot.lift = 0;
      foot.press = foot.down ? 0.5 : 0;
      foot.task = foot.down ? 'stand' : 'hang';
      foot.yaw = this.toed(foot);
      foot.pitch = foot.side < 0 ? HEEL_UP : 0;
      if (hit) {
        foot.at.fromArray(hit.point);
        foot.normal.fromArray(hit.normal);
      } else foot.at.set(b.x, this.path.y - 1.95, b.z);
      foot.was.copy(foot.at);
      this.free(foot, this.hip, this.pelvis);
    }
    for (const hand of this.hands) {
      this.rest(hand, b, c);
      hand.own.copy(b);
      hand.pace.setScalar(0);
      hand.along.copy(c).applyQuaternion(this.turn);
      hand.at.copy(b).applyQuaternion(this.turn).add(this.position);
      hand.task = 'hang';
      hand.down = false;
      hand.time = 1;
      hand.was.copy(hand.at);
    }
    if (ground) for (let i = 0; i < 90; i++) this.kneeling(1 / 60, null);
    if (manned && ground) for (let i = 0; i < 240 && this.bow > 0; i++) this.kneeling(1 / 60, easy);
    else if (manned) {
      const ahead: Vec3 = [-Math.sin(this.heading), 0, -Math.cos(this.heading)];
      const wall = this.land.ray([this.path.x, this.path.y + 0.7, this.path.z], ahead, 2.4);
      if (wall && Math.abs(wall.normal[1]) < STEEP) this.cling(wall);
    }
    if (this.footfalls.length) this.footfalls = [];
    this.remember();
    this.velocity.setScalar(0);
  }
  wake(): void {
    this.asleep = false;
    this.still = 0;
  }
  /** Drops the ballast. From then on it goes up by itself, until it stands on something dry. */
  surface(): void {
    this.wake();
    this.buoyed = true;
    if (this.wet > 1.2) this.loosen('float');
  }

  /** Down on one knee at a place, facing a heading, or null where it could not. */
  static rest(
    land: Terrain,
    x: number,
    above: number,
    z: number,
    heading: number,
    reach = 8,
  ): Pose | null {
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    let [low, high] = [Infinity, -Infinity];
    // Under the middle, under both feet and under both sides of the body.
    for (const [side, back] of [
      [0, 0],
      [0.85, -0.5],
      [-0.75, 0.95],
      [1.3, 0.6],
      [-1.3, -0.6],
    ] as const) {
      const [px, pz] = [x + cos * side + sin * back, z - sin * side + cos * back];
      if (!land.charted(px, pz)) return null;
      const hit = land.ray([px, above, pz], DOWN, reach);
      if (!hit || hit.normal[1] < 0.8) return null;
      low = Math.min(low, hit.point[1]);
      high = Math.max(high, hit.point[1]);
    }
    if (high - low > 0.75) return null;
    const floor = (low + high) / 2;
    const middle: Vec3 = [x, floor + 1.7, z];
    if (land.ray(middle, UP, 2.6)) return null;
    for (const { x: side, z: back, metres } of reaches)
      if (land.ray(middle, [cos * side + sin * back, 0, -sin * side + cos * back], metres + 0.1))
        return null;
    return {
      position: [x, floor + KNEELING - FRAME.hip, z],
      turn: [0, Math.sin(heading / 2), 0, Math.cos(heading / 2)],
    };
  }

  // --------------------------------------------------------------------------------- One step

  /**
   * One step. `pilot` is null with nobody aboard. `powered` is whether the cell has charge, and
   * `sound` whether the frame is whole. Returns the charge it took.
   */
  step(
    dt: number,
    pilot: Pilot | null,
    traits: WalkerTraits,
    state: { readonly powered: boolean; readonly sound: boolean },
  ): number {
    this.harm = this.knock = 0;
    if (this.footfalls.length) this.footfalls = [];
    if (this.asleep) {
      this.remember();
      if (!pilot) return 0;
      this.wake();
    }
    this.age += dt;
    this.remember();
    this.before.copy(this.velocity);
    this.wet = this.land.water(this.path.x, this.path.y, this.path.z);
    this.shy = Math.max(0, this.shy - dt);
    this.jets = 0;
    this.wish(pilot, traits, state);
    this.follow(dt, pilot);
    this.bend(dt, pilot);

    if (this.haul) this.heave(dt);
    else if (this.mode === 'climb') this.scale(dt, pilot, state);
    else if (this.mode === 'air' || this.mode === 'sink' || this.mode === 'float')
      this.fly(dt, pilot, traits, state);
    else if (this.bow > 0 || !pilot || this.stunned > 0) this.kneeling(dt, pilot);
    else this.walk(dt, pilot, traits, state);

    this.carry(dt);
    this.compose(dt, pilot);
    this.reach(dt, pilot, state.powered);
    return this.spend(dt, pilot, traits, state);
  }

  /** Where everything is before it moves on. */
  private remember(): void {
    for (const limb of this.feet) limb.was.copy(limb.at);
    for (const limb of this.hands) limb.was.copy(limb.at);
  }

  /** The way the pilot wants to go over the ground, in metres per second. */
  private wish(
    pilot: Pilot | null,
    traits: WalkerTraits,
    { powered, sound }: { readonly powered: boolean; readonly sound: boolean },
  ): void {
    const { want } = this;
    want.setScalar(0);
    const stopped = this.halt !== null;
    this.halt = null;
    if (!pilot || (!pilot.forward && !pilot.right)) return;
    const [sin, cos] = [Math.sin(pilot.yaw), Math.cos(pilot.yaw)];
    want.set(-sin * pilot.forward + cos * pilot.right, 0, -cos * pilot.forward - sin * pilot.right);
    const asked = Math.min(1, want.length());
    want.normalize();
    // It never walks off the chart. Once it has stopped short of the edge it does not edge closer.
    for (const metres of [1.4, stopped ? WARY : 3 + this.speed * 0.4])
      if (
        !this.land.charted(this.path.x + want.x * metres, this.path.z + want.z * metres) &&
        this.land.charted(this.path.x, this.path.z)
      ) {
        this.halt = 'edge';
        want.setScalar(0);
        return;
      }
    const back = pilot.forward < 0 ? ASTERN : pilot.forward ? 1 : 0.76;
    const fast = pilot.fast && !pilot.quiet && pilot.forward > 0 && powered && sound;
    // Water up to the chest takes the run out of a run.
    const thick = 1 - 0.24 * smooth(this.wet, -0.2, 1.5) * (fast ? 1 : 0.35);
    want.multiplyScalar(
      asked *
        traits.speed *
        back *
        thick *
        (powered ? 1 : LIMP) *
        (sound ? 1 : LAME) *
        (fast ? RUN : pilot.quiet ? QUIET : 1),
    );
  }

  /** The body comes round to where the pilot looks, and the legs come round after the body. */
  private follow(dt: number, pilot: Pilot | null): void {
    let goal = 0;
    if (pilot && !this.climbing && this.bow < 0.4) {
      const off = away(this.heading, pilot.yaw);
      goal = clamp(off * 3.6, -TURN, TURN);
    } else if (this.climbing) {
      const { x, z } = this.wall;
      if (Math.hypot(x, z) > 0.2) goal = clamp(away(this.heading, Math.atan2(x, z)) * 4, -2, 2);
    }
    this.turning += (goal - this.turning) * ease(7, dt);
    this.heading = away(0, this.heading + this.turning * dt);
    const moving = Math.hypot(this.velocity.x, this.velocity.z) > 0.4;
    let legs = this.heading;
    if (moving && pilot && !this.climbing) {
      // Going sideways, the hips turn part of the way there and the body stays with the look.
      const way = away(this.heading, Math.atan2(-this.velocity.x, -this.velocity.z));
      const side = Math.abs(way) > 1.75 ? away(Math.PI, way) : way;
      legs += clamp(side * 0.74, -1.08, 1.08);
    }
    const off = away(this.waist, legs);
    const rate = moving || this.climbing || this.mode !== 'stand' || this.stepping ? 3.4 : 0;
    this.waist = away(0, this.waist + clamp(off * rate, -1.9, 1.9) * dt);
  }

  // ---------------------------------------------------------------------------------- Ground

  private under(x: number, z: number, from: number, metres: number): Strike | null {
    return this.land.ray([x, from, z], DOWN, metres);
  }
  private toed(foot: Member, waist = this.waist): number {
    return waist - foot.side * 0.1;
  }
  /** Where a foot belongs under hips that are at `path`, before anybody asks what is there. */
  private home(foot: Member, path: Vector3, waist: number, into: Vector3): Vector3 {
    const bow = smooth(this.bow);
    const wide = mix(0.8, foot.side < 0 ? 0.72 : 0.95, bow) - 0.16 * smooth(this.speed, 3.4, 5.4);
    const ahead = mix(-0.1, foot.side < 0 ? -1.42 : 0.42, bow);
    const [sin, cos] = [Math.sin(waist), Math.cos(waist)];
    return into.set(
      path.x + cos * foot.side * wide - sin * ahead,
      path.y,
      path.z - sin * foot.side * wide - cos * ahead,
    );
  }

  /** Ground for one foot at about this place, or null. Looks from the hips, never through a wall. */
  private foothold(spot: Vector3, level: number): Strike | null {
    const from = Math.min(level + STEP_UP + 0.25, this.path.y);
    const start = a.set(this.path.x, from, this.path.z);
    const way = b.set(spot.x, from, spot.z).sub(start);
    const metres = way.length();
    if (metres > 0.05) {
      way.divideScalar(metres);
      const wall = this.land.ray(tuple(start), tuple(way), metres + 0.3);
      if (wall) {
        const short = Math.max(0, wall.distance - 0.34);
        spot.set(start.x + way.x * short, spot.y, start.z + way.z * short);
      }
    }
    const hit = this.under(spot.x, spot.z, from, from - level + STEP_DOWN);
    return hit && hit.normal[1] > STEEP ? hit : null;
  }

  /** Tells whoever listens what came down, and on what. */
  private report(foot: Member, weight: number): void {
    const { x, y, z } = foot.at;
    const { kind } = this.land.footing(x, y, z);
    const water = this.land.water(x, y + 0.05, z);
    this.footfalls.push({ at: [x, y, z], weight, kind, wet: water > 0, water });
  }

  /** The foot is on the ground from now on. Everything above feels it. */
  private plant(foot: Member, weight: number): void {
    foot.at.copy(foot.goal);
    foot.normal.copy(foot.facing);
    foot.down = true;
    foot.time = 1;
    foot.lift = 0;
    foot.task = 'stand';
    foot.press = 0.7 + 0.6 * weight;
    this.lastFoot = foot.side < 0 ? 0 : 1;
    // Each toe finds its own ground.
    const [sin, cos] = [Math.sin(foot.yaw), Math.cos(foot.yaw)];
    for (const i of [0, 1, 2] as const) {
      const across = (i - 1) * foot.side * 0.3;
      const ahead = 0.86;
      const [x, z] = [
        foot.at.x + cos * across - sin * ahead,
        foot.at.z - sin * across - cos * ahead,
      ];
      const flat =
        foot.at.y -
        ((x - foot.at.x) * foot.normal.x + (z - foot.at.z) * foot.normal.z) / foot.normal.y;
      const hit = this.under(x, z, flat + 0.4, 0.8);
      foot.toes[i] = clamp(hit ? Math.atan2(hit.point[1] - flat, 0.42) : -0.4, -0.4, 0.55);
    }
    this.report(foot, weight);
  }

  /** Off the ground, towards somewhere that is worked out again all the way there. */
  private raise(foot: Member, peak: number): void {
    foot.down = false;
    foot.task = 'swing';
    foot.time = 0;
    foot.press = 0;
    foot.from.copy(foot.at);
    foot.to.copy(foot.at);
    foot.goal.copy(foot.at);
    foot.left.copy(foot.normal);
    foot.facing.copy(foot.normal);
    foot.turned = foot.yaw;
    foot.heel = foot.pitch;
    foot.peak = peak;
    foot.lost = false;
  }

  /** Moves a lifted foot on. `spot` is where it ought to come down. Returns whether it did. */
  private swing(foot: Member, dt: number, seconds: number, spot: Vector3, high: number): boolean {
    foot.time = Math.min(1, foot.time + dt / seconds);
    const { time } = foot;
    if (time < 0.8) {
      const other = this.feet[foot.side < 0 ? 1 : 0];
      const level = other.down ? other.at.y : foot.from.y;
      const [x, z] = [spot.x, spot.z];
      const [px, pz] = [this.path.x, this.path.z];
      foot.lost = true;
      for (const share of [1, 0.72, 0.46, 0.2]) {
        spot.set(px + (x - px) * share, spot.y, pz + (z - pz) * share);
        const hit = this.foothold(spot, level);
        if (!hit) continue;
        foot.goal.fromArray(hit.point);
        this.footing(foot, hit);
        foot.lost = false;
        break;
      }
      // Whatever lies between is stepped over, not through.
      if (!foot.lost && time < 0.45) {
        let ridge = 0;
        for (const t of [0.3, 0.55, 0.8]) {
          const at = c.lerpVectors(foot.from, foot.goal, t);
          const top = this.under(at.x, at.z, Math.min(this.path.y, at.y + 1.7), 1.8);
          if (top) ridge = Math.max(ridge, top.point[1] - at.y);
        }
        foot.peak = Math.max(foot.peak, Math.min(1.1, Math.max(high, ridge + 0.24)));
      }
    }
    if (foot.lost) {
      // Nothing there. It feels about below, and the body has to decide.
      foot.goal.set(spot.x, this.floor - 0.35, spot.z);
      foot.time = Math.min(foot.time, 0.75);
    }
    const left = Math.max(dt, (1 - time) * seconds);
    foot.to.lerp(foot.goal, time < 0.8 ? ease(13, dt) : Math.min(1, dt / left));
    // Up first and then over, and at the end straight down.
    const over = smooth(time, 0.04, 0.94);
    const rise = foot.to.y > foot.from.y ? smooth(time, 0, 0.62) : smooth(time, 0.34, 1);
    const arc = time < 0.42 ? smooth(time, -0.02, 0.42) : 1 - Math.max(0, (time - 0.5) / 0.5) ** 2;
    foot.at.set(
      mix(foot.from.x, foot.to.x, over),
      mix(foot.from.y, foot.to.y, rise) + foot.peak * arc,
      mix(foot.from.z, foot.to.z, over),
    );
    foot.lift = arc;
    foot.yaw = away(0, foot.turned + away(foot.turned, this.toed(foot)) * smooth(time, 0.1, 0.9));
    foot.normal.lerpVectors(foot.left, foot.facing, smooth(time, 0.3, 0.9)).normalize();
    return time >= 1;
  }

  /** How the sole will lie: by what is under its heel and its toes, not by one stone. */
  private footing(foot: Member, hit: Strike): void {
    const facing = foot.facing.fromArray(hit.normal);
    if (foot.time < 0.55) return;
    const yaw = this.toed(foot);
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const [x, y, z] = hit.point;
    const toe = this.under(x - sin * 0.6, z - cos * 0.6, y + 0.6, 1);
    const heel = this.under(x + sin * 0.36, z + cos * 0.36, y + 0.6, 1);
    // Half over an edge, it shuffles back to where there is something under all of it.
    if (!toe !== !heel) {
      const back = toe ? -0.3 : 0.34;
      const [nx, nz] = [x + sin * back, z + cos * back];
      const better = this.under(nx, nz, y + 0.5, 0.9);
      if (better && better.normal[1] > STEEP) foot.goal.fromArray(better.point);
      return;
    }
    if (!toe || !heel) return;
    const slope = (toe.point[1] - heel.point[1]) / 0.96;
    if (Math.abs(slope) > 1.1) return;
    // The slope along the foot is measured. The one across it is the ground's own.
    const across = facing.x * cos - facing.z * sin;
    facing.set(
      sin * slope + cos * across,
      Math.max(0.5, hit.normal[1]),
      cos * slope - sin * across,
    );
    facing.normalize();
    // A sole that is level with both ends stands on the higher of them.
    foot.goal.y = Math.max(y, heel.point[1] + slope * 0.36);
  }

  private walk(
    dt: number,
    pilot: Pilot,
    traits: WalkerTraits,
    { powered }: { readonly powered: boolean },
  ): void {
    const { velocity, path, want, feet } = this;
    const flat = Math.hypot(velocity.x, velocity.z);
    const asked = want.length();

    // Both legs, and then the jets.
    if (pilot.rise && (powered || this.wet > 0)) {
      this.crouch += dt;
      if (this.crouch > 0.13) {
        this.crouch = 0;
        const wet = this.wet > 0.4;
        velocity.y = Math.max(velocity.y, wet ? 2.6 : LEAP);
        if (asked) velocity.addScaledVector(want, (wet ? 0.1 : 0.32) / Math.max(1, asked / 4));
        this.loosen(this.wet > 0 ? 'sink' : 'air');
        return;
      }
    } else this.crouch = 0;

    // A wall in the way: over the top of it when that is near, or else up it.
    if (asked && this.shy <= 0 && this.meet(dt)) return;

    // It leans on the ground, so it can only push as hard as the ground holds.
    const [first, second] = feet;
    const ground = first.down ? first : second;
    const { kind, damp } = this.land.footing(ground.at.x, ground.at.y, ground.at.z);
    const hold = clamp((going[kind].grip * traits.grip * (1 - 0.2 * damp)) / 0.8, 0.5, 1.15);
    const grade = asked
      ? -(ground.normal.x * want.x + ground.normal.z * want.z) /
        asked /
        Math.max(0.5, ground.normal.y)
      : 0;
    const uneven = Math.max(0, first.goal.y, second.goal.y) - Math.min(first.at.y, second.at.y);
    const labour =
      ((1 - 0.5 * clamp(grade, -0.35, 1.1)) * (1 - 0.13 * (going[kind].drag > 1 ? 1 : 0))) /
      (1 +
        0.9 *
          clamp(
            Math.abs(first.down === second.down ? uneven : first.goal.y - second.goal.y),
            0,
            1.2,
          ));
    const stands = first.down || second.down;
    const goal = c.copy(want).multiplyScalar(labour * 1.03);
    if (feet.some(({ lost }) => lost) && !this.dropping()) goal.multiplyScalar(0.55);
    const change = goal.sub(velocity).setY(0);
    const most = (asked > flat ? PUSH : BRAKE) * hold * (stands ? 1 : 0.25) * dt;
    this.push.copy(want).sub(velocity).setY(0).clampLength(0, 4);
    if (change.length() > most) change.setLength(most);
    velocity.add(change);
    path.x += velocity.x * dt;
    path.z += velocity.z * dt;

    this.tread(dt, asked);
    this.settle(dt);
    if (this.dropping()) this.loosen(this.wet > 0 ? 'sink' : 'air');
  }

  /** Neither foot has anything to stand on any more. */
  private dropping(): boolean {
    const [first, second] = this.feet;
    if (first.down && this.near(first)) return false;
    if (second.down && this.near(second)) return false;
    if (this.stepping && !first.lost && !second.lost) return false;
    const hit = this.under(this.path.x, this.path.z, this.path.y, FRAME.hip + STEP_DOWN);
    return !hit || hit.normal[1] < STEEP;
  }
  private near(foot: Member): boolean {
    return Math.hypot(foot.at.x - this.path.x, foot.at.z - this.path.z) < 1.5;
  }

  /** How long two steps take at a pace, and the share of that each foot spends on the ground. */
  private rhythm(pace: number): readonly [seconds: number, stands: number] {
    const run = smooth(pace, 3.7, 5);
    const walk = clamp((1.12 + 0.6 * pace) / Math.max(0.1, pace), 0.94, 1.45);
    return [mix(walk, 0.86, run), mix(0.62 - 0.03 * smooth(pace, 1.5, 3.4), 0.37, run)];
  }

  /** The feet, one after the other. */
  private tread(dt: number, asked: number): void {
    const { feet, velocity, path } = this;
    const pace = Math.hypot(velocity.x, velocity.z);
    const moving = asked > 0.05 || pace > 0.3;
    const [seconds, stands] = this.rhythm(Math.max(pace, moving ? Math.min(asked, 1.6) : 1.1));
    const run = stands < 0.5;
    const off = (foot: Member) => {
      this.home(foot, path, this.waist, d);
      const turned = Math.abs(away(foot.yaw, this.toed(foot)));
      return Math.hypot(foot.at.x - d.x, foot.at.z - d.z) + turned * 0.62;
    };
    const twisted = Math.abs(away(this.waist, this.heading));
    this.wound = twisted > 0.1 && !moving ? this.wound + dt : 0;
    const restless =
      moving || twisted > 0.42 || this.wound > 0.9 || feet.some((foot) => off(foot) > 0.34);
    if (!this.stepping && restless) {
      // The foot that has fallen furthest behind goes first, and at once.
      const [first, second] = feet;
      const behind = (foot: Member) =>
        (foot.at.x - path.x) * this.want.x + (foot.at.z - path.z) * this.want.z;
      const gap = moving ? behind(first) - behind(second) : off(second) - off(first);
      const next = Math.abs(gap) > 0.12 ? (gap < 0 ? 0 : 1) : 1 - this.lastFoot;
      this.beat = next * 0.5;
      this.stepping = true;
    }
    if (!this.stepping) return;

    this.beat = (this.beat + dt / seconds) % 1;
    const airborne = (1 - stands) * seconds;
    const ahead = d.set(velocity.x, 0, velocity.z);
    // It will be going nearly as fast as the pilot wants by the time the foot is down.
    if (moving) ahead.lerp(this.want, asked > pace ? 0.45 : 0.3);
    const way = this.route.copy(ahead);
    for (const [i, foot] of feet.entries()) {
      const turn = (this.beat - i * 0.5 + 1) % 1;
      const other = feet[1 - i] as Member;
      if (foot.down) {
        const swings = turn < 1 - stands && turn < (1 - stands) * 0.5;
        const stretched = !this.near(foot) || this.stretch(foot) > LEG + 0.2;
        const free = other.down || run;
        if ((swings || (stretched && moving)) && free && (moving || off(foot) > 0.12)) {
          this.raise(foot, 0.2);
          foot.time = swings ? turn / (1 - stands) : 0;
          // Both feet are off the ground for a moment: the last one pushes it up.
          const spring = 1 - 0.6 * this.calm;
          if (run && !other.down) velocity.y = Math.max(velocity.y, 0.85 * spring);
          if (run) velocity.y += 0.35 * spring;
        }
      }
      if (foot.down) continue;
      const left = (1 - foot.time) * airborne;
      const stance = Math.min(0.96, 0.5 * stands * seconds * way.length());
      const spot = this.home(foot, path, this.waist + this.turning * left * 0.6, c);
      spot.addScaledVector(way, left);
      if (way.lengthSq() > 0.01) spot.addScaledVector(way, stance / way.length());
      if (other.down && !run) this.apart(foot, other, spot);
      const high = (0.2 + 0.055 * pace) * (this.pushed ? 1.2 : 1);
      if (!this.swing(foot, dt, airborne, this.spot.copy(spot), high)) continue;
      const weight = clamp(0.62 + 0.13 * pace, 0.5, 1.6) * (asked && pace < 2.1 ? 0.72 : 1);
      this.plant(foot, weight);
      foot.pitch = moving ? -0.2 * smooth(pace, 0.4, 3) * (this.pace < 0 ? 0 : 1) : 0;
      // Each step takes a little of its way, and drives it down into its own legs.
      const lively = 1 - this.calm;
      velocity.y -= (0.45 + 0.24 * pace) * lively;
      velocity.x *= 1 - 0.06 * lively;
      velocity.z *= 1 - 0.06 * lively;
      this.drop.speed -= foot.side * 0.35 * weight * lively;
      this.lean.speed += 0.16 * weight * lively;
    }
    // Everything is where it belongs, so it stands.
    if (!moving && twisted < 0.08 && feet.every((foot) => foot.down && off(foot) < 0.2)) {
      this.stepping = false;
      velocity.x = velocity.z = 0;
    }
  }

  /** A foot stays on its own side of the other one, or the legs would be in each other's way. */
  private apart(foot: Member, other: Member, spot: Vector3): void {
    const [x, z] = [Math.cos(this.waist) * foot.side, -Math.sin(this.waist) * foot.side];
    const wide = (spot.x - other.at.x) * x + (spot.z - other.at.z) * z;
    if (wide >= APART) return;
    spot.x += x * (APART - wide);
    spot.z += z * (APART - wide);
  }

  /** Metres from the hip to the ankle of a leg. */
  private stretch(foot: Member): number {
    return this.ankle(foot, a).distanceTo(this.socket(foot.side, b));
  }
  /** Where the ankle is over a sole that lies like this one. */
  ankle(foot: Limb, into: Vector3): Vector3 {
    const [sin, cos] = [Math.sin(foot.yaw), Math.cos(foot.yaw)];
    const along = into.set(-sin, 0, -cos);
    along.addScaledVector(foot.normal, -along.dot(foot.normal)).normalize();
    // It turns over the ball of the foot, or over the heel.
    const pivot = foot.pitch > 0 ? FRAME.ball : -FRAME.heel;
    const [s, co] = [Math.sin(foot.pitch), Math.cos(foot.pitch)];
    const forward = pivot - pivot * co + FRAME.ankle * s;
    const upward = pivot * s + FRAME.ankle * co;
    return along.multiplyScalar(forward).addScaledVector(foot.normal, upward).add(foot.at);
  }

  /** The body's height comes from the feet: it stands on them like a weight on two springs. */
  private settle(dt: number): void {
    const { feet, velocity, path } = this;
    const moving = Math.hypot(velocity.x, velocity.z);
    let [sum, share, limit, down] = [0, 0, Infinity, 0];
    for (const foot of feet) {
      // Heels come up behind it, and toes fall flat in front.
      if (foot.down) {
        const [sin, cos] = [Math.sin(foot.yaw), Math.cos(foot.yaw)];
        const behind = (foot.at.x - path.x) * sin + (foot.at.z - path.z) * cos;
        const rolls = this.stepping && this.bow === 0 ? clamp((behind - 0.28) * 1.05, 0, 0.72) : 0;
        foot.pitch += (rolls - foot.pitch) * ease(foot.pitch < 0 ? 17 : 15, dt);
      } else if (this.bow === 0) {
        const { time } = foot;
        const trailing = Math.min(1, moving / 3);
        const up = 0.85 * trailing * (1 - smooth(time, 0.12, 0.55));
        const strike = -0.24 * trailing * smooth(time, 0.55, 0.95);
        const goal = Math.max(up, foot.heel * (1 - smooth(time, 0, 0.3))) + strike;
        foot.pitch += (goal - foot.pitch) * ease(22, dt);
      }
      const ankle = this.ankle(foot, a);
      const joint = this.socket(foot.side, b);
      if (foot.down) {
        down++;
        const aside = Math.hypot(ankle.x - joint.x, ankle.z - joint.z);
        const most = ankle.y + Math.sqrt(Math.max(0.2, LEG ** 2 - aside ** 2)) + (path.y - joint.y);
        limit = Math.min(limit, most);
      }
      const far = Math.hypot(foot.at.x - path.x, foot.at.z - path.z);
      const weight = (foot.down ? 1 : foot.lost ? 0 : smooth(foot.time, 0.25, 1)) / (0.35 + far);
      sum += (foot.down ? foot.at.y : foot.goal.y) * weight;
      share += weight;
    }
    if (share) this.floor = sum / share;
    // Under something low it goes with bent knees.
    const roof = this.land.ray([path.x, path.y, path.z], UP, 4.9 - FRAME.hip);
    const duck = roof ? Math.max(0, 4.9 - FRAME.hip - roof.distance) : 0;
    const bow = smooth(this.bow);
    const tall = mix(
      FRAME.hip -
        Math.min(0.72, duck) -
        0.05 * smooth(moving, 1, 5) -
        0.42 * smooth(this.crouch, 0, 0.12) -
        SQUAT * this.bent,
      KNEELING,
      bow,
    );
    const goal = Math.min(this.floor + tall, limit);
    let lift = -GRAVITY;
    if (down) {
      const stiff = mix(7.6, 5.6, this.calm);
      const damping = 2 * (0.44 + 0.4 * bow) * stiff;
      lift = clamp((goal - path.y) * stiff ** 2 - damping * velocity.y, -GRAVITY, 34);
    }
    velocity.y = clamp(velocity.y + lift * dt, -8, 6);
    path.y += velocity.y * dt;
    // A straight leg is as long as it gets, and a folded one as short.
    if (down && path.y > limit + 0.02) {
      path.y = mix(path.y, limit + 0.02, ease(26, dt));
      velocity.y = Math.min(velocity.y, 0);
    }
    const low = this.floor + (bow > 0.02 ? 1.05 : 1.2);
    if (path.y < low) {
      path.y = low;
      velocity.y = Math.max(0, velocity.y);
    }
    for (const foot of feet) {
      const other = feet[foot.side < 0 ? 1 : 0];
      const rest = foot.down ? (other.down ? 0.5 : 1) : 0;
      foot.press += (rest - foot.press) * ease(foot.down ? 9 : 30, dt);
    }
  }

  /** Going down on one knee, staying there, and getting up again. */
  private kneeling(dt: number, pilot: Pilot | null): void {
    const { velocity, feet, path } = this;
    this.stunned = Math.max(0, this.stunned - dt);
    const flat = Math.hypot(velocity.x, velocity.z);
    if (flat > 0.02) {
      const less = Math.max(0, 1 - (BRAKE * dt) / flat);
      velocity.x *= less;
      velocity.z *= less;
      path.x += velocity.x * dt;
      path.z += velocity.z * dt;
    } else velocity.x = velocity.z = 0;
    const down = this.stunned > 0 || (!pilot && flat < 0.4);
    const was = this.bow;
    this.bow = clamp(
      this.bow +
        (down ? dt / (this.stunned > 0 ? 0.16 : LOWER) : -dt / (this.shy > 0 ? 1.1 : STAND)),
      0,
      1,
    );
    this.knelt = !pilot && this.bow === 1 ? this.knelt + dt : 0;
    this.push.setScalar(0);
    // It steps back onto one knee as it goes down, and brings that foot forward last of all.
    for (const [i, foot] of feet.entries()) {
      const spot = this.home(foot, path, this.waist, c);
      if (foot.down) {
        const other = feet[1 - i] as Member;
        const wrong = Math.hypot(foot.at.x - spot.x, foot.at.z - spot.z);
        // On rough ground a foot may never find a better place. It must not go on looking.
        const turn = down ? was < 0.6 || (wrong > 0.7 && this.knelt < FIDGET) : was < 0.62;
        if (wrong > 0.32 && turn && other.down) this.raise(foot, 0.22);
        const kneels = foot.side < 0 ? HEEL_UP * smooth(this.bow, 0.25, 0.8) : 0;
        foot.pitch += (kneels - foot.pitch) * ease(12, dt);
      }
      if (foot.down) continue;
      foot.pitch += (0.3 - foot.pitch) * ease(8, dt);
      if (this.swing(foot, dt, this.stunned > 0 ? 0.18 : 0.5, this.spot.copy(spot), 0.2)) {
        this.plant(foot, 0.55);
        velocity.y -= 0.3;
      }
    }
    this.settle(dt);
    if (this.bow === 0) {
      this.stepping = true;
      this.beat = 0.45;
      this.mode = 'stand';
      return;
    }
    this.mode = this.stunned > 0 ? 'stand' : 'kneel';
    const quiet =
      !pilot && this.bow === 1 && Math.abs(velocity.y) < 0.01 && feet.every((f) => f.down);
    this.still = quiet && this.hands.every(({ time }) => time >= 1) ? this.still + dt : 0;
    if (this.still < 1.2 && this.knelt < FIDGET + 2) return;
    this.asleep = true;
    velocity.setScalar(0);
    this.load = this.noise = 0;
  }

  // ------------------------------------------------------------------------------- In the way

  /** Something it cannot step onto, close in front. Returns whether it took hold of it. */
  private meet(dt: number): boolean {
    const { path, want } = this;
    const way = d.copy(want).normalize();
    const from: Vec3 = [path.x, this.floor + STEP_UP + 0.12, path.z];
    const hit = this.land.ray(from, tuple(way), 1.75);
    const faces = hit ? -(hit.normal[0] * way.x + hit.normal[2] * way.z) : 0;
    const steep = !!hit && hit.normal[1] < STEEP && faces > 0.45 && hit.normal[1] > -0.6;
    this.pushed = steep ? this.pushed + dt : 0;
    if (!hit || !steep) return false;
    // Up against it, it goes no faster than it can stop.
    const close = this.velocity.dot(way);
    const room = Math.max(0, hit.distance - 1.15) * 3.4;
    if (close > room) this.velocity.addScaledVector(way, room - close);
    if (this.pushed < 0.16 || hit.distance > 1.6) return false;
    this.wall.fromArray(hit.normal);
    if (this.mount(way)) return true;
    // Under a low roof there is nowhere to climb to.
    if (this.land.ray(tuple(path), UP, 2.6)) return false;
    // It only climbs what goes on above its own head.
    const chest = this.land.ray([path.x, path.y + 1, path.z], tuple(way), 2.6);
    if (!chest || chest.normal[1] >= STEEP) return false;
    this.cling(chest);
    return true;
  }
  /** Whether there is something to climb a few steps ahead, for a pilot who looks that way. */
  climbable(look: Vector3): boolean {
    if (this.climbing || this.bow > 0.4) return false;
    const { path, land } = this;
    const way = new Vector3(look.x, 0, look.z).normalize();
    if (way.lengthSq() < 0.5) return false;
    const from: Vec3 = [path.x, this.floor + STEP_UP + 0.12, path.z];
    const hit = land.ray(from, tuple(way), SEES);
    if (!hit || hit.normal[1] >= STEEP || hit.normal[1] <= -0.6) return false;
    if (-(hit.normal[0] * way.x + hit.normal[2] * way.z) <= 0.45) return false;
    // It goes on over its head, and there is no roof where it would have to stand.
    const chest = land.ray([path.x, path.y + 1, path.z], tuple(way), hit.distance + 1);
    if (!chest || chest.normal[1] >= STEEP) return false;
    const back = Math.max(0, hit.distance - 1.4);
    return !land.ray([path.x + way.x * back, path.y, path.z + way.z * back], UP, 2.6);
  }
  private cling(hit: Strike): void {
    this.wall.fromArray(hit.normal);
    this.mode = 'climb';
    this.stepping = false;
    this.beat = 0;
    this.bow = 0;
    this.crouch = this.pushed = 0;
    this.velocity.multiplyScalar(0.3);
    for (const limb of [...this.feet, ...this.hands]) {
      limb.time = 1;
      if (limb.task !== 'stand') limb.down = false;
    }
  }

  /** Looks for a top to stand on, up in front of it, and starts for it. */
  private mount(way: Vector3): boolean {
    const { path, land } = this;
    const head = land.ray(tuple(path), UP, 3.6);
    const most = head ? head.distance - 0.5 : 3.1;
    const ahead = tuple(way);
    const spot = new Vector3();
    let found: Strike | null = null;
    for (const high of [0.2, 0.9, 1.6, 2.3, 3]) {
      if (high > most) break;
      const from: Vec3 = [path.x, path.y + high, path.z];
      const hit = land.ray(from, ahead, 3);
      if (hit && hit.normal[1] >= TOP) found = hit;
      for (const far of [1.75, 2.2, 2.75]) {
        if (found || (hit && hit.distance < far + 0.5)) break;
        const top = this.under(path.x + way.x * far, path.z + way.z * far, from[1], high + 1.6);
        if (top && top.normal[1] >= TOP) found = top;
      }
      if (found) break;
    }
    if (!found) return false;
    spot.fromArray(found.point).addScaledVector(way, 0.25);
    const level = this.under(spot.x, spot.z, spot.y + 1, 2);
    if (!level || level.normal[1] < TOP) return false;
    spot.fromArray(level.point);
    // Lower than a stride, it can be walked up, and not without room to stand.
    if (spot.y - this.floor < STEP_UP - 0.1 && this.mode !== 'climb') return false;
    if (land.ray([spot.x, spot.y + 0.4, spot.z], UP, 3.6)) return false;
    const [rx, rz] = [-way.z, way.x];
    const feet = [-1, 1].map((side) => {
      const [x, z] = [spot.x + rx * side * 0.8, spot.z + rz * side * 0.8];
      const hit = this.under(x, z, spot.y + 1, 2);
      return hit && hit.normal[1] > STEEP ? new Vector3().fromArray(hit.point) : null;
    });
    const [left, right] = feet;
    if (!left || !right) return false;
    // Each hand takes the edge as near to the body as there is any.
    const holds = [-1, 1].map((side) => {
      const at = new Vector3(spot.x + rx * side * 1.15, spot.y, spot.z + rz * side * 1.15);
      for (const back of [1.6, 1.3, 1, 0.7, 0.4, 0.1]) {
        const hit = this.under(at.x - way.x * back, at.z - way.z * back, spot.y + 0.7, 1.2);
        if (hit) return at.fromArray(hit.point);
      }
      return at;
    });
    const to = new Vector3(spot.x, (left.y + right.y) / 2 + FRAME.hip - 0.1, spot.z);
    const height = Math.max(0, to.y - path.y);
    this.haul = {
      from: path.clone(),
      over: new Vector3(path.x - way.x * 0.12, to.y + 0.1, path.z - way.z * 0.12),
      to,
      seconds: 1.7 + 0.32 * height,
      holds: [holds[0] ?? to, holds[1] ?? to],
      feet: [left, right],
      time: 0,
    };
    this.wall.set(-way.x, 0, -way.z);
    this.mode = 'haul';
    this.stepping = false;
    this.pushed = this.crouch = 0;
    for (const [i, hand] of this.hands.entries()) this.seize(hand, this.haul.holds[i] ?? to, Y);
    return true;
  }

  /** Over the edge: up on its hands, one foot onto the top, then the other. */
  private heave(dt: number): void {
    const { haul, path, velocity, feet } = this;
    if (!haul) return;
    haul.time = Math.min(1, haul.time + dt / haul.seconds);
    const { time } = haul;
    const t = smooth(time, 0.14, 0.98) * 0.55 + clamp((time - 0.14) / 0.84, 0, 1) * 0.45;
    a.copy(path);
    path
      .copy(haul.from)
      .multiplyScalar((1 - t) ** 2)
      .addScaledVector(haul.over, 2 * t * (1 - t))
      .addScaledVector(haul.to, t * t);
    // It hangs for a moment before it comes up, and sinks into its knees at the end.
    path.y -= 0.16 * Math.sin(Math.PI * clamp(time / 0.2, 0, 1));
    path.y -= 0.34 * Math.sin(Math.PI * clamp((time - 0.72) / 0.28, 0, 1));
    velocity.copy(path).sub(a).divideScalar(dt);
    this.floor = path.y - FRAME.hip;
    this.push.setScalar(0);
    for (const [i, foot] of feet.entries()) {
      const start = foot.side > 0 ? 0.4 : 0.66;
      const there = foot.down && foot.at.distanceTo(haul.feet[i] ?? path) < 0.05;
      if (!there && foot.down && (time > start || this.stretch(foot) > LEG)) this.raise(foot, 0.35);
      if (!foot.down && time > start) {
        foot.time = Math.min(1, foot.time + dt / (haul.seconds * 0.26));
        const to = haul.feet[i] ?? path;
        if (foot.task !== 'swing') this.raise(foot, 0.35);
        const s = foot.time;
        foot.at.lerpVectors(foot.from, to, smooth(s, 0.25, 1));
        foot.at.y = mix(foot.from.y, to.y, smooth(s, 0, 0.7)) + 0.4 * Math.sin(Math.PI * s);
        foot.normal.lerp(Y, ease(9, dt)).normalize();
        foot.yaw = away(0, foot.yaw + away(foot.yaw, this.toed(foot)) * ease(8, dt));
        foot.pitch += (0 - foot.pitch) * ease(8, dt);
        foot.lift = Math.sin(Math.PI * s);
        if (s >= 1) {
          foot.goal.copy(to);
          foot.facing.copy(Y);
          this.plant(foot, 0.9);
        }
      } else if (!foot.down) this.dangle(foot, dt, -1.7, 0.1, 0.4);
    }
    if (time < 1) return;
    this.haul = null;
    this.mode = 'stand';
    this.stepping = true;
    this.beat = 0;
    velocity.set(0, -0.6, 0);
    for (const hand of this.hands) this.letGo(hand);
  }

  // ----------------------------------------------------------------------------------- Climbing

  /** On a wall, with hands and feet in it by turns. */
  private scale(
    dt: number,
    pilot: Pilot | null,
    { powered, sound }: { readonly powered: boolean; readonly sound: boolean },
  ): void {
    const { path, velocity, wall, land } = this;
    if (pilot?.drop || pilot?.rise) {
      // One good shove with both legs.
      velocity
        .copy(wall)
        .setY(0)
        .normalize()
        .multiplyScalar(pilot.rise ? 1.6 : 2.6);
      velocity.y = pilot.rise ? (this.wet > 0 ? 2.4 : 4) : 0.6;
      this.shy = pilot.rise ? 0.7 : 1.1;
      this.loosen(this.wet > 0 ? 'sink' : 'air');
      return;
    }
    const inward = this.inward.copy(wall).negate();
    const up = this.upward.copy(Y).addScaledVector(wall, -wall.y).normalize();
    const right = this.across.crossVectors(inward, up).normalize();
    const pace =
      CLIMB *
      (powered ? 1 : 0.34) *
      (sound ? 1 : 0.6) *
      (pilot?.fast && powered ? 1.35 : pilot?.quiet ? 0.6 : 1);
    let [rise, side] = [0, 0];
    if (pilot && (pilot.forward || pilot.right)) {
      // Towards the wall is up, whichever way the pilot happens to look along it.
      const towards = Math.cos(away(this.heading, pilot.yaw));
      rise = pilot.forward * (towards > -0.3 ? 1 : -1);
      side = pilot.right * (towards > -0.3 ? 1 : -1);
      const length = Math.max(1, Math.hypot(rise, side));
      rise /= length;
      side /= length;
    }

    // Where the wall is, at the hips and at the chest.
    const chest = a.copy(path).addScaledVector(up, 1.15);
    const high = land.ray(tuple(chest), tuple(inward), 3.4);
    const low = land.ray(tuple(path), tuple(inward), 3.4);
    if (!high && !low) {
      if (this.mount(this.route.copy(inward).setY(0).normalize())) return;
      this.shy = 0.6;
      this.loosen(this.wet > 0 ? 'sink' : 'air');
      return;
    }
    if (rise > 0 && (!high || high.normal[1] > STEEP || high.distance > 2.2 || this.charged <= 0)) {
      this.charged = 0.2;
      if (this.mount(this.route.copy(inward).setY(0).normalize())) return;
      if (!high) rise = 0;
    }
    this.charged -= dt;
    const normal = b.setScalar(0);
    for (const hit of [high, low])
      if (hit && hit.normal[1] > -0.75)
        normal.add(c.fromArray(hit.normal).divideScalar(0.4 + hit.distance));
    // Rock that juts out over it is climbed round, if there is a way round. Any other roof stops it.
    const juts = rise > 0 && !!land.ray(tuple(chest), tuple(up), 1.75);
    const out = d.copy(wall).setY(0).normalize();
    const round = juts && this.clears(chest, out);
    if (juts && !round) rise = 0;
    if (round) wall.lerp(out, ease(6, dt)).normalize();
    else if (normal.lengthSq() > 0.01) wall.lerp(normal.normalize(), ease(3.2, dt)).normalize();
    const gap = Math.min(high?.distance ?? 9, low?.distance ?? 9);
    if (round) {
      path.addScaledVector(out, 1.1 * dt);
      rise *= 0.35;
    }
    if (side) {
      const next = c.copy(chest).addScaledVector(right, Math.sign(side) * 1.1);
      if (!land.ray(tuple(next), tuple(inward), 3.2)) side = 0;
      const beside = d.copy(right).multiplyScalar(Math.sign(side));
      if (side && land.ray(tuple(chest), tuple(beside), 1.9)) side = 0;
    }
    if (rise < 0) {
      const foot = this.under(path.x, path.z, path.y, FRAME.hip + 0.1);
      if (foot && foot.normal[1] > STEEP) {
        this.shy = 0.5;
        this.touchdown(foot, 0);
        return;
      }
    }

    // It goes up in pulls. Between two of them it hangs on its arms.
    const pull = 0.5 + 0.95 * Math.sin(Math.PI * ((this.beat * 2) % 1)) ** 2;
    const speed = c
      .copy(up)
      .multiplyScalar(rise * pace * pull)
      .addScaledVector(right, side * pace * 0.8 * pull);
    velocity.lerp(speed, ease(7, dt));
    path.addScaledVector(velocity, dt);
    path.addScaledVector(wall, clamp((CLOSE - gap) * 3.4, round ? 0 : -1.4, 2.6) * dt);
    this.push.setScalar(0);
    this.floor = path.y - FRAME.hip;

    const moves = Math.abs(rise) + Math.abs(side);
    if (moves) this.beat = (this.beat + (dt * pace) / HOLDS) % 1;
    const lead = this.route.copy(up).multiplyScalar(rise).addScaledVector(right, side);
    for (const [limb, hand, after] of this.turns) {
      const due = moves > 0 && (this.beat - after + 1) % 1 < 0.12;
      const root = this.spot.copy(path);
      root
        .addScaledVector(up, hand ? 2.05 : -1.28)
        .addScaledVector(right, limb.side * (hand ? 1.05 : 0.78));
      const drift = b.copy(limb.at).sub(root);
      const far = Math.hypot(drift.dot(up), drift.dot(right));
      const lost = !limb.down && limb.time >= 1;
      if (limb.time >= 1 && (lost || (due && far > 0.3) || far > 1.25)) {
        const grip = this.holdAt(root, lead, hand ? 0.62 : 0.5, inward);
        if (grip) this.take(limb, hand, grip, inward, up);
        else if (!limb.down) limb.task = hand ? 'reach' : 'hang';
      }
      if (!hand) this.stepUp(limb, dt, powered ? 0.42 : 0.9);
    }
    if (!pilot && Math.abs(velocity.y) < 0.01) {
      this.still += dt;
      if (this.still > 2) this.asleep = true;
    } else this.still = 0;
  }
  /** Whether there is open space above a little further out from the wall. */
  private clears(chest: Vector3, out: Vector3): boolean {
    if (this.land.ray(tuple(chest), tuple(out), JUT + 0.3)) return false;
    const { x, y, z } = this.spot.copy(chest).addScaledVector(out, JUT);
    return !this.land.ray([x, y, z], UP, 2.6);
  }
  /** Rock for one hand or foot, ahead of where it belongs if there is any there. */
  private holdAt(root: Vector3, lead: Vector3, far: number, inward: Vector3): Strike | null {
    for (const share of [1, 0.5, 0, -0.5]) {
      const from = a.copy(root).addScaledVector(lead, far * share);
      const hit = this.land.ray(tuple(from), tuple(inward), 2.5);
      if (hit) return hit;
    }
    return null;
  }
  private take(limb: Member, hand: boolean, grip: Strike, inward: Vector3, up: Vector3): void {
    const { normal, point } = grip;
    if (hand) {
      this.seize(limb, a.fromArray(point), b.fromArray(normal));
      return;
    }
    // Toes into the wall, and the sole half against it.
    this.raise(limb, 0.3);
    limb.facing
      .copy(up)
      .multiplyScalar(0.82)
      .addScaledVector(b.fromArray(normal), 0.57)
      .normalize();
    limb.goal.fromArray(point).addScaledVector(inward, -0.72).addScaledVector(up, -0.18);
  }
  private stepUp(foot: Member, dt: number, seconds: number): void {
    if (foot.task === 'hang') this.dangle(foot, dt, -1.75, 0.05, 0.3);
    if (foot.time >= 1) return;
    foot.time = Math.min(1, foot.time + dt / seconds);
    const { time } = foot;
    foot.at.lerpVectors(foot.from, foot.goal, smooth(time, 0.05, 0.95));
    foot.at.addScaledVector(this.wall, 0.34 * Math.sin(Math.PI * time));
    foot.normal.lerpVectors(foot.left, foot.facing, smooth(time)).normalize();
    foot.yaw = away(0, foot.yaw + away(foot.yaw, this.waist) * ease(10, dt));
    foot.pitch += (0 - foot.pitch) * ease(10, dt);
    foot.lift = Math.sin(Math.PI * time);
    if (time < 1) return;
    foot.at.copy(foot.goal);
    foot.down = true;
    foot.lift = 0;
    foot.press = 0.6;
    foot.task = 'hold';
    this.report(foot, 0.35);
  }

  // ---------------------------------------------------------------------------------- Falling

  /** Off the ground, with nothing to stand on. */
  private loosen(mode: 'air' | 'sink' | 'float'): void {
    this.mode = mode;
    this.haul = null;
    this.stepping = false;
    this.crouch = this.pushed = this.stunned = this.still = 0;
    for (const foot of this.feet) {
      foot.down = false;
      foot.task = 'hang';
      foot.time = 1;
      this.free(foot, this.hip, this.pelvis);
    }
    for (const hand of this.hands) if (hand.task !== 'hang') this.letGo(hand);
  }

  private fly(
    dt: number,
    pilot: Pilot | null,
    traits: WalkerTraits,
    { powered, sound }: { readonly powered: boolean; readonly sound: boolean },
  ): void {
    const { path, velocity, want, land } = this;
    const thrust = traits.thrust ?? 1;
    const wet = this.wet;
    const deep = smooth(wet, 0, 0.9);
    const asked = want.length();
    if (this.buoyed && wet > 0) this.mode = 'float';
    else this.mode = wet > 0 ? 'sink' : 'air';

    // Up and down.
    let lift = -GRAVITY * (1 - deep);
    if (wet > 0) {
      const thrown = Math.max(0, -velocity.y - PLUNGE) + Math.max(0, velocity.y - LIFT * thrust);
      let goal = pilot?.drop ? -PLUNGE : -SINK * (powered ? 1 : 1.15);
      if (this.buoyed) goal = pilot?.drop ? -VENT : clamp((wet - DRAUGHT) * 1.6, -1.2, 2.9);
      if (pilot?.rise && powered) {
        goal = LIFT * thrust * smooth(wet, 0.1, 0.9);
        this.jets = 1;
      }
      lift += deep * ((goal - velocity.y) * 1.7 - Math.sign(velocity.y) * thrown * thrown * 0.35);
    } else if (pilot?.rise && powered && this.reserve > 0) {
      this.reserve = Math.max(0, this.reserve - dt / (RESERVE * thrust));
      this.jets = 1;
      lift += 9.6 * Math.min(1.12, thrust);
    }

    // Before it lands it burns off what its legs should not have to take.
    const drop = Math.max(0, -velocity.y);
    if (wet <= 0 && drop > SETDOWN && powered && !pilot?.drop) {
      const ground = this.under(path.x, path.z, path.y, 90);
      const room = Math.max(0.3, (ground?.distance ?? 90) - FRAME.hip);
      const water = ground ? land.water(path.x, ground.point[1] + 1.4, path.z) : 0;
      const need = (drop ** 2 - SETDOWN ** 2) / (2 * room);
      if (!water && need > 11.5) {
        const burn = Math.min(GRAVITY + need * 1.12, GRAVITY + 17);
        lift += burn;
        this.jets = burn / (GRAVITY + 17);
      }
    }
    velocity.y = clamp(velocity.y + lift * dt, -60, 14);

    // Along: slowly through water, and hardly at all through air.
    const push = c.copy(want).setY(0);
    if (asked)
      push.setLength(Math.min(asked, wet > 0 ? SWIM * (powered ? 1 : 0.4) : Math.max(asked, 3)));
    const flat = d.set(velocity.x, 0, velocity.z);
    const hold = wet > 0 ? (asked ? 1.5 : 0.9) : asked ? 0.7 * (0.35 + this.jets) : 0.03;
    const change = push.sub(flat).multiplyScalar(ease(hold, dt));
    this.push.copy(change).divideScalar(dt).clampLength(0, 4);
    velocity.add(change);
    if (asked && wet > 0 && powered) this.jets = Math.max(this.jets, 0.35);

    // Nothing is passed through, however fast it goes.
    const fast = velocity.length() * dt;
    if (fast > 0.2) {
      const way = a.copy(velocity).normalize();
      const middle: Vec3 = [path.x, path.y + 0.4, path.z];
      const hit = land.ray(middle, tuple(way), fast + 1.1);
      if (hit && hit.normal[1] < STEEP) {
        const into = velocity.dot(b.fromArray(hit.normal));
        if (into < 0) {
          this.bump(-into, traits);
          velocity.addScaledVector(b, -into * 1.05);
        }
      }
    }
    path.addScaledVector(velocity, dt);
    this.floor = path.y - FRAME.hip;

    if (pilot && !pilot.drop && !pilot.rise && asked && this.shy <= 0 && !this.buoyed) {
      const way = d.copy(want).normalize();
      const wall = land.ray([path.x, path.y + 0.7, path.z], tuple(way), 2);
      if (wall && wall.normal[1] < STEEP && wall.normal[1] > -0.6) {
        const faces = -(wall.normal[0] * way.x + wall.normal[2] * way.z);
        if (faces > 0.4 && velocity.y > -9) {
          this.wall.fromArray(wall.normal);
          if (this.mount(way)) return;
          this.cling(wall);
          return;
        }
      }
    }

    const reach = FRAME.hip + 0.04 + Math.max(0, -velocity.y) * dt;
    const ground = this.under(path.x, path.z, path.y + 0.6, reach + 0.6);
    if (ground && velocity.y <= 0.4) {
      if (ground.normal[1] >= STEEP) {
        const shallow = wet <= 0 || land.water(path.x, ground.point[1], path.z) < 3.3;
        // Its tanks are full again by the time that it stands, unless they no longer hold.
        if (!this.buoyed || shallow || (pilot?.drop && sound)) {
          this.buoyed = false;
          this.comeDown(ground, traits);
          return;
        }
        path.y = Math.max(path.y, ground.point[1] + FRAME.hip);
        velocity.y = Math.max(0, velocity.y);
      } else this.slide(ground, pilot);
    }
    this.trail(dt, ground, traits);
  }

  /** Down on ground that is too steep to stand on: hands into it, or else down along it. */
  private slide(ground: Strike, pilot: Pilot | null): void {
    const { velocity, path } = this;
    const normal = b.fromArray(ground.normal);
    const into = velocity.dot(normal);
    if (into < 0) velocity.addScaledVector(normal, -into);
    path.y = Math.max(path.y, ground.point[1] + FRAME.hip * 0.8);
    if (pilot?.drop || this.shy > 0 || normal.y < 0.05) return;
    // Backed up against the slope, there is always something to hold on to.
    const inward = c.copy(normal).negate();
    const chest = this.land.ray([path.x, path.y + 0.8, path.z], tuple(inward), 3.2);
    if (chest && chest.normal[1] < STEEP) this.cling(chest);
  }

  /** Legs while there is nothing under them. */
  private trail(dt: number, ground: Strike | null, traits: WalkerTraits): void {
    const { velocity, path, wet } = this;
    const down = Math.max(0, -velocity.y);
    const look = 0.8 + down * 0.45;
    const near = ground ?? this.under(path.x, path.z, path.y, FRAME.hip + look);
    const ready = near ? 1 - smooth(near.distance, FRAME.hip, FRAME.hip + look) : 0;
    const hard = down > HARD && !!near && wet <= 0 && traits.wear >= 0;
    const rising = smooth(velocity.y, 0.5, 3);
    for (const foot of this.feet) {
      const kick = Math.sin(this.age * (wet > 0 ? 1.5 : 2.4) + (foot.side > 0 ? 0 : Math.PI));
      const fold = mix(wet > 0 ? -1.72 : -1.6, -1.95, rising);
      const stagger = foot.side > 0 ? 0.3 : -0.35;
      const y = mix(fold + 0.08 * kick, hard ? -1.8 : -2.02, ready);
      const z = mix(
        0.12 * kick - (wet > 0 ? 0.05 : stagger * 0.7) - 0.38 * rising,
        stagger * (hard ? 1 : 0.3),
        ready,
      );
      this.dangle(foot, dt, y, z, mix(0.42 + 0.3 * rising, -0.05, ready));
    }
  }
  /** A foot that hangs from the hips: metres below them and ahead of them, and how far its toes drop. */
  private dangle(foot: Member, dt: number, down: number, ahead: number, droop: number): void {
    if (foot.task !== 'hang') {
      foot.task = 'hang';
      foot.down = false;
      this.free(foot, this.hip, this.pelvis);
    }
    q.setFromAxisAngle(Y, this.waist);
    this.float(foot, a.set(foot.side * 0.92, down, -ahead), dt, 5.2, 0.62);
    foot.at.copy(foot.own).applyQuaternion(q).add(this.path);
    foot.normal.lerp(Y, ease(4, dt)).normalize();
    foot.yaw = away(0, foot.yaw + away(foot.yaw, this.toed(foot)) * ease(5, dt));
    foot.pitch += (droop - foot.pitch) * ease(5, dt);
    foot.lift = 1;
    foot.press = 0;
    foot.toes.fill(-0.18);
  }

  /** Its feet meet the ground, and all that weight comes down on them. */
  private comeDown(ground: Strike, traits: WalkerTraits): void {
    const speed = Math.max(0, -this.velocity.y);
    this.touchdown(ground, speed);
    if (speed <= HARD) return;
    this.stunned = 0.75 + Math.min(0.6, (speed - HARD) * 0.06);
    this.knock = speed;
    if (speed > SOUND) this.harm = Math.min(0.3, (speed - SOUND) * 0.012 * traits.wear);
  }
  private touchdown(ground: Strike, speed: number): void {
    const { path, velocity, feet } = this;
    this.floor = ground.point[1];
    path.y = Math.max(path.y, this.floor + 1.3);
    this.mode = 'stand';
    const hard = speed > HARD;
    if (hard) this.bow = 0.3;
    for (const hand of this.hands) if (hand.task === 'hold') this.letGo(hand);
    for (const foot of feet) {
      const spot = this.home(foot, path, this.waist, c);
      // It comes down on the feet as they are, if there is ground under them.
      if (!hard) spot.lerp(foot.at, 0.7);
      spot.addScaledVector(velocity, hard ? 0 : 0.05);
      const hit = this.foothold(spot, this.floor) ?? ground;
      foot.goal.fromArray(hit.point);
      foot.facing.fromArray(hit.normal);
      if (hit === ground) this.home(foot, path, this.waist, foot.goal).setY(ground.point[1]);
      this.plant(foot, 0.6 + speed * 0.19);
      foot.pitch = 0;
    }
    velocity.y = -Math.min(speed * 0.85, 7);
    velocity.x *= 0.6;
    velocity.z *= 0.6;
    this.lean.speed += 0.12 * speed;
    this.stepping = false;
    if (speed > SETDOWN + 0.6) this.knock = speed;
  }

  // -------------------------------------------------------------------------------- The body

  /** Keeps the body out of walls and roofs, and gives the jets back their reserve. */
  private carry(dt: number): void {
    const { path, velocity, land } = this;
    if (!this.climbing) {
      const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)];
      // At the shoulders all the way round, and at the hips for what is too low for them.
      for (const [height, scale] of [
        [0.95, 1],
        [-0.72, 0.6],
      ] as const) {
        const from: Vec3 = [path.x, path.y + height, path.z];
        if (height < 0 && path.y + height < this.floor + STEP_UP + 0.1) continue;
        for (const { x, z, metres } of reaches) {
          const way: Vec3 = [cos * x + sin * z, 0, -sin * x + cos * z];
          const hit = land.ray(from, way, metres * scale);
          if (!hit || (hit.normal[1] > STEEP && height < 0)) continue;
          const deep = metres * scale - hit.distance;
          // The back of a face, seen from inside the rock, pushes the way it was come from.
          const facing = -(hit.normal[0] * way[0] + hit.normal[2] * way[2]);
          const out = Math.min(deep, 0.6) * ease(16, dt);
          const [nx, nz] = facing > 0.2 ? [hit.normal[0], hit.normal[2]] : [-way[0], -way[2]];
          const long = Math.hypot(nx, nz) || 1;
          path.x += (nx / long) * out;
          path.z += (nz / long) * out;
          const into = (velocity.x * nx + velocity.z * nz) / long;
          if (into < 0) {
            velocity.x -= (nx / long) * into;
            velocity.z -= (nz / long) * into;
          }
        }
      }
      const roof = land.ray([path.x, path.y, path.z], UP, 2.05);
      if (roof && this.bow < 0.5) {
        const deep = 2.05 - roof.distance;
        if (this.mode === 'air' || this.mode === 'sink' || this.mode === 'float')
          path.y -= Math.min(deep, 0.3);
        if (velocity.y > 0) velocity.y *= 0.5;
        // Too low even for bent knees: back the way it came.
        if (deep > 0.2 && this.mode === 'walk') velocity.multiplyScalar(0.6);
      }
    }
    const grounded = this.mode === 'stand' || this.mode === 'walk' || this.mode === 'kneel';
    if (grounded || this.climbing) this.reserve = Math.min(1, this.reserve + dt * 0.45);
    if (this.mode === 'stand' || this.mode === 'walk') {
      const flat = Math.hypot(velocity.x, velocity.z);
      if (this.bow === 0) this.mode = this.stepping && flat > 0.25 ? 'walk' : 'stand';
    }
  }
  private bump(speed: number, traits: WalkerTraits): void {
    this.knock = Math.max(this.knock, speed);
    if (speed > SOUND) this.harm = Math.min(0.3, (speed - SOUND) * 0.012 * traits.wear);
  }

  private facing(turn: Quaternion): number {
    a.set(0, 0, -1).applyQuaternion(turn);
    return Math.atan2(-a.x, -a.z);
  }

  /** How everything above the legs lies, from what the legs do and what the pilot asks. */
  private compose(dt: number, pilot: Pilot | null): void {
    const { velocity, path, feet, push } = this;
    const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)];
    const grounded = this.mode === 'stand' || this.mode === 'walk' || this.mode === 'kneel';
    const [left, right] = feet;
    const bow = smooth(this.bow);

    // Into the push, against the brakes, and into the hill.
    const ahead = -push.x * sin - push.z * cos;
    const across = push.x * cos - push.z * sin;
    let lean =
      clamp(ahead * 0.1, -0.22, 0.26) +
      0.028 * Math.max(0, this.pace) +
      0.1 * smooth(this.pace, 3.7, 5.2);
    let tilt =
      (clamp(across * 0.045, -0.13, 0.13) - 0.05 * this.turning * Math.min(1, this.pace / 3)) *
      (1 - 0.7 * this.calm);
    if (grounded) {
      lean += clamp(this.grade(), -0.6, 1) * 0.46 * (1 - bow) + 0.18 * bow;
      lean += 0.18 * smooth(this.crouch, 0, 0.12);
      lean += 0.55 * smooth(this.stunned, 0, 0.35);
      if (pilot && !bow) lean += this.stoop(pilot);
    } else if (this.haul) lean = 0.62 * Math.sin(Math.PI * smooth(this.haul.time, 0.1, 1)) ** 1.2;
    else if (this.mode === 'climb') lean = Math.asin(clamp(this.wall.y, -0.8, 0.8)) * 0.9 - 0.04;
    else {
      lean = clamp(this.pace * 0.09, -0.25, 0.34) + (this.mode === 'sink' ? 0.1 : 0.06);
      lean -= this.mode === 'float' ? 0.3 : 0;
    }
    if (this.mode === 'climb') tilt = 0.05 * Math.sin(this.beat * Math.PI * 2);
    this.look.step(pilot && grounded && !bow ? clamp(-pilot.pitch, -0.7, 1.2) * 0.17 : 0, dt);
    this.lean.step(lean, dt);
    this.tilt.step(tilt, dt);

    // The hips drop on the side that swings, and the weight goes over the foot that stays.
    const swings = grounded ? right.lift - left.lift : 0;
    const moving = Math.min(1, Math.hypot(velocity.x, velocity.z) / 3);
    const loose = this.climbing ? 0.09 * Math.sin(this.beat * Math.PI * 2) : 0;
    const lively = 1 - this.calm;
    this.drop.step((-swings * (0.055 + 0.04 * moving) + loose) * lively, dt);
    this.sway.step(
      (-swings * (0.13 - 0.05 * smooth(this.speed, 3.6, 5.2)) - loose * 1.2) * lively,
      dt,
    );
    const [wx, wz] = [-Math.sin(this.waist), -Math.cos(this.waist)];
    const stride = grounded ? (right.at.x - left.at.x) * wx + (right.at.z - left.at.z) * wz : 0;
    this.twist.step(clamp(stride * (bow ? 0.03 : 0.125), -0.24, 0.24), dt);

    this.pelvis.setFromAxisAngle(Y, this.waist + this.twist.value);
    q.setFromAxisAngle(Z, this.drop.value + this.tilt.value * 0.4);
    this.pelvis.multiply(q);
    q.setFromAxisAngle(X, -(this.lean.value + this.look.value) * (this.climbing ? 0.85 : 0.4));
    this.pelvis.multiply(q);

    // The body turns against the hips, as anybody's does.
    this.turn.setFromAxisAngle(Y, this.heading - this.twist.value * 0.42 + ROUND * this.round);
    this.turn.multiply(q.setFromAxisAngle(X, -(this.lean.value + this.look.value)));
    this.turn.multiply(q.setFromAxisAngle(Z, -this.tilt.value - this.drop.value * 0.42));
    this.hip.copy(path);
    this.hip.x += Math.cos(this.waist) * this.sway.value;
    this.hip.z -= Math.sin(this.waist) * this.sway.value;
    this.position.set(0, -FRAME.hip, 0).applyQuaternion(this.turn).add(this.hip);

    // Whatever jolts the seat only reaches their eyes over the next moment.
    for (const [i, spring] of this.head.entries()) {
      const jolt = (velocity.getComponent(i) - this.before.getComponent(i)) / dt;
      spring.step(clamp(jolt / (i === 1 ? 81 : 49), -2, 2), dt);
    }
  }
  /** Down on its hams for what lies low, with the shoulder that does the work in front. */
  private bend(dt: number, pilot: Pilot | null): void {
    const { path, velocity } = this;
    const grounded = this.mode === 'stand' || this.mode === 'walk';
    const job = pilot && grounded && this.bow === 0 ? (pilot.work ?? pilot.grasp) : null;
    let [low, round] = [0, 0];
    if (job) {
      const [x, y, z] = job;
      const slow = 1 - smooth(Math.hypot(velocity.x, velocity.z), 0.8, 2.4);
      low = slow * smooth(this.floor + FRAME.shoulder - y, 1.1, 2.7);
      // With both arms at it, neither shoulder goes first.
      const both = pilot?.work && pilot.grasp;
      round = both ? 0 : smooth(Math.hypot(x - path.x, z - path.z), 1.2, 2.4);
      if (!pilot?.work) round *= -1;
    }
    this.bent += (low - this.bent) * ease(3.6, dt);
    this.round += (round - this.round) * ease(4, dt);
  }
  /** It bends down to what lies low, and leans over to what is further off than its arm. */
  private stoop({ work, grasp }: Pilot): number {
    const job = work ?? grasp;
    if (!job) return 0;
    const [x, y, z] = job;
    const flat = Math.hypot(x - this.path.x, z - this.path.z);
    const drop = this.path.y + FRAME.shoulder - FRAME.hip - y;
    return (
      0.62 *
      smooth(Math.hypot(flat, Math.max(0, drop)), ARM - 0.1, ARM + 1.1) *
      Math.min(1, 0.4 + drop * 0.3)
    );
  }
  /** How steeply it is going up: metres for each metre ahead of it. */
  private grade(): number {
    const [first, second] = this.feet;
    const [x, z] = [-Math.sin(this.heading), -Math.cos(this.heading)];
    let sum = 0;
    for (const { normal } of [first, second])
      sum -= (normal.x * x + normal.z * z) / Math.max(0.4, normal.y) / 2;
    return sum;
  }

  // -------------------------------------------------------------------------------- The arms

  /** Where a hand hangs when it has nothing to do, in the suit's own frame, and how it points. */
  private rest(hand: Member, into: Vector3, along: Vector3): void {
    const { side } = hand;
    const [left, right] = this.feet;
    const bow = smooth(this.bow);
    if (this.mode === 'air' || this.mode === 'sink' || this.mode === 'float') {
      const slow = Math.sin(this.age * 1.1 + side);
      const rising = smooth(this.velocity.y, 0.3, 3);
      const fall = this.mode === 'air' ? smooth(-this.velocity.y, 3, 9) : 0.55;
      into.set(
        side * mix(mix(2.15, 2.75, fall), 1.95, rising),
        mix(mix(1.75, 2.7, fall) + 0.1 * slow, 1.15, rising),
        mix(-0.95 + 0.06 * slow, 0.42, rising),
      );
      along.set(side * mix(0.5, 0.1, rising), mix(-0.35, -0.95, rising), mix(-0.78, 0.2, rising));
      along.normalize();
      return;
    }
    // Each arm goes forward with the leg on the other side.
    const [x, z] = [-Math.sin(this.heading), -Math.cos(this.heading)];
    const stride = ((right.at.x - left.at.x) * x + (right.at.z - left.at.z) * z) * (1 - bow);
    const run = smooth(this.speed, 3.7, 5);
    const swing =
      clamp(-side * stride * mix(0.26, 0.5, run), mix(-0.85, -0.5, run), 0.85) + 0.1 + 0.12 * run;
    const long = mix(2.42, 1.95, run);
    into.set(
      side * mix(1.82, 1.66, run),
      FRAME.shoulder - long * Math.cos(swing) + 0.1 * run,
      -0.18 - long * Math.sin(swing) - 0.1 * run,
    );
    const bent = swing * 0.8 + mix(0.12, 0.75, run);
    along.set(side * -0.05, -Math.cos(bent), -Math.sin(bent)).normalize();
    if (!bow) return;
    // On one knee the right arm lies over the other.
    e.set(1.5, 1.95, -1.42);
    f.set(-0.18, -0.55, -0.82).normalize();
    if (side < 0) {
      e.set(-1.9, 1.3, -1.05);
      f.set(0, -0.96, -0.25).normalize();
    }
    into.lerp(e, bow);
    along.lerp(f, bow).normalize();
  }
  private free(limb: Member, origin: Vector3, turn: Quaternion): void {
    limb.own.copy(limb.at).sub(origin).applyQuaternion(r.copy(turn).invert());
    limb.pace.setScalar(0);
  }
  private letGo(hand: Member): void {
    hand.task = 'hang';
    hand.down = false;
    hand.time = 1;
    hand.press = 0;
    this.free(hand, this.position, this.turn);
  }
  /** A heavy thing on a long joint: it comes late, and goes a little too far. */
  private float(limb: Member, goal: Vector3, dt: number, rate: number, damping: number): void {
    const { own, pace } = limb;
    pace.addScaledVector(goal.sub(own), rate * rate * dt);
    pace.multiplyScalar(1 / (1 + 2 * damping * rate * dt));
    own.addScaledVector(pace, dt);
  }
  /** Reaches for a place that does not move, and holds on to it. */
  private seize(hand: Member, at: Vector3, normal: Vector3): void {
    hand.from.copy(hand.at);
    hand.goal.copy(at);
    hand.facing.copy(normal);
    hand.left.copy(hand.along);
    hand.time = 0;
    hand.down = false;
    hand.press = 0;
    hand.task = 'reach';
  }

  private reach(dt: number, pilot: Pilot | null, powered: boolean): void {
    const { turn, position } = this;
    for (const hand of this.hands) {
      const wanted =
        pilot && !this.climbing && this.bow < 0.5
          ? hand.side > 0
            ? pilot.work
            : pilot.grasp
          : null;
      const root = this.shoulder(hand.side, d);
      if (wanted && powered) {
        // To the work, or as near to it as the arm goes.
        const way = a.fromArray(wanted).sub(root);
        const far = way.length() || 1;
        way.divideScalar(far);
        const most = ARM + FRAME.hand - 0.05;
        const end = b.copy(root).addScaledVector(way, Math.min(far, most));
        if (hand.task !== 'work' && hand.task !== 'grasp') {
          hand.task = hand.side > 0 ? 'work' : 'grasp';
          hand.down = false;
          hand.time = 1;
          hand.pace.setScalar(0);
        }
        // From a little below the shoulder, so that the elbow has somewhere to go.
        way.y += 0.12;
        hand.along.lerp(way, ease(7, dt)).normalize();
        c.copy(end).sub(hand.at);
        hand.pace.addScaledVector(c, 90 * dt).multiplyScalar(1 / (1 + 17 * dt));
        hand.at.addScaledVector(hand.pace, dt);
        // At the very end of the arm it makes do with the near side of what it is after.
        const near = far > most ? 0.6 : 0.3;
        const there = c.fromArray(wanted).distanceTo(hand.at) < near ? 1 : 0;
        hand.press += (there - hand.press) * ease(9, dt);
        hand.lift = 1 - hand.press;
        continue;
      }
      if (hand.task === 'work' || hand.task === 'grasp') this.letGo(hand);

      if (hand.task === 'hang' && this.brace(hand, root)) this.seize(hand, a, b);
      if (hand.task === 'reach' || hand.task === 'hold' || hand.task === 'brace') {
        const climbs = this.climbing;
        if (hand.time < 1) {
          hand.time = Math.min(
            1,
            hand.time + dt / (climbs ? (powered ? 0.44 : 0.95) : this.stunned ? 0.12 : 0.36),
          );
          const { time } = hand;
          hand.at.lerpVectors(hand.from, hand.goal, smooth(time, 0, 0.96));
          const out = Math.sin(Math.PI * time);
          hand.at.addScaledVector(hand.facing, 0.34 * out);
          if (climbs) hand.at.y += 0.16 * out;
          hand.lift = out;
          if (time >= 1) {
            hand.at.copy(hand.goal);
            hand.down = true;
            hand.lift = 0;
            hand.press = climbs ? 0.9 : 0.4;
            hand.task = climbs ? 'hold' : 'brace';
          }
        }
        hand.press += ((hand.down ? 0.35 : 0) - hand.press) * ease(5, dt);
        // Into the rock and a little down, like fingers over an edge.
        const way = a.copy(hand.facing).multiplyScalar(-0.8);
        b.copy(hand.at).sub(root).normalize();
        way.addScaledVector(b, 0.55).normalize();
        hand.along.lerp(way, ease(11, dt)).normalize();
        hand.normal.copy(hand.facing);
        const wrist = b.copy(hand.at).addScaledVector(hand.along, -FRAME.hand);
        const over = wrist.distanceTo(root) > ARM + 0.12;
        if (!climbs && (over || !this.leans(hand))) this.letGo(hand);
        continue;
      }
      this.rest(hand, b, c);
      const quick = this.mode === 'walk' ? mix(7.5, 11, smooth(this.speed, 3.6, 5)) : 5.4;
      this.float(hand, b, dt, quick, 0.62);
      hand.at.copy(hand.own).applyQuaternion(turn).add(position);
      c.applyQuaternion(turn);
      hand.along.lerp(c, ease(9, dt)).normalize();
      hand.normal.set(0, 1, 0);
      hand.lift = 1;
      hand.press = 0;
    }
  }
  /** It wants a hand on the ground: on one knee, or on a slope that is nearly a wall. */
  private leans(hand: Member): boolean {
    if (this.bow > 0) return hand.side < 0 && (this.stunned > 0 || this.bow > 0.55);
    return this.mode !== 'air' && this.mode !== 'sink' && this.grade() > 0.52;
  }
  /** Ground for a hand to lean on. Leaves the place in `a` and its normal in `b`. */
  private brace(hand: Member, root: Vector3): boolean {
    if (!this.leans(hand)) return false;
    const kneels = this.bow > 0;
    if (kneels && this.bow < 0.7 && this.stunned <= 0) return false;
    if (!kneels && hand.side < 0 === this.beat % 1 > 0.5) return false;
    const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)];
    const [ahead, wide] = kneels ? [1.25, 0.34] : [1.15, 0.25];
    const spot = c.copy(root);
    spot.x += -sin * ahead + cos * hand.side * wide;
    spot.z += -cos * ahead - sin * hand.side * wide;
    const hit = this.under(spot.x, spot.z, root.y, 3.6);
    if (!hit) return false;
    a.fromArray(hit.point);
    b.fromArray(hit.normal);
    return a.distanceTo(root) < ARM + FRAME.hand - 0.1;
  }

  // ------------------------------------------------------------------------------- What it costs

  private spend(
    dt: number,
    pilot: Pilot | null,
    traits: WalkerTraits,
    { powered }: { readonly powered: boolean },
  ): number {
    const flat = Math.hypot(this.velocity.x, this.velocity.z);
    let work = 0;
    if (this.mode === 'walk') {
      const pace = flat / Math.max(0.5, traits.speed);
      work = pace * (1 + 0.55 * smooth(pace, 1, 1.6)) * (1 + 0.8 * Math.max(0, this.grade()));
    } else if (this.climbing) work = this.velocity.length() > 0.1 ? 1.7 : 0.25;
    else if (this.bow > 0 && pilot) work = 1.2;
    const arms = this.hands.filter(({ task }) => task === 'work' || task === 'grasp').length;
    const goal = Math.min(1, work * 0.5 + this.jets * 0.75 + arms * 0.16);
    this.load += (goal - this.load) * ease(6, dt);
    let loud = this.load * 0.55;
    for (const { weight } of this.footfalls) loud = Math.max(loud, 0.34 * weight);
    this.noise = Math.min(1, Math.max(loud * traits.noise, this.noise * (1 - ease(4, dt))));
    if (!powered || !pilot) return 0;
    return (
      (IDLE + traits.drain * (work + (3.4 * this.jets) / (traits.thrust ?? 1) + 0.5 * arms)) * dt
    );
  }
}

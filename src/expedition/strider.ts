import { Quaternion, Vector3 } from 'three';
import type { GroundSample, Vec3 } from '../contracts';

/** What the driver is asking for on this step. */
export interface Wheel {
  /** Each from -1 to 1. */
  readonly forward: number;
  readonly right: number;
  readonly brake: boolean;
  readonly fast: boolean;
  readonly quiet: boolean;
}

/** What this rover can do once its modules are counted. */
export interface RoverTraits {
  /** Metres of water it can wade. */
  readonly depth: number;
  /** Metres per second on hard level ground. */
  readonly speed: number;
  /** Charge used each second at that speed. */
  readonly drain: number;
  readonly noise: number;
  readonly wear: number;
  /** 1 is the tread it was built with. */
  readonly grip: number;
}

export type GroundKind = GroundSample['kind'];

/** The land around the rover. Every ray is a unit vector. */
export interface Terrain {
  ray(from: Vec3, way: Vec3, metres: number): Strike | null;
  /** What it is made of here, and how wet: 1 is where water runs. */
  footing(x: number, y: number, z: number): { readonly kind: GroundKind; readonly damp: number };
  /** Metres of water over a point, or 0. */
  water(x: number, y: number, z: number): number;
  /** Is there land here to stand on? Off the chart there is none. */
  charted(x: number, z: number): boolean;
}
export interface Strike {
  readonly point: Vec3;
  readonly normal: Vec3;
  readonly distance: number;
}

/** How well each kind of ground holds a tread, and what it costs to roll over it. */
export const going: Readonly<Record<GroundKind, { readonly grip: number; readonly drag: number }>> =
  {
    rock: { grip: 1, drag: 0.25 },
    cave: { grip: 0.95, drag: 0.3 },
    cut: { grip: 0.9, drag: 0.22 },
    salt: { grip: 0.88, drag: 0.3 },
    soil: { grip: 0.82, drag: 0.55 },
    gravel: { grip: 0.8, drag: 0.6 },
    moss: { grip: 0.75, drag: 0.7 },
    sand: { grip: 0.68, drag: 1.3 },
    ash: { grip: 0.6, drag: 1.2 },
    mud: { grip: 0.48, drag: 2 },
  };

/** Metres from the middle of the axles: half the width between treads, and out to each axle. */
export const TRACK = 1.3;
export const AXLES = [-1.85, 0, 1.85] as const;
export const RADIUS = 0.55;
/** Half the body, and how far its floor pan and its roof are from the axles. */
export const BODY = { wide: 1.4, long: 2.62, belly: -0.14, roof: 2.76 } as const;
/** The most each wheel can hang down, and be pushed up, from where it stands at rest. */
const DROOP = 0.26;
const BUMP = 0.28;
const GRAVITY = 11;
const SPRING = 11.5;
const SAG = GRAVITY / (6 * SPRING);
const DAMPING = 1.7;
/** The cells hang low between the axles, so it takes a lot to tip it. */
const WEIGHT = new Vector3(0, 0.36, 0.05);
const INERTIA = new Vector3(2.4, 2.6, 1.15);
const PULL = 7.6;
const POWER = 27;
const ASTERN = 0.45;
const FAST = 1.4;
const QUIET = 0.45;
/** A flat cell still turns the wheels, on what the film on the roof gives. */
const LIMP = 0.16;
const LAME = 0.34;
const LOCK = 0.52;
/** Metres per second of sideways creep for each metre per second that a tread takes away. */
const GIVE = 4;
/** Speed lost in one knock that the frame takes without harm, in metres per second. */
const BUMPER = 3;
/** Charge used each second by the air, the instruments and the lights. */
const IDLE = 0.01;
export const LAMPS = 0.03;

const DOWN: Vec3 = [0, -1, 0];
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x));
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Where the hull would touch: how it sees a boulder, a wall or the roof of a cave. */
const { wide, long, belly, roof } = BODY;
const feelers: readonly (readonly [from: Vector3, way: Vector3, metres: number])[] = (
  [
    [-wide + 0.2, 0.2, -long],
    [wide - 0.2, 0.2, -long],
    [-wide + 0.2, 0.2, long],
    [wide - 0.2, 0.2, long],
    [0, 0.2, -long - 0.05],
    [0, 0.2, long + 0.05],
    [-wide, roof - 0.35, -long + 0.55],
    [wide, roof - 0.35, -long + 0.55],
    [-wide, roof - 0.35, long - 0.3],
    [wide, roof - 0.35, long - 0.3],
    [0, 1.3, -long],
    [0, 1.6, long],
    [-wide, 1.3, 0],
    [wide, 1.3, 0],
    [0, roof, -1.5],
    [0, roof, 1.7],
    [-0.9, belly, -0.95],
    [0.9, belly, -0.95],
    [-0.9, belly, 0.95],
    [0.9, belly, 0.95],
    [-TRACK - 0.24, 0, AXLES[0]],
    [TRACK + 0.24, 0, AXLES[0]],
    [-TRACK - 0.24, 0, AXLES[2]],
    [TRACK + 0.24, 0, AXLES[2]],
    [-TRACK, 0, AXLES[0] - RADIUS + 0.04],
    [TRACK, 0, AXLES[0] - RADIUS + 0.04],
    [-TRACK, 0, AXLES[2] + RADIUS - 0.04],
    [TRACK, 0, AXLES[2] + RADIUS - 0.04],
  ] as const
).map(([x, y, z], i) => {
  // Wheels feel along their own line. The body feels outward from its middle.
  const from = i >= 24 ? new Vector3(x, y, z * 0.6) : new Vector3(0, 0.9, clamp(z, -1.5, 1.5));
  if (i >= 20 && i < 24) from.set(x * 0.4, y + 0.5, z);
  if (i >= 16 && i < 20) from.set(x, 0.9, z);
  const way = new Vector3(x, y, z).sub(from);
  const metres = way.length();
  return [from, way.divideScalar(metres), metres] as const;
});

/** One wheel, for whoever draws it and hears it. */
export interface Hub {
  readonly x: number;
  readonly z: number;
  /** Metres that it is pushed up from its rest, or hangs below it. */
  lift: number;
  /** Radians to the right that it is turned. */
  steer: number;
  /** Radians it has rolled forward. */
  roll: number;
  /** It carries weight. */
  down: boolean;
  /** How much of its turning is spinning, 0 to 1. */
  slip: number;
  kind: GroundKind;
}
interface Contact {
  readonly at: Vector3;
  readonly normal: Vector3;
  readonly along: Vector3;
  readonly across: Vector3;
  deep: number;
  push: number;
  rub: number;
  rubToo: number;
}
interface Tread {
  readonly at: Vector3;
  readonly along: Vector3;
  readonly across: Vector3;
  weight: number;
  drive: number;
  side: number;
  hold: number;
}

/** Why it will not go on. */
export type Halt = 'water' | 'edge' | null;

export interface Pose {
  readonly position: Vec3;
  readonly turn: readonly [x: number, y: number, z: number, w: number];
}

/** Lifting itself over and round: from one pose to another, by its own arms. */
interface Heave {
  readonly from: Vector3;
  readonly to: Vector3;
  readonly turned: Quaternion;
  readonly turn: Quaternion;
  readonly rise: number;
  readonly seconds: number;
  time: number;
}

const [a, b, c, d] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [q, r] = [new Quaternion(), new Quaternion()];
const tuple = (v: Vector3): Vec3 => [v.x, v.y, v.z];
const UP = new Vector3(0, 1, 0);

/**
 * The Strider's motion: a sprung body on six wheels, over whatever land there is. It leans, slides,
 * climbs and falls by weight and grip alone, and gets itself back on its wheels. Knows nothing
 * about scenery, input or saves. The mass is 1, so every force here is an acceleration.
 */
export class Strider {
  /** The middle of its axles, not its weight. */
  readonly position = new Vector3();
  readonly turn = new Quaternion();
  /** Of its weight, in world axes. */
  readonly velocity = new Vector3();
  readonly spin = new Vector3();
  readonly hubs: readonly Hub[] = AXLES.flatMap((z) =>
    [-TRACK, TRACK].map((x): Hub => ({
      x,
      z,
      lift: 0,
      steer: 0,
      roll: 0,
      down: false,
      slip: 0,
      kind: 'rock',
    })),
  );
  /** Motor load from 0 to 1, and how far it carries. */
  load = 0;
  noise = 0;
  steer = 0;
  halt: Halt = null;
  /** Share of the hull that the knocks of the last step cost. */
  harm = 0;
  /** Speed lost in the hardest knock of the last step, in metres per second. */
  knock = 0;
  /** It stands still with its brakes on, and nothing needs working out. */
  asleep = false;
  private still = 0;
  /** Grip under its wheels, taken together. */
  private bite = 0.8;
  private hung = 0;
  /** How long it has pushed each way without getting anywhere, and from where. */
  private readonly tried = [0, 0];
  private readonly anchor = new Vector3();
  private over = 0;
  private heave: Heave | null = null;
  /** Where it last stood well, oldest first. */
  private readonly trail: { readonly at: Vector3; readonly turn: Quaternion }[] = [];
  private readonly fell = new Vector3(Infinity, 0, 0);
  private since = 0;
  private falls = 0;
  private readonly centre = new Vector3();
  private readonly contacts: Contact[] = [];
  private touching = 0;
  private readonly treads: readonly Tread[] = this.hubs.map(() => ({
    at: new Vector3(),
    along: new Vector3(),
    across: new Vector3(),
    weight: 0,
    drive: 0,
    side: 0,
    hold: 0,
  }));

  constructor(private readonly land: Terrain) {}

  /** Metres per second out of the nose. Backwards is negative. */
  get pace(): number {
    return this.velocity.dot(a.set(0, 0, -1).applyQuaternion(this.turn));
  }
  get speed(): number {
    return this.velocity.length();
  }
  get heading(): number {
    a.set(0, 0, -1).applyQuaternion(this.turn);
    // With its nose straight up or down, what was its roof tells which way it faces.
    if (Math.hypot(a.x, a.z) < 0.15)
      a.set(0, Math.sign(a.y) * 1, 0)
        .applyQuaternion(this.turn)
        .negate();
    return Math.atan2(-a.x, -a.z);
  }
  /** How upright it is: 1 is level, and -1 is on its roof. */
  get upright(): number {
    return 1 - 2 * (this.turn.x ** 2 + this.turn.z ** 2);
  }
  /** Being lifted by its own arms. */
  get righting(): boolean {
    return !!this.heave;
  }
  /** How far through that it is, 0 to 1. */
  get lifted(): number {
    return this.heave ? this.heave.time / this.heave.seconds : 0;
  }
  /** Wheels that carry weight. */
  get standing(): number {
    return this.hubs.reduce((sum, hub) => sum + Number(hub.down), 0);
  }

  capture(): Pose {
    const { x, y, z, w } = this.turn;
    return { position: tuple(this.position), turn: [x, y, z, w] };
  }
  /** Put down here, at rest. */
  place({ position, turn }: Pose): void {
    this.position.fromArray(position);
    this.turn.fromArray(turn).normalize();
    this.velocity.setScalar(0);
    this.spin.setScalar(0);
    this.asleep = false;
    this.still = this.hung = this.over = this.since = this.falls = 0;
    this.load = this.noise = this.steer = this.harm = this.knock = 0;
    this.halt = null;
    this.heave = null;
    this.trail.length = 0;
    this.fell.set(Infinity, 0, 0);
    this.weigh();
    for (const hub of this.hubs) {
      hub.steer = hub.slip = 0;
      this.feel(hub, this.treads[this.hubs.indexOf(hub)] as Tread, 0);
    }
  }
  wake(): void {
    this.asleep = false;
    this.still = 0;
  }

  private weigh(): void {
    this.centre.copy(WEIGHT).applyQuaternion(this.turn).add(this.position);
  }
  /** Velocity of a point, given from the middle of the weight. */
  private moving(at: Vector3, out: Vector3): Vector3 {
    return out.crossVectors(this.spin, at).add(this.velocity);
  }
  /** What a turning push does to its spin. */
  private twist(v: Vector3): Vector3 {
    return v
      .applyQuaternion(q.copy(this.turn).conjugate())
      .divide(INERTIA)
      .applyQuaternion(this.turn);
  }
  /** Mass that a push along `way` at this point has to move. */
  private mass(at: Vector3, way: Vector3): number {
    this.twist(c.crossVectors(at, way));
    return 1 / (1 + d.crossVectors(c, at).dot(way));
  }
  private push(at: Vector3, way: Vector3, much: number): void {
    this.velocity.addScaledVector(way, much);
    this.spin.addScaledVector(this.twist(c.crossVectors(at, way)), much);
  }

  /** One wheel finds the ground. Returns how fast it is being pushed up. */
  private feel(hub: Hub, tread: Tread, dt: number): number {
    const { land, turn, position } = this;
    const TOP = 0.42;
    const way = a.set(0, -1, 0).applyQuaternion(turn);
    const down: Vec3 = [way.x, way.y, way.z];
    let lift = -DROOP;
    let found = false;
    const normal = tread.across.setScalar(0);
    // A round wheel meets a step with its shoulder before its foot.
    for (const reach of [0, -0.26, 0.26, -0.44, 0.44]) {
      const foot = Math.sqrt(RADIUS ** 2 - reach ** 2);
      const ahead = b.set(hub.x, TOP, hub.z);
      ahead.x += Math.sin(hub.steer) * reach;
      ahead.z -= Math.cos(hub.steer) * reach;
      ahead.applyQuaternion(turn).add(position);
      const hit = land.ray([ahead.x, ahead.y, ahead.z], down, TOP + foot + DROOP);
      if (!hit) continue;
      const up = TOP + foot - hit.distance;
      const facing = -(hit.normal[0] * down[0] + hit.normal[1] * down[1] + hit.normal[2] * down[2]);
      if (facing < 0.25) continue;
      if (up > lift + 0.05) normal.setScalar(0);
      if (up > lift - 0.05) {
        normal.x += hit.normal[0];
        normal.y += hit.normal[1];
        normal.z += hit.normal[2];
      }
      lift = Math.max(lift, up);
      found = true;
    }
    const was = hub.lift;
    hub.lift = clamp(found ? lift : -DROOP, -DROOP, BUMP + 0.06);
    hub.down = found;
    if (!found) return 0;
    normal.normalize();
    // Where the tread meets the ground, from the middle of the weight.
    tread.at
      .set(hub.x, hub.lift - RADIUS, hub.z)
      .applyQuaternion(turn)
      .add(position)
      .sub(this.centre);
    const nose = tread.along
      .set(Math.sin(hub.steer), 0, -Math.cos(hub.steer))
      .applyQuaternion(turn);
    nose.addScaledVector(normal, -nose.dot(normal)).normalize();
    tread.across.crossVectors(nose, normal).normalize();
    return dt ? clamp((hub.lift - was) / dt, -4, 4) : 0;
  }

  private touch(at: Vec3, normal: Vec3, deep: number): void {
    let contact = this.contacts[this.touching];
    if (!contact)
      this.contacts.push(
        (contact = {
          at: new Vector3(),
          normal: new Vector3(),
          along: new Vector3(),
          across: new Vector3(),
          deep: 0,
          push: 0,
          rub: 0,
          rubToo: 0,
        }),
      );
    this.touching++;
    contact.at.fromArray(at).sub(this.centre);
    contact.normal.fromArray(normal);
    contact.along
      .set(Math.abs(contact.normal.y) > 0.8 ? 1 : 0, Math.abs(contact.normal.y) > 0.8 ? 0 : 1, 0)
      .cross(contact.normal)
      .normalize();
    contact.across.crossVectors(contact.normal, contact.along);
    contact.deep = deep;
    contact.push = contact.rub = contact.rubToo = 0;
  }
  /** Everything that the body is pressed against here. */
  private brush(position: Vector3, turn: Quaternion, tell: boolean): number {
    let deepest = 0;
    for (const [from, way, metres] of feelers) {
      const start = a.copy(from).applyQuaternion(turn).add(position);
      const out = b.copy(way).applyQuaternion(turn);
      const hit = this.land.ray([start.x, start.y, start.z], [out.x, out.y, out.z], metres);
      if (!hit) continue;
      const deep = metres - hit.distance;
      const facing = -(hit.normal[0] * out.x + hit.normal[1] * out.y + hit.normal[2] * out.z);
      // The back of a face, seen from inside the rock, pushes the way it was come from.
      const normal: Vec3 =
        facing > 0 ? hit.normal : [-hit.normal[0], -hit.normal[1], -hit.normal[2]];
      const pressed = deep * Math.abs(facing);
      deepest = Math.max(deepest, pressed);
      if (tell) this.touch(hit.point, normal, pressed);
    }
    return deepest;
  }

  // ------------------------------------------------------------------------------- Driving

  /**
   * One step. `wheel` is null with nobody driving, which sets the brakes. `powered` is whether the
   * cell has charge, and `sound` whether the frame is whole. Returns the charge it took.
   */
  step(
    dt: number,
    wheel: Wheel | null,
    traits: RoverTraits,
    state: { readonly powered: boolean; readonly sound: boolean },
  ): number {
    this.harm = this.knock = 0;
    const idle = state.powered && wheel ? IDLE * dt : 0;
    if (this.heave) {
      this.lift(dt);
      return idle * 4;
    }
    const forward = wheel?.forward ?? 0;
    const asked = forward !== 0 || (wheel?.right ?? 0) !== 0;
    if (this.asleep) {
      if (!asked) return idle;
      this.wake();
    }
    const { land, velocity, spin, hubs, treads } = this;
    this.weigh();
    const pace = this.pace;

    // Water, and the end of the chart, before it gets there.
    const way = forward || Math.sign(pace);
    this.halt = way ? this.ahead(Math.sign(way), Math.abs(pace), traits.depth) : null;
    const barred = this.halt !== null && Math.sign(way) * pace > -0.4;
    const go = barred ? 0 : forward;

    const quiet = !!wheel?.quiet;
    const fast = !quiet && !!wheel?.fast && go > 0 && state.powered && state.sound;
    const gait =
      (state.powered ? 1 : LIMP) * (state.sound ? 1 : LAME) * (fast ? FAST : quiet ? QUIET : 1);
    const target = go * traits.speed * gait * (go < 0 ? ASTERN : 1);
    const opposed = go !== 0 && pace * go < -0.5;
    const braking = barred || !wheel || wheel.brake || opposed;
    const coasting = !braking && go === 0;

    // It never asks for a tighter bend than the ground will hold.
    const tightest = (0.62 * GRAVITY * this.bite) / Math.max(1, pace ** 2);
    const lock = Math.min(LOCK, Math.atan(AXLES[2] * tightest));
    this.steer += clamp((wheel?.right ?? 0) * lock - this.steer, -1.7 * dt, 1.7 * dt);

    const bend = Math.tan(this.steer) / AXLES[2];
    velocity.y -= GRAVITY * dt;
    let [weight, grip, drag] = [0, 0, 0];
    this.over = this.upright < 0.45 ? this.over + dt : 0;
    for (const [i, hub] of hubs.entries()) {
      const tread = treads[i] as Tread;
      // Each wheel points along its own circle, all of them round one middle.
      hub.steer = Math.atan((-hub.z * bend) / (1 - bend * hub.x));
      const rate = this.feel(hub, tread, dt);
      tread.drive = tread.side = tread.weight = 0;
      if (!hub.down) continue;
      const stop = Math.max(0, hub.lift - BUMP + 0.08) * 70;
      tread.weight = clamp(SPRING * (hub.lift + SAG) + DAMPING * rate + stop, 0, 14);
      const ground = land.footing(
        tread.at.x + this.centre.x,
        tread.at.y + this.centre.y,
        tread.at.z + this.centre.z,
      );
      hub.kind = ground.kind;
      const { grip: bite, drag: soft } = going[ground.kind];
      tread.hold = bite * traits.grip * (1 - 0.18 * ground.damp);
      weight += tread.weight;
      grip += tread.hold * tread.weight;
      drag += soft / 6;
    }
    if (weight) this.bite += (grip / weight - this.bite) * ease(4, dt);
    for (const [i, hub] of hubs.entries()) {
      const tread = treads[i] as Tread;
      if (hub.down && tread.weight)
        this.push(tread.at, a.set(0, 1, 0).applyQuaternion(this.turn), tread.weight * dt);
    }

    const { x, y, z } = this.position;
    const wet = land.water(x, y - RADIUS, z);
    const wade = Math.min(2.4, wet);
    velocity.multiplyScalar(1 / (1 + dt * (0.012 * this.speed + 0.42 * wade)));
    spin.multiplyScalar(1 / (1 + dt * (0.35 + 0.6 * wade)));

    this.touching = 0;
    this.brush(this.position, this.turn, true);
    // Any wheel driven hard up against its stop is the frame hitting the ground.
    for (const [i, hub] of hubs.entries())
      if (hub.down && hub.lift > BUMP) {
        const tread = treads[i] as Tread;
        const up = b.crossVectors(tread.across, tread.along);
        const foot = a.copy(tread.at).add(this.centre);
        this.touch([foot.x, foot.y, foot.z], [up.x, up.y, up.z], hub.lift - BUMP);
      }
    const before = c.copy(velocity).length();
    const falling = tuple(velocity);

    const force =
      Math.min(PULL * (fast ? 1.15 : 1), POWER / Math.max(1, Math.abs(pace))) *
      (state.powered ? 1 : 0.7) *
      (state.sound ? 1 : 0.8);
    const parked = !go && Math.abs(pace) < 0.6;
    const effort = braking || parked ? 30 : coasting ? 1.2 + drag : force;
    const wanted = braking || coasting ? 0 : target;
    for (let round = 0; round < 6; round++) {
      for (const [i, hub] of hubs.entries()) {
        const tread = treads[i] as Tread;
        if (!hub.down || !tread.weight) continue;
        const { at, along, across, hold } = tread;
        const most = hold * tread.weight * dt;
        // It holds sideways first. What grip is left over pushes it along.
        const slide = this.moving(at, a).dot(across);
        // A tread gives a little before it slides, so that six of them share the load.
        const give = parked ? 0 : GIVE;
        const side = clamp(
          tread.side - (slide + give * tread.side) / (1 / this.mass(at, across) + give),
          -most,
          most,
        );
        this.push(at, across, side - tread.side);
        tread.side = side;
        const roll = this.moving(at, a).dot(along);
        // The outer wheels have further to go round a bend.
        const pull = braking || parked ? wanted : wanted * (1 - bend * hub.x);
        const left = Math.sqrt(Math.max(0, most ** 2 - side ** 2));
        const share = Math.min(left, ((effort * tread.weight) / Math.max(1, weight)) * dt);
        const drive = clamp(tread.drive + (pull - roll) * this.mass(at, along), -share, share);
        this.push(at, along, drive - tread.drive);
        tread.drive = drive;
      }
      for (let i = 0; i < this.touching; i++) {
        const contact = this.contacts[i] as Contact;
        const { at, normal, along, across, deep } = contact;
        const out = Math.min(1.6, Math.max(0, deep - 0.02) * 9);
        const speed = this.moving(at, a).dot(normal);
        const push = Math.max(0, contact.push + (out - speed) * this.mass(at, normal));
        this.push(at, normal, push - contact.push);
        contact.push = push;
        const most = 0.42 * push;
        const rub = clamp(
          contact.rub - this.moving(at, a).dot(along) * this.mass(at, along),
          -most,
          most,
        );
        this.push(at, along, rub - contact.rub);
        contact.rub = rub;
        const rubToo = clamp(
          contact.rubToo - this.moving(at, a).dot(across) * this.mass(at, across),
          -most,
          most,
        );
        this.push(at, across, rubToo - contact.rubToo);
        contact.rubToo = rubToo;
      }
    }
    // Soft ground takes speed from anything that rolls over it.
    if (weight > 1 && this.speed > 0.05)
      velocity.multiplyScalar(
        Math.max(0, 1 - (drag * Math.min(1, weight / GRAVITY) * dt) / Math.max(0.4, this.speed)),
      );

    if (this.touching) {
      const lost = Math.hypot(
        velocity.x - falling[0],
        velocity.y - falling[1],
        velocity.z - falling[2],
      );
      this.knock = Math.min(lost, before + 1);
      if (this.knock > BUMPER) this.harm = (this.knock - BUMPER) * 0.032 * traits.wear;
    }

    // On.
    if (spin.lengthSq() > 36) spin.setLength(6);
    if (velocity.lengthSq() > 900) velocity.setLength(30);
    this.centre.addScaledVector(velocity, dt);
    const angle = spin.length() * dt;
    if (angle > 1e-7)
      this.turn.premultiply(r.setFromAxisAngle(a.copy(spin).normalize(), angle)).normalize();
    this.position.copy(a.copy(WEIGHT).applyQuaternion(this.turn).negate().add(this.centre));

    // Wheels turn with the ground, or faster than it where they cannot hold.
    const now = this.pace;
    let slipping = 0;
    for (const [i, hub] of hubs.entries()) {
      const tread = treads[i] as Tread;
      const most = tread.hold * tread.weight * dt;
      const strained = hub.down && most ? Math.hypot(tread.drive, tread.side) / most : 0;
      const short = Math.abs(wanted - now) > 0.6 && !braking && !coasting;
      const slip = hub.down ? (short && strained > 0.96 ? 1 : 0) : go ? 1 : 0;
      hub.slip += (slip - hub.slip) * ease(6, dt);
      slipping += hub.slip / 6;
      const rolls = (braking && hub.down) || parked ? now : now + (target - now) * hub.slip;
      hub.roll = (hub.roll + (rolls / RADIUS) * dt) % (2 * Math.PI);
    }

    this.keep(dt, go, weight);
    const work = Math.abs(go) * (go < 0 ? 0.7 : 1);
    const climb = clamp(Math.abs(wanted - now) / Math.max(1, Math.abs(target)), 0, 1);
    const goal = work * (0.42 + 0.4 * climb + 0.18 * slipping) * (fast ? 1.15 : quiet ? 0.5 : 1);
    this.load += (Math.min(1, goal) - this.load) * ease(5, dt);
    this.noise = Math.min(1, this.load * traits.noise);
    if (!state.powered) return 0;
    const hard = 0.55 + 0.75 * climb + 0.3 * drag;
    return work * (fast ? 2.1 : quiet ? 0.4 : 1) * hard * traits.drain * dt + idle;
  }

  /** Notices when it has come to rest, when it is on its side, and when it can get no further. */
  private keep(dt: number, go: number, weight: number): void {
    const { velocity, spin } = this;
    const slow = velocity.lengthSq() < 0.0025 && spin.lengthSq() < 0.0016;
    const firm = weight > GRAVITY * 0.6 && this.upright > 0.6;
    this.still = !go && slow && firm ? this.still + dt : 0;
    if (this.still > 0.6) {
      this.asleep = true;
      velocity.setScalar(0);
      spin.setScalar(0);
      this.load = this.noise = 0;
    }
    this.since += dt;
    if (firm && this.standing >= 5 && !this.halt && this.touching === 0 && spin.length() < 0.8) {
      const last = this.trail.at(-1);
      if (this.since > 1 && (!last || last.at.distanceTo(this.position) > 2.5)) {
        this.since = 0;
        this.trail.push({ at: this.position.clone(), turn: this.turn.clone() });
        if (this.trail.length > 16) this.trail.shift();
      }
    }
    // Hung up on its belly, or wedged so that neither way is open: the arms lift it off.
    const up = a.set(0, 1, 0).applyQuaternion(this.turn);
    let belly = this.standing < 3;
    for (let i = 0; i < this.touching; i++)
      belly ||= (this.contacts[i] as Contact).normal.dot(up) > 0.5;
    const pushing = go !== 0 && this.speed < 0.3;
    this.hung = pushing && belly ? this.hung + dt : Math.max(0, this.hung - dt * 2);
    if (this.anchor.distanceTo(this.position) > 1.6) {
      this.anchor.copy(this.position);
      this.tried.fill(0);
    } else if (pushing) this.tried[go > 0 ? 1 : 0] = (this.tried[go > 0 ? 1 : 0] ?? 0) + dt;
    const wedged = this.tried.every((time) => time > 1.6);
    if ((this.over > 1.1 && this.speed < 1.2) || this.over > 5 || this.hung > 2.4 || wedged)
      this.right();
  }

  /** Swing back onto its wheels: here if there is room, or else where it last stood well. */
  right(): void {
    this.hung = this.over = 0;
    this.tried.fill(0);
    // Somewhere that keeps throwing it over is no place to stay.
    this.falls = this.fell.distanceTo(this.position) < 9 ? this.falls + 1 : 1;
    this.fell.copy(this.position);
    const { x, y, z } = this.position;
    const heading = this.heading;
    let to: Pose | null = null;
    if (this.falls < 2)
      search: for (const ring of [0, 1.5, 3, 4.5, 6])
        for (let i = 0; i < (ring ? 8 : 1); i++) {
          const angle = heading + (i * Math.PI) / 4;
          const [px, pz] = [x - Math.sin(angle) * ring, z - Math.cos(angle) * ring];
          to = this.rest(px, y + 1, pz, heading);
          if (to) break search;
        }
    if (!to) {
      for (let back = 1; back < this.falls && this.trail.length > 1; back++) this.trail.pop();
      const last = this.trail.at(-1);
      if (last) to = { position: tuple(last.at), turn: last.turn.toArray() };
    }
    if (!to) return;
    const end = new Vector3().fromArray(to.position);
    const far = end.distanceTo(this.position);
    this.velocity.setScalar(0);
    this.spin.setScalar(0);
    this.asleep = false;
    this.heave = {
      from: this.position.clone(),
      to: end,
      turned: this.turn.clone(),
      turn: new Quaternion().fromArray(to.turn),
      // Over its own shoulder it needs a little height, or it would swing through the ground.
      rise: 0.7 + Math.min(1.2, far * 0.12),
      seconds: clamp(1.7 + far * 0.16, 1.7, 6),
      time: 0,
    };
  }
  private lift(dt: number): void {
    const { heave } = this;
    if (!heave) return;
    heave.time = Math.min(heave.seconds, heave.time + dt);
    const t = heave.time / heave.seconds;
    const eased = t * t * (3 - 2 * t);
    this.position.lerpVectors(heave.from, heave.to, eased);
    this.position.y += Math.sin(Math.PI * eased) * heave.rise;
    this.turn.slerpQuaternions(heave.turned, heave.turn, eased);
    for (const hub of this.hubs) {
      hub.lift += (-DROOP - hub.lift) * ease(6, dt);
      hub.down = false;
      hub.slip = 0;
    }
    this.load = 0.5 * Math.sin(Math.PI * t);
    this.noise = this.load;
    if (heave.time < heave.seconds) return;
    this.heave = null;
    this.load = this.noise = 0;
    this.weigh();
  }

  // ---------------------------------------------------------------------------- Looking ahead

  /** Something further on that it must not drive into. */
  private ahead(way: number, pace: number, wade: number): Halt {
    const nose = a.set(0, 0, -way).applyQuaternion(this.turn);
    const flat = Math.hypot(nose.x, nose.z) || 1;
    const { x, y, z } = this.position;
    // Whoever is in too deep already may always go where it is shallower.
    const wet = this.land.water(x, y - RADIUS, z);
    for (const reach of [1.2, 2.4 + pace * 0.45]) {
      const [px, pz] = [x + (nose.x / flat) * reach, z + (nose.z / flat) * reach];
      if (!this.land.charted(px + (nose.x / flat) * 1.5, pz + (nose.z / flat) * 1.5)) return 'edge';
      const bed = this.land.ray([px, y + 1, pz], DOWN, 9);
      const low = bed ? bed.point[1] : y - 8;
      if (this.land.water(px, low + 0.02, pz) > Math.max(wade, wet)) return 'water';
    }
    return null;
  }

  /** How it would stand at a place, facing a heading, or null where it could not. */
  rest(x: number, above: number, z: number, heading: number, reach = 6): Pose | null {
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const heights: number[] = [];
    for (const { x: side, z: back } of this.hubs) {
      const [px, pz] = [x + cos * side + sin * back, z - sin * side + cos * back];
      if (!this.land.charted(px, pz)) return null;
      const hit = this.land.ray([px, above, pz], DOWN, reach);
      if (!hit || hit.normal[1] < 0.6) return null;
      heights.push(hit.point[1]);
    }
    const [h0 = 0, h1 = 0, h2 = 0, h3 = 0, h4 = 0, h5 = 0] = heights;
    const middle = (h0 + h1 + h2 + h3 + h4 + h5) / 6;
    const rise = (h0 + h1 - h4 - h5) / 2 / (AXLES[2] - AXLES[0]);
    const lean = (h1 + h3 + h5 - h0 - h2 - h4) / 3 / (2 * TRACK);
    if (Math.hypot(rise, lean) > 0.62) return null;
    // No wheel may be left hanging, or pushed through its arch.
    const flat = heights.every(
      (h, i) =>
        Math.abs(h - middle - lean * (this.hubs[i]?.x ?? 0) + rise * (this.hubs[i]?.z ?? 0)) < 0.24,
    );
    if (!flat) return null;
    const up = new Vector3(-lean, 1, rise).normalize();
    const turn = new Quaternion().setFromUnitVectors(UP, up);
    turn.premultiply(new Quaternion().setFromAxisAngle(UP, heading));
    const position = new Vector3(0, RADIUS + 0.03, 0)
      .applyQuaternion(turn)
      .add(new Vector3(x, middle, z));
    if (this.brush(position, turn, false) > 0.06) return null;
    return { position: tuple(position), turn: turn.toArray() };
  }
}

/** Radians from one heading to another, the short way round. */
export const away = (from: number, to: number): number => wrap(to - from);

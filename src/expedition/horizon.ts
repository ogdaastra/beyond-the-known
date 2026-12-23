import { Euler, Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../contracts';
import { DECK, HAWSE, KEEL, place, sail, sections } from './horizon-plan';
import type { Pose, Strike } from './strider';

/** What whoever holds the wheel is asking for on this step. */
export interface Helm {
  /** Each from -1 to 1. */
  readonly forward: number;
  readonly right: number;
  /** 1 blows her tanks and brings her up. -1 floods them and takes her down. */
  readonly rise: number;
  readonly fast: boolean;
  readonly quiet: boolean;
}

/** What she can do once her modules are counted. */
export interface VoyageTraits {
  /** Metres of water over her deck that she is rated for. She does not stop there by herself. */
  readonly depth: number;
  /** Metres per second at full ahead. */
  readonly speed: number;
  /** Charge used each second at that speed. */
  readonly drain: number;
  readonly noise: number;
  readonly wear: number;
}

/** The water she is in. Every ray is a unit vector. */
export interface Sea {
  /** Land and rock only. The two tuples are used again for the next ray. */
  ray(from: Vec3, way: Vec3, metres: number): Strike | null;
  /** Is there sea here at all? Off the chart there is none. */
  charted(x: number, z: number): boolean;
}

/** What still works, and who would feel her move. */
export interface Works {
  /** The screws and the thrusters have power. */
  readonly drive: boolean;
  /** The pumps have. Without them her tanks only blow, on the emergency air. */
  readonly pumps: boolean;
  /** Her hull holds. A broken one comes up by itself and limps. */
  readonly sound: boolean;
  /** Somebody is aboard, or near enough to see her. With nobody there she comes to rest and sleeps. */
  readonly aboard: boolean;
}

export interface Anchor {
  /** Where its flukes are now. */
  readonly at: Vec3;
  /** Metres of chain that are out. */
  readonly chain: number;
  /** It has bitten. */
  readonly set: boolean;
}

/** Where she lies, and what she lies to. */
export interface Lie extends Pose {
  readonly anchor?: Vec3 | null;
}

/** What will not let her go further the way she is asked to. */
export type Halt = 'land' | 'edge' | null;

/** Speed she is drawn up for, in metres per second. What the water does to her is measured at it. */
const RATED = 9;
const FAST = 1.35;
const QUIET = 0.45;
const ASTERN = 0.44;
/** With her hull broken the engines are held back. */
const LAME = 0.35;
/** Turns that a screw makes each second at full ahead. */
const TURNS = 2.2;
/** How much harder a screw bites that is turning against the way she has on. */
const BITE = 2.3;
/** What the water takes from her way each second: a share of it, and a share of its square. */
const DRAG = { along: [0.022, 0.009], across: [0.1, 0.12], up: [0.04, 0.055] } as const;
/** How well her long sides and her flat bottom hold the way she points. */
const KEEPS = { across: 0.05, up: 0.07 } as const;

/** Acceleration that everything in her above the water would weigh, in metres per second squared. */
const RESERVE = 2.07;
/** Metres that she has to settle before most of her is under. */
const SETTLE = 2.3;
/** Full tanks are a little heavier than all of that, so she sinks. */
const HEAVY = 1.15;
/** Share of the tanks that floods and blows in a second. */
const FLOOD = 0.17;
const BLOW = 0.2;
const EMERGENCY = 0.45;
/** Let go above this line she floats up. Below it she stays under. */
const AWASH = -2.4;
/** Metres per second up or down on her tanks alone. */
const SINK = 2.2;
const CLIMB = 2.4;
/** The steepest that her planes take her, in radians: at a crawl, with way on, and in a hurry. */
const [CRAWL, DIVE, PLUNGE] = [0.05, 0.27, 0.31];
/** Places along her, in metres ahead of the middle, where the water lifts her. */
const LIFTS = [-15, -8, 0, 8, 15] as const;

/** Radians per second that the thrusters swing her on the spot. */
const SWING = 0.085;
/** What it takes to turn her, over her weight, in metres squared: round, end over end, and over. */
const [ROUND, OVER, LEAN] = [92, 90, 30];
/** Speed lost in one blow that her fenders take without harm, and the most one blow can cost her. */
const FENDERS = 2.2;
const WORST = 0.25;
/** Metres of chain at most, and how deep the bottom may be. */
const DEEPEST = 60;
/** Water under her keel is not measured past this. */
const SOUNDING = 40;
/** Metres from her middle at which the end of the chart turns her back, and from where she knows. */
const [BRINK, SIGHT] = [26, 58];

const AT_REST: Helm = { forward: 0, right: 0, rise: 0, fast: false, quiet: false };
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x));
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
/** 0 at `from`, 1 at `to`, and smooth between. */
const fade = (x: number, from: number, to: number) => {
  const t = clamp((x - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const slow = ([some, square]: readonly [number, number], way: number) =>
  way * (some + square * Math.abs(way));

/** One line that she feels her way along, and the last rock she met on it. */
interface Feeler {
  /** From somewhere inside to her skin, in her own frame, and how far past it the line goes. */
  readonly from: Vector3;
  readonly skin: Vector3;
  readonly way: Vector3;
  readonly metres: number;
  readonly room: number;
  met: boolean;
  readonly point: Vector3;
  readonly normal: Vector3;
  /** 0 to 1 while it has been close to something for a moment, so that nothing starts with a jerk. */
  firm: number;
  /** For the step at hand: where the skin is from her middle, and how the push is shared out. */
  readonly arm: Vector3;
  readonly out: Vector3;
  gap: number;
  goal: number;
  most: number;
  round: number;
  over: number;
  lean: number;
  push: number;
  /** How fast they were closing before anything pushed. */
  closing: number;
}

/** Metres of water that are squeezed out from between her and a rock before they touch. */
const [BESIDE, AHEAD, UNDER] = [1.6, 3.4, 1.8];
function feelers(): Feeler[] {
  const list: Feeler[] = [];
  const feel = (from: Vec3, skin: Vec3, room: number) => {
    const a = new Vector3(...place(from));
    const b = new Vector3(...place(skin));
    const way = b.clone().sub(a);
    const metres = way.length();
    list.push({
      from: a,
      skin: b,
      way: way.divideScalar(metres),
      ...{ metres, room, met: false, firm: 0, gap: 0, goal: 0, most: 0 },
      ...{ round: 0, over: 0, lean: 0, push: 0, closing: 0 },
      point: new Vector3(),
      normal: new Vector3(),
      arm: new Vector3(),
      out: new Vector3(),
    });
  };
  for (const x of [15.6, 13, 9, 5, 1, -3, -7, -11, -15, -18.4]) {
    const after = sections.findIndex((section) => section.x <= x);
    const [a, b] = [sections[after - 1], sections[after]];
    if (!a || !b) continue;
    const t = (x - b.x) / (a.x - b.x);
    const half = b.half + (a.half - b.half) * t;
    const low = b.low + (a.low - b.low) * t;
    const middle = low * 0.35;
    for (const side of [-1, 1]) {
      feel([x, middle, 0], [x, middle, side * half], BESIDE);
      feel([x, middle, 0], [x, low * 0.86, side * half * 0.78], BESIDE);
    }
    feel([x, middle, 0], [x, low, 0], UNDER);
  }
  // Bow, stern and the screws on their outriggers.
  feel([10, -1.2, 0], [17.3, -0.8, 0], AHEAD);
  for (const side of [-1, 1]) {
    feel([10, -1.4, side], [16.6, -1.8, side * 1.7], AHEAD);
    feel([-14, -1.1, side * 1.5], [-21.4, -1.2, side * 3], AHEAD);
    feel([-20.4, -1.2, side], [-20.4, -1.2, side * 4.3], BESIDE);
    feel([-20.4, -0.8, side * 3], [-20.4, -2.6, side * 3], UNDER);
  }
  feel([10, -1.2, 0], [16.2, -2.9, 0], AHEAD);
  feel([10, 0, 0], [16.9, 1, 0], AHEAD);
  feel([-14, -0.8, 0], [-20.3, -0.3, 0], AHEAD);
  // Overhead: the deck, and the tower on it.
  for (const x of [13, 5, -10, -16]) feel([x, 0, 0], [x, DECK, 0], BESIDE);
  const [middle, high] = [(sail.fore + sail.aft) / 2, sail.top - 0.8];
  feel([middle, 0, 0], [middle, sail.top, 0], BESIDE);
  feel([middle, high, 0], [sail.fore, high, 0], AHEAD);
  for (const side of [-1, 1]) feel([middle, high, 0], [middle, high, side * sail.half], BESIDE);
  return list;
}
/** Every line is felt again after this many steps. In between she goes by what she remembers. */
const TAKES = 4;

/** Two long swells, from different quarters: how high, how long, which way and how fast they run. */
const swells = (
  [
    [0.2, 118, 0.5, 0.62],
    [0.12, 83, -0.9, 0.79],
  ] as const
).map(([high, long, way, quick]) => {
  const k = (2 * Math.PI) / long;
  return { high, x: Math.sin(way) * k, z: Math.cos(way) * k, quick };
});

const [a, b] = [new Vector3(), new Vector3()];
const euler = new Euler(0, 0, 0, 'YXZ');
const start: [number, number, number] = [0, 0, 0];
const out: [number, number, number] = [0, 0, 0];
const DOWN: Vec3 = [0, -1, 0];
const UP = new Vector3(0, 1, 0);
const hawse = new Vector3(...HAWSE);

/**
 * The Horizon's motion: four hundred tonnes that float, dive and carry their way. The water lifts
 * her along her whole length, so she pitches, rolls and settles by herself, and she feels for the
 * rock around her before she touches it. Knows nothing about scenery, input or saves. Her mass is 1,
 * so every force here is an acceleration.
 */
export class Horizon {
  /** Her middle, at the line she floats to. */
  readonly position = new Vector3();
  readonly turn = new Quaternion();
  readonly velocity = new Vector3();
  /** In world axes, in radians per second. */
  readonly spin = new Vector3();
  /** Engine load from 0 to 1, and how far it carries. */
  load = 0;
  noise = 0;
  /** Share of her hull that this step cost her. */
  harm = 0;
  /** Speed lost so far in a blow that is still going on, in metres per second, or 0. */
  knock = 0;
  /** Where that struck, in her own frame. */
  readonly struck = new Vector3();
  /** Turns a second, port and starboard. Astern is negative. */
  readonly screws: [number, number] = [0, 0];
  /** Bow and stern thrusters. 1 pushes that end to starboard. */
  readonly thrust: [number, number] = [0, 0];
  /** 1 is hard over to starboard. */
  rudder = 0;
  /** 1 is hard up. */
  planes = 0;
  /** The lever, from -1 to 1. */
  throttle = 0;
  /** 0 is empty, and she floats. She neither sinks nor rises at a little under 1. */
  tanks = 0;
  /** Water going in, and out, from 0 to 1. */
  venting = 0;
  blowing = 0;
  /** Metres of water under her keel, up to `SOUNDING`. */
  clearance = SOUNDING;
  halt: Halt = null;
  /** She lies still with nobody there, and nothing needs working out. */
  asleep = false;
  /** How much of a sea is running: 1 in ordinary weather, and 0 for somebody who asked for calm. */
  swell = 1;

  private yaw = 0;
  private tilt = 0;
  private roll = 0;
  /** How fast each of those changes. */
  private turning = 0;
  private tilting = 0;
  private rolling = 0;
  /** How hard the screws push, against full ahead. */
  private way = 0;
  private flow = 0;
  /** The height she keeps while nobody asks her for another. */
  private level: number | null = null;
  private berth: { readonly x: number; readonly z: number; readonly heading: number } | null = null;
  private surfacing = false;
  private time = 0;
  /** How much of the swell she feels. It dies away once nobody is there. */
  private sea = 0;
  private quiet = 0;
  private count = 0;
  private lines: readonly Feeler[] | null = null;
  private readonly touching: Feeler[] = [];
  private blow = 0;
  /** The fastest that anything closed on her in this blow. It cannot cost her more speed than that. */
  private brunt = 0;
  private paid = 0;
  private since = 0;
  /** Speed that a gap too narrow for her took from her on this step. */
  private pinched = 0;
  private readonly rooms = new Float64Array(8).fill(Infinity);
  private hook: { at: [number, number, number]; chain: number; set: boolean } | null = null;
  private bed = 0;
  private hauling = 0;
  /** Out of the bow, out of the starboard side, and up out of the deck when she does not lean. */
  private readonly fore = new Vector3(0, 0, -1);
  private readonly side = new Vector3(1, 0, 0);
  private readonly up = new Vector3(0, 1, 0);

  constructor(private readonly waters: Sea) {}

  get heading(): number {
    return this.yaw;
  }
  /** Radians. Bow up, and starboard side up, are positive. */
  get pitch(): number {
    return this.tilt;
  }
  get heel(): number {
    return this.roll;
  }
  /** Metres per second out of the bow. Astern is negative. */
  get pace(): number {
    return this.velocity.dot(this.fore);
  }
  get speed(): number {
    return this.velocity.length();
  }
  /** Metres of water over her deck, or 0 while it is dry. */
  get depth(): number {
    return Math.max(0, -this.position.y - DECK);
  }
  /** Coming up on the emergency air, whatever anybody asks for. */
  get blown(): boolean {
    return this.surfacing;
  }
  get anchor(): Anchor | null {
    return this.hook;
  }

  capture(): Lie {
    const { x, y, z } = this.position;
    const { turn } = this;
    return {
      position: [x, y, z],
      turn: [turn.x, turn.y, turn.z, turn.w],
      anchor: this.hook?.set ? [...this.hook.at] : null,
    };
  }
  /** Put down here, at rest, with her anchor where it lay. */
  place({ position, turn, anchor }: Lie): void {
    this.position.fromArray(position);
    this.turn.fromArray(turn).normalize();
    euler.setFromQuaternion(this.turn);
    this.yaw = euler.y;
    this.tilt = euler.x;
    this.roll = euler.z;
    this.velocity.setScalar(0);
    this.spin.setScalar(0);
    this.screws.fill(0);
    this.thrust.fill(0);
    this.rooms.fill(Infinity);
    this.turning = this.tilting = this.rolling = this.way = this.flow = 0;
    this.load = this.noise = this.harm = this.knock = this.blow = this.brunt = this.since = 0;
    this.rudder = this.planes = this.throttle = this.venting = this.blowing = 0;
    this.quiet = this.count = this.hauling = 0;
    this.clearance = SOUNDING;
    // Whatever she was put down against has not struck her.
    this.paid = WORST;
    this.halt = null;
    this.asleep = this.surfacing = false;
    const under = this.position.y < AWASH;
    this.tanks = under ? Math.tanh(-this.position.y / SETTLE) / HEAVY : 0;
    this.level = under ? this.position.y : null;
    this.berth = null;
    for (const line of this.lines ?? []) {
      line.met = false;
      line.firm = 0;
    }
    this.face();
    this.hook = anchor ? { at: [...anchor], chain: 0, set: true } : null;
    if (this.hook) this.hook.chain = this.scope(this.lead().y - this.hook.at[1]);
  }
  wake(): void {
    this.asleep = false;
    this.quiet = 0;
  }

  // ---------------------------------------------------------------------------------- Anchor

  /** Where the chain leaves her, in the world. */
  private lead(): Vector3 {
    return a.copy(hawse).applyQuaternion(this.turn).add(this.position);
  }
  /** Metres of chain that lie well over water this deep. */
  private scope(deep: number): number {
    return Math.max(4, deep) * 1.4 + 7;
  }
  /** Let the anchor go. Too deep here, or down already, and nothing happens. */
  drop(): boolean {
    if (this.hook) return false;
    const { x, y, z } = this.lead();
    const bed = this.waters.ray([x, y, z], DOWN, DEEPEST);
    if (!bed) return false;
    this.bed = bed.point[1];
    this.hook = { at: [x, y, z], chain: 0, set: false };
    this.hauling = 0;
    this.wake();
    return true;
  }
  /** Haul it in. */
  weigh(): void {
    if (!this.hook) return;
    this.hook.set = false;
    this.hauling = Math.max(3, this.hook.chain / 5);
    this.wake();
  }
  /** Everything out of the tanks at once. It asks for no charge, and nothing stops it. */
  emergency(): void {
    this.surfacing = true;
    this.wake();
  }

  /** The anchor falls, bites and holds, or comes home. */
  private moor(dt: number): void {
    const { hook } = this;
    if (!hook) return;
    const { x, y, z } = this.lead();
    const { at } = hook;
    const long = Math.hypot(x - at[0], y - at[1], z - at[2]);
    if (this.hauling) {
      hook.chain = Math.max(0, Math.min(hook.chain, long + 2) - this.hauling * dt);
      if (hook.chain < 0.3) {
        this.hook = null;
        return;
      }
      // It is dragged home along the bed, and then up through the water.
      const share = Math.min(1, hook.chain / Math.max(0.01, long));
      at[0] = x + (at[0] - x) * share;
      at[1] = y + (at[1] - y) * share;
      at[2] = z + (at[2] - z) * share;
      return;
    }
    if (!hook.set) {
      if (at[1] > this.bed) {
        at[1] = Math.max(this.bed, at[1] - 3.4 * dt);
        hook.chain = Math.max(hook.chain, Math.hypot(x - at[0], y - at[1], z - at[2]));
        return;
      }
      hook.chain = Math.min(this.scope(y - at[1]), Math.max(long, hook.chain) + 2.6 * dt);
      hook.set = hook.chain >= this.scope(y - at[1]) - 0.01 || long > hook.chain + 1;
      return;
    }
    // A long chain lies in a curve. It gives at first, and holds hard once it is straight.
    const taut = long - 0.86 * hook.chain;
    if (taut <= 0) return;
    // Whoever drives her against it only wears herself out.
    this.velocity.addScaledVector(this.velocity, -0.45 * Math.min(1, taut) * dt);
    const arm = b.set(x, y, z).sub(this.position);
    const pull = a.set(at[0] - x, at[1] - y, at[2] - z).divideScalar(long);
    const paying = -this.moving(arm, pull);
    const slack = 0.14 * hook.chain;
    const hold = 0.1 * taut + 0.7 * Math.max(0, taut - slack) + 0.8 * paying * Math.min(1, taut);
    this.shove(arm, pull, Math.max(0, Math.min(14, hold)) * dt);
  }

  // ------------------------------------------------------------------------------ Pushing her

  /** How fast a point of her, given from her middle, moves along `way`. */
  private moving(arm: Vector3, way: Vector3): number {
    const x = arm.y * way.z - arm.z * way.y;
    const y = arm.z * way.x - arm.x * way.z;
    const z = arm.x * way.y - arm.y * way.x;
    return (
      this.velocity.dot(way) +
      this.turning * y +
      this.tilting * (x * this.side.x + z * this.side.z) -
      this.rolling * (x * this.fore.x + y * this.fore.y + z * this.fore.z)
    );
  }
  private shove(arm: Vector3, way: Vector3, much: number): void {
    const x = arm.y * way.z - arm.z * way.y;
    const y = arm.z * way.x - arm.x * way.z;
    const z = arm.x * way.y - arm.y * way.x;
    this.velocity.addScaledVector(way, much);
    this.turning += (y * much) / ROUND;
    this.tilting += ((x * this.side.x + z * this.side.z) * much) / OVER;
    this.rolling -= ((x * this.fore.x + y * this.fore.y + z * this.fore.z) * much) / LEAN;
  }
  private face(): void {
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const [rise, flat] = [Math.sin(this.tilt), Math.cos(this.tilt)];
    this.fore.set(-sin * flat, rise, -cos * flat);
    this.side.set(cos, 0, -sin);
    this.up.set(sin * rise, flat, cos * rise);
    this.turn.setFromEuler(euler.set(this.tilt, this.yaw, this.roll));
  }

  // --------------------------------------------------------------------------------- One step

  /**
   * One step. `helm` is null with nobody at the wheel: then she keeps her place by herself, or lies
   * to her anchor. Returns the charge that her engines, thrusters and pumps took.
   */
  step(dt: number, helm: Helm | null, traits: VoyageTraits, works: Works): number {
    this.harm = this.knock = 0;
    const orders = helm ?? AT_REST;
    const asked = orders.forward !== 0 || orders.right !== 0 || orders.rise !== 0;
    if (this.asleep) {
      if (!asked && !works.aboard) return 0;
      this.wake();
    }
    this.lines ??= feelers();
    this.time += dt;
    this.sea += clamp((works.aboard ? this.swell : 0) - this.sea, -dt / 5, dt / 5);
    if (!works.sound) this.surfacing = true;

    let used = this.engines(dt, orders, traits, works) + this.ballast(dt, orders, works);
    this.float(dt);
    this.keep(dt, works.drive && !orders.forward && !orders.right, works.aboard);
    used += 0.15 * Math.max(Math.abs(this.thrust[0]), Math.abs(this.thrust[1])) * dt;
    this.moor(dt);
    this.feel();
    this.meet(dt, traits.wear);
    this.fence(dt);
    this.halted(orders);

    // On.
    this.position.addScaledVector(this.velocity, dt);
    this.yaw = wrap(this.yaw + this.turning * dt);
    this.tilt = clamp(this.tilt + this.tilting * dt, -0.6, 0.6);
    this.roll = clamp(this.roll + this.rolling * dt, -0.6, 0.6);
    this.face();
    this.spin.set(0, this.turning, 0).addScaledVector(this.side, this.tilting);
    this.spin.addScaledVector(this.fore, -this.rolling);
    this.noise = Math.min(1, this.load * traits.noise * (orders.quiet ? 0.6 : 1));
    this.settle(dt, asked || works.aboard);
    return used * traits.drain;
  }

  /** The screws, the rudder and the thrusters. Returns the share of full ahead that they used. */
  private engines(dt: number, orders: Helm, traits: VoyageTraits, works: Works): number {
    const { velocity, fore, side } = this;
    const pace = this.pace;
    const across = velocity.dot(side);
    const fast = orders.fast && !orders.quiet && orders.forward > 0 && works.sound;
    const gait = (works.sound ? 1 : LAME) * (fast ? FAST : orders.quiet ? QUIET : 1);
    const ask = works.drive ? orders.forward : 0;
    this.throttle += clamp(ask - this.throttle, -1.8 * dt, 1.8 * dt);
    let goal = this.throttle * gait * (this.throttle < 0 ? ASTERN : 1);
    // Left alone she brings herself to a stand with a touch the other way.
    if (works.drive && !ask)
      goal -= clamp(pace * 0.32, -0.3, 0.3) * (1 - fade(Math.abs(pace), 0.5, 1.6));
    this.way += (goal - this.way) * ease(0.95, dt);

    const full = traits.speed * this.way;
    let drive = slow(DRAG.along, full);
    if (drive * pace < 0) drive *= 1 + (BITE - 1) * fade(Math.abs(pace), 0, 2);
    velocity.addScaledVector(fore, (drive - slow(DRAG.along, pace)) * dt);
    velocity.addScaledVector(
      side,
      -(slow(DRAG.across, across) + KEEPS.across * Math.abs(pace) * across) * dt,
    );

    // The bow goes the way it is asked to, ahead or astern. Slow, it is the thrusters that turn her.
    this.rudder += clamp(orders.right - this.rudder, -1.5 * dt, 1.5 * dt);
    const crawling = works.drive ? 1 - fade(Math.abs(pace), 1.5, 6) : 0;
    const swift = Math.abs(pace);
    let turn = -this.rudder * (swift / (42 + 2 * swift) + SWING * crawling);
    turn += this.sheer(Math.max(swift / 2, Math.abs(this.way)));
    const quick = 0.4 + 0.045 * swift;
    this.turning += (turn - this.turning) * quick * dt;
    const swing = this.rudder * crawling;
    this.thrust[0] = swing;
    this.thrust[1] = -swing;
    this.screws[0] = TURNS * (this.way + 0.2 * swing);
    this.screws[1] = TURNS * (this.way - 0.2 * swing);

    // Heeling: the rudder tips her in at once, and then the turn throws her out, on the surface.
    // Under water she leans into it like anything that flies.
    const surface = fade(this.position.y, -6, -1);
    const round = pace * this.turning;
    this.rolling += round * (0.055 * (1 - surface) - 0.105 * surface) * dt;
    this.rolling -= 0.05 * this.rudder * Math.min(1.4, (swift / RATED) ** 2 + 0.25 * crawling) * dt;
    // She squats when she gathers way, and lifts her bow a little at speed.
    const gather = drive - slow(DRAG.along, pace);
    this.tilting += (0.042 * gather + 0.012 * (pace / RATED) ** 2) * (0.35 + 0.65 * surface) * dt;

    const work = Math.abs(this.way);
    const load = Math.min(
      1,
      0.62 * work ** 1.6 + 0.16 * Math.abs(swing) + 0.12 * Math.abs(this.flow),
    );
    this.load += (load - this.load) * ease(4, dt);
    return work ** 2.2 * dt;
  }

  /** Water in and out of the tanks, and the planes. Returns how hard the pumps worked. */
  private ballast(dt: number, orders: Helm, works: Works): number {
    const { velocity, position } = this;
    const pace = this.pace;
    const lift = this.lift();
    const even = lift / HEAVY;
    const afloat = position.y > AWASH;
    if (this.surfacing && position.y > -0.5 && works.sound) this.surfacing = false;
    // With the pumps off, whoever asks for air gets the emergency air. Nothing lets water in.
    const rise = works.pumps ? orders.rise : Math.max(0, orders.rise);
    let [goal, most] = [0, BLOW];
    let want = 0;
    // She feels the bed coming and flattens out over it.
    const near = clamp((this.clearance - 1.2) / 12, 0, 1);
    if (this.surfacing) {
      most = EMERGENCY;
      this.level = null;
    } else if (rise > 0 || (rise === 0 && afloat && this.level === null)) {
      want = rise * (orders.fast ? 2 : 1) * (CLIMB + 0.2 * Math.max(0, pace));
      if (!works.pumps) most = BLOW / 2;
      if (rise > 0) this.level = null;
      goal = afloat ? 0 : clamp(even - ((want - velocity.y) * 0.5) / (RESERVE * HEAVY), 0, 1);
    } else {
      if (rise < 0) {
        this.level = null;
        want = rise * (SINK + 0.24 * Math.max(0, pace)) * (0.12 + 0.88 * near);
      } else {
        // Nobody asks for anything: she takes the way off, and then keeps the height she has.
        if (this.level === null && Math.abs(velocity.y) < 0.25) this.level = position.y;
        if (this.level !== null) want = clamp((this.level - position.y) * 0.2, -0.7, 0.7);
      }
      goal = clamp(even - ((want - velocity.y) * 0.5) / (RESERVE * HEAVY), 0, 1);
      if (!works.pumps) most = 0.04;
    }
    if (rise === 0 && afloat && velocity.y > -0.3) this.level = null;
    const flow = clamp((goal - this.tanks) * 1.6, -most, works.pumps ? FLOOD : 0.04);
    this.flow += (flow - this.flow) * ease(3.5, dt);
    this.tanks = clamp(this.tanks + this.flow * dt, 0, 1);
    this.venting = clamp(this.flow / FLOOD, 0, 1);
    this.blowing = clamp(-this.flow / BLOW, 0, 1);

    const under = 1 - fade(position.y, -5, -1);
    const planes = this.surfacing
      ? 1
      : rise
        ? rise * (rise < 0 ? near : 0.25 + 0.75 * under)
        : clamp((want - velocity.y) * 0.5, -0.5, 0.5) * under;
    this.planes += clamp(planes - this.planes, -1.1 * dt, 1.1 * dt);
    // Planes hold her at an angle. The forward tanks fill and blow first, and that tips her too.
    const steepest = orders.fast || this.surfacing ? PLUNGE : DIVE;
    const past = Math.max(pace, 1.5 * Math.abs(velocity.y));
    const steep = CRAWL + (steepest - CRAWL) * fade(past, 0, 7);
    this.tilting += 0.34 * (this.planes * steep * (0.3 + 0.7 * under) - this.tilt) * dt;
    this.tilting -= (this.flow / FLOOD) * (0.12 - 0.105 * under) * dt;
    return works.pumps ? Math.abs(this.flow) * dt : 0;
  }

  /** The height of the sea here, and nothing at all once she is deep. */
  private wave(x: number, z: number): number {
    let high = 0;
    for (const wave of swells)
      high += wave.high * Math.sin(wave.x * x + wave.z * z - wave.quick * this.time);
    return high * this.sea;
  }
  /** Share of what is above the line that is under water at one of the places along her. */
  private wet(along: number): number {
    const { position, fore } = this;
    const deep =
      this.wave(position.x + fore.x * along, position.z + fore.z * along) -
      position.y -
      fore.y * along;
    return deep > 0 ? Math.tanh(deep / SETTLE) : Math.max(-1.6, deep / SETTLE);
  }
  private lift(): number {
    let sum = 0;
    for (const along of LIFTS) sum += this.wet(along);
    return sum / LIFTS.length;
  }

  /** What the water does to her: it lifts, rights, rocks and slows her. */
  private float(dt: number): void {
    const { velocity, position, up } = this;
    let [lift, tip] = [0, 0];
    for (const along of LIFTS) {
      const wet = this.wet(along) / LIFTS.length;
      lift += wet;
      tip += wet * along;
    }
    velocity.y += RESERVE * (lift - HEAVY * this.tanks) * dt;
    this.tilting += ((RESERVE * tip) / OVER) * dt;

    const surface = fade(position.y, -6, -0.5);
    const heave = velocity.dot(up);
    const held = slow(DRAG.up, heave) + KEEPS.up * Math.abs(this.pace) * heave;
    velocity.addScaledVector(up, -held * dt);
    // What comes up fast has to throw the sea aside, and that stops her at her line.
    const { y } = velocity;
    const line = fade(position.y, -3.2, 0.2);
    velocity.y -= y * (0.45 * surface + (y > 0 ? 1.1 * y * line : 0)) * dt;

    // Her weight hangs low. On the surface she wallows for a while, and deep down hardly at all.
    this.tilting -= this.tilting * (0.6 + 0.25 * (1 - surface)) * dt;
    // Nothing tips her further than she can stand. All that is heavy in her is low down.
    this.tilting -= 3 * (this.tilt - clamp(this.tilt, -0.33, 0.33)) * dt;
    const stiff = 0.62 + 0.28 * surface;
    const upright = stiff * this.roll * (1 + (this.roll / 0.2) ** 2);
    this.rolling -= (upright + (0.95 - 0.5 * surface) * this.rolling) * dt;
    // The swell comes from its own quarter: on the beam it rolls her.
    const reach = Math.exp(Math.min(0, position.y) / 9) * this.sea;
    if (reach > 1e-4) {
      let slope = 0;
      for (const wave of swells) {
        const phase = wave.x * position.x + wave.z * position.z - wave.quick * this.time;
        slope += wave.high * Math.cos(phase) * (wave.x * this.side.x + wave.z * this.side.z);
      }
      this.rolling += (slope / Math.max(0.2, this.sea || 1)) * this.sea * reach * 1.3 * dt;
    }
  }

  /** Nobody asks for anything: back to where she was left, or slowly away with the tide. */
  private keep(dt: number, able: boolean, felt: boolean): void {
    const { position, velocity } = this;
    if (!able || this.hook) {
      this.berth = null;
      if (!felt) return;
      // The tide goes round once in a few minutes. At anchor it swings her a little.
      const tide = this.time / 55;
      velocity.x += 0.0022 * Math.sin(tide) * dt;
      velocity.z += 0.0022 * Math.cos(tide * 0.7) * dt;
      if (Math.abs(this.pace) < 1) this.turning += 0.0011 * Math.sin(this.time / 13) * dt;
      return;
    }
    if (!this.berth) {
      if (velocity.x ** 2 + velocity.z ** 2 < 0.09)
        this.berth = { x: position.x, z: position.z, heading: this.yaw };
      return;
    }
    const [x, z] = [this.berth.x - position.x, this.berth.z - position.z];
    const far = Math.hypot(x, z);
    // Somewhere that keeps pushing her off is no place to go back to.
    if (far > 25) {
      this.berth = null;
      return;
    }
    const pace = Math.min(0.35, far * 0.05) / Math.max(far, 0.01);
    velocity.x += clamp((x * pace - velocity.x) * 0.2, -0.08, 0.08) * dt;
    velocity.z += clamp((z * pace - velocity.z) * 0.2, -0.08, 0.08) * dt;
    const error = wrap(this.berth.heading - this.yaw);
    this.turning += clamp(error * 0.03, -0.004, 0.004) * dt;
    const push = clamp((x * this.side.x + z * this.side.z) * 0.12, -0.5, 0.5);
    this.thrust[0] = push - clamp(error * 3, -0.5, 0.5);
    this.thrust[1] = push + clamp(error * 3, -0.5, 0.5);
  }

  // ------------------------------------------------------------------------------------- Rock

  /** Feels along some of her lines, and below her keel. */
  private feel(): void {
    const { lines, position, turn, waters } = this;
    if (!lines) return;
    const phase = this.count++ % TAKES;
    for (let i = phase; i < lines.length; i += TAKES) {
      const line = lines[i] as Feeler;
      a.copy(line.from).applyQuaternion(turn).add(position).toArray(start);
      b.copy(line.way).applyQuaternion(turn).toArray(out);
      const hit = waters.ray(start, out, line.metres + line.room);
      line.met = false;
      if (!hit) continue;
      const [x, y, z] = hit.normal;
      const facing = x * out[0] + y * out[1] + z * out[2];
      line.point.fromArray(hit.point);
      line.normal.set(x, y, z).multiplyScalar(facing > 0 ? -1 : 1);
      // A face that is only grazed says little, unless it is inside her already. Then it has to go
      // back out the way this line looks.
      if (Math.abs(facing) < 0.25) {
        if (hit.distance > line.metres) continue;
        line.normal.set(-out[0], -out[1], -out[2]);
      }
      line.met = true;
    }
    if (phase) return;
    // From well inside her, or a bed that she lies on would go unseen.
    a.set(0, KEEL + 3, 0)
      .applyQuaternion(turn)
      .add(position)
      .toArray(start);
    const bed = waters.ray(start, DOWN, SOUNDING + 3);
    this.clearance = bed ? Math.max(0, bed.distance - 3) : SOUNDING;
  }

  /** Eases her off what is close, and stops her at what is hard. */
  private meet(dt: number, wear: number): void {
    const { lines, touching, position, turn } = this;
    touching.length = 0;
    this.pinched = 0;
    const floating = position.y > -1.2;
    for (const line of lines ?? []) {
      const { arm, normal, out: away } = line;
      line.push = 0;
      if (line.met) {
        arm.copy(line.skin).applyQuaternion(turn);
        line.gap = a.copy(arm).add(position).sub(line.point).dot(normal);
      }
      const near = line.met && line.gap < line.room;
      line.firm = clamp(line.firm + (near ? 4 : -4) * dt, 0, 1);
      if (!near) continue;
      away.copy(normal);
      let give = 1;
      const flat = Math.hypot(normal.x, normal.z);
      const shoal = floating && normal.y > 0.1;
      // 0 for the side of a rock, 1 for a beach.
      const beach = shoal ? fade(normal.y, 0.4, 0.75) : 0;
      if (shoal) {
        // A bank bars the way to where it is higher. It takes a little of her weight, and no more.
        const least = line.gap > 0 ? -line.gap : 0.4 * Math.min(1, -line.gap);
        const high = fade(position.y, 0, 0.6);
        const short = least * (1 - high) - 0.5 * high - this.moving(arm, UP);
        if (short > 0) this.shove(arm, UP, Math.min(short / 3, 3 * dt));
        if (flat < 0.05) continue;
        away.set(normal.x / flat, 0, normal.z / flat);
        line.gap = Math.min(line.room * 4, line.gap / flat);
        give = 1 - 0.65 * beach;
      }
      const { gap } = line;
      line.goal = gap > 0 ? -1.5 * give * gap : Math.min(0.5, -1.2 * gap);
      this.share(line, arm, away, shoal);
      const closing = Math.max(0, -this.apart(line));
      line.closing = closing;
      // Water gives way, then her fenders, and then nothing does. What only leans on her is not
      // thrown off, and what strikes her is stopped.
      const stop = Math.min((600 - 580 * beach) * gap * gap, 6 + 14 * closing ** 2);
      line.most = (2.6 * line.firm + (gap < 0 ? stop : 0)) * dt;
      touching.push(line);
      if (normal.y > 0.5 && line.gap < 0.4 && this.level !== null)
        this.level = Math.max(this.level, position.y);
    }
    if (!touching.length) {
      this.relent(dt);
      return;
    }
    const pace = Math.abs(this.pace);
    const pinched = (this.pinched = this.wedge(dt));
    let [struck, worst] = [null as Feeler | null, 0];
    for (let round = 0; round < 5; round++)
      for (const line of touching) {
        const { out: away } = line;
        const stiff = 1 + line.round ** 2 / ROUND + line.over ** 2 / OVER + line.lean ** 2 / LEAN;
        const push = clamp(line.push + (line.goal - this.apart(line)) / stiff, 0, line.most);
        const more = push - line.push;
        line.push = push;
        this.velocity.addScaledVector(away, more);
        this.turning += (more * line.round) / ROUND;
        this.tilting += (more * line.over) / OVER;
        this.rolling += (more * line.lean) / LEAN;
        const lost = Math.min(push * stiff, line.closing);
        if (line.gap < 0 && lost > worst) {
          worst = lost;
          struck = line;
        }
      }
    if (pinched) struck ??= touching.reduce((least, line) => (line.gap < least.gap ? line : least));
    if (!struck) {
      this.relent(dt);
      return;
    }
    // One blow is spread over several steps, and she may strike twice. It is paid for once.
    this.since = 0;
    this.brunt = Math.max(struck.closing, pinched && pace, this.brunt - 5 * dt);
    this.blow = Math.min(this.blow + worst + pinched, this.brunt);
    this.knock = this.blow;
    this.struck.copy(struck.skin);
    const cost = Math.min(WORST, Math.max(0, this.blow - FENDERS) * 0.03 * wear);
    this.harm = Math.max(0, cost - this.paid);
    this.paid += this.harm;
  }
  private relent(dt: number): void {
    this.since += dt;
    if (this.since > 0.4) this.blow = this.brunt = 0;
    if (this.since > 2.5) this.paid = 0;
  }
  /**
   * Pressed from both sides she is too wide to go on, or down, and can only go back. Returns the
   * speed that it took from her.
   */
  private wedge(dt: number): number {
    const sum = a.setScalar(0);
    let [many, end, deep] = [0, 0, 0];
    for (const { gap, out, arm } of this.touching)
      if (gap < 0.2) {
        sum.add(out);
        many++;
        deep = Math.max(deep, -gap);
        end += (0.2 - gap) * arm.dot(this.fore);
      }
    if (many < 2 || sum.length() > 0.6 * many) return 0;
    const way = Math.sign(end);
    // Only squeezed, she is held still. With rock well inside her, as when she was put down in it, she
    // is eased out.
    const over = this.pace * way + 0.05 + 0.4 * clamp(deep - 0.8, 0, 1);
    const taken = way ? clamp(over, 0, 16 * dt) : 0;
    this.velocity.addScaledVector(this.fore, -way * taken);
    this.velocity.y += clamp(-this.velocity.y, 0, 16 * dt);
    return taken;
  }
  /** How fast she and what this line met are coming apart. */
  private apart({ out, round, over, lean }: Feeler): number {
    return (
      this.velocity.dot(out) + this.turning * round + this.tilting * over + this.rolling * lean
    );
  }
  private share(line: Feeler, arm: Vector3, way: Vector3, level: boolean): void {
    const { side, fore } = this;
    const x = arm.y * way.z - arm.z * way.y;
    const y = arm.z * way.x - arm.x * way.z;
    const z = arm.x * way.y - arm.y * way.x;
    line.round = y;
    line.over = level ? 0 : x * side.x + z * side.z;
    line.lean = level ? 0 : -(x * fore.x + y * fore.y + z * fore.z);
  }

  /** Looks for the end of the chart, one way at a time, and holds her back from it. */
  private fence(dt: number): void {
    const { rooms, waters, position, velocity } = this;
    const { x, z } = position;
    const look = this.count % 8;
    let room = Infinity;
    if (waters.charted(x, z))
      for (let far = BRINK - 6; far <= SIGHT; far += 6)
        if (
          !waters.charted(
            x + Math.sin((look * Math.PI) / 4) * far,
            z + Math.cos((look * Math.PI) / 4) * far,
          )
        ) {
          room = far;
          break;
        }
    rooms[look] = room;
    for (let i = 0; i < 8; i++) {
      const left = rooms[i] ?? Infinity;
      if (left === Infinity) continue;
      const [ex, ez] = [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)];
      const over = velocity.x * ex + velocity.z * ez - (left - BRINK) * 0.28;
      if (over <= 0) continue;
      const back = Math.min(over * 0.8, 3) * dt;
      velocity.x -= ex * back;
      velocity.z -= ez * back;
    }
  }
  /** Radians per second that the end of the chart adds to her turn, to bring her round. */
  private sheer(driven: number): number {
    let [x, z, most] = [0, 0, 0];
    for (let i = 0; i < 8; i++) {
      const near = fade(this.rooms[i] ?? Infinity, SIGHT, BRINK);
      if (!near) continue;
      x -= Math.sin((i * Math.PI) / 4) * near;
      z -= Math.cos((i * Math.PI) / 4) * near;
      most = Math.max(most, near);
    }
    // All of it together says which way the open sea is, so a corner cannot hold her between two.
    const long = Math.hypot(x, z);
    if (long < 0.01) return 0;
    const ahead = -(this.fore.x * x + this.fore.z * z) / long;
    const starboard = this.side.x * x + this.side.z * z >= 0;
    return (starboard ? -0.07 : 0.07) * most * fade(ahead, -0.2, 0.7) * Math.min(1, driven);
  }

  private halted(orders: Helm): void {
    this.halt = null;
    const way = Math.sign(orders.forward || (Math.abs(this.pace) > 0.5 ? this.pace : 0));
    if (!way) return;
    if (this.pinched) this.halt = 'land';
    for (let i = 0; i < 8; i++) {
      const [ex, ez] = [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)];
      if (
        (this.rooms[i] ?? Infinity) < BRINK + 8 &&
        way * (this.fore.x * ex + this.fore.z * ez) > 0.6
      )
        this.halt = 'edge';
    }
    for (const line of this.touching)
      if (line.push > 0 && line.gap < 1 && way * this.fore.dot(line.out) < -0.25)
        this.halt = 'land';
  }

  /** Notices when she has come to rest and nobody is there to see it. */
  private settle(dt: number, busy: boolean): void {
    const still =
      !busy &&
      this.sea === 0 &&
      (!this.hook || this.hook.set) &&
      this.velocity.lengthSq() < 0.0025 &&
      this.spin.lengthSq() < 0.00002 &&
      !this.surfacing;
    this.quiet = still ? this.quiet + dt : 0;
    if (this.quiet < 1) return;
    this.asleep = true;
    this.velocity.setScalar(0);
    this.spin.setScalar(0);
    this.turning = this.tilting = this.rolling = this.way = this.flow = 0;
    this.screws.fill(0);
    this.thrust.fill(0);
    this.load = this.noise = this.venting = this.blowing = 0;
  }
}

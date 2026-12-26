import { Quaternion, Vector3 } from 'three';
import type { PhysicsService, Vec3 } from '../contracts';
import { SHOULDER } from './arm';
import { blank, curls, pose, type Pose } from './pose';
import { clamp, ease, ramp, smooth } from './springs';

/** Metres that an arm gets from its shoulder to a wall, and how far it is let to be drawn out. */
const REACHES = 0.62;
const DRAWN = 0.7;
/** Metres from the middle of a palm to what it lies on. */
const PALM = 0.046;
/** Metres to a wall that somebody goes along with a hand on it, and to one that they rest it on. */
const BESIDE = 0.5;
const CLOSE = 0.68;
/** Seconds of standing before that, how long it lies there, and how long until it does so again. */
const SETTLES = 0.7;
const LIES = 5;
const AGAIN = 16;
/** The same for one that is drawn along a wall as they walk. */
const TRAILS = 3.6;
const LATER = 5;
/** Metres a second into a wall for which somebody puts a hand out, and seconds until they hit it. */
const RUSH = 0.7;
const SOON = 0.42;
/** Faster than this, nobody runs a hand along anything. */
const BRISK = 4.4;
/** Seconds between two looks round. */
const LOOKS = 0.08;
/** Degrees to its own side in which a hand looks for something to lie on. The first is for a brace. */
const ways = [9, 34, 48] as const;
/** Hands go on what stands there. Plants give way, and are only something to be held off. */
const FIRM = ['terrain', 'built'] as const;
const AHEAD = ['terrain', 'static'] as const;
const rad = Math.PI / 180;

/** Somebody who may put a hand on something. */
export interface Toucher {
  readonly dt: number;
  readonly eye: Vector3;
  readonly turn: Quaternion;
  readonly yaw: number;
  /** The way that they go, in metres a second. */
  readonly course: Vector3;
  /** Whether each hand has nothing else to do, the left one first. */
  readonly free: readonly [boolean, boolean];
  /** How much of a stroke they swim, from 0 to 1. Then a hand is only put out to stop them. */
  readonly stroke: number;
  /** From a point in the world to where it shows beside the hands. */
  readonly toView: (point: Vector3, out: Vector3) => Vector3;
}

/** One hand on something, in the space that the hands are drawn in. */
export interface Rest {
  readonly pose: Pose;
  /** How far it is on its way there, from 0 to 1. */
  readonly amount: number;
}

class Palm implements Rest {
  readonly pose = blank();
  amount = 0;
  /** Where it lies in the world, and which way that faces. */
  readonly at = new Vector3();
  readonly normal = new Vector3();
  /** Where it has to be by now, once it is drawn along. */
  readonly goal = new Vector3();
  held = false;
  /** Put out in a hurry, against something that they would run into. */
  braced = false;
  landed = false;
  /** They went past it, and it is drawn along behind them. */
  trails = false;
  time = 0;
  wait = 0;
}

const [seen, facing, fingers, ray, spot, from] = [0, 1, 2, 3, 4, 5].map(() => new Vector3()) as [
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
];
const back = new Quaternion();

/**
 * Hands that know what is beside them. One goes to a wall that somebody squeezes past, rests on the
 * rock that they stand at, and comes up before a wall that they are about to run into. It stays
 * where it is in the world for as long as an arm is long, and from then on it is drawn along.
 */
export class Feeler {
  readonly palms: readonly [Palm, Palm] = [new Palm(), new Palm()];
  /** Hands that have come down on something since the start, and how hard the last one did. */
  touches = 0;
  force = 0;
  private lookIn = 0;
  private stood = 0;

  forget(): void {
    for (const palm of this.palms) {
      palm.held = palm.landed = palm.trails = false;
      palm.amount = palm.wait = 0;
    }
  }

  update(who: Toucher, physics: Pick<PhysicsService, 'raycast'> | undefined): void {
    const { dt, course } = who;
    if (dt <= 0) return;
    const pace = Math.hypot(course.x, course.z);
    this.stood = pace < 0.25 ? this.stood + dt : 0;
    this.lookIn -= dt;
    const looks = this.lookIn <= 0;
    if (looks) this.lookIn = LOOKS;
    for (const [i, palm] of this.palms.entries()) {
      const side = i ? 1 : -1;
      palm.time += dt;
      palm.wait = Math.max(0, palm.wait - dt);
      const free = who.free[side > 0 ? 1 : 0];
      if (palm.held) this.hold(palm, who, side, pace, free, looks ? physics : undefined);
      else if (looks && physics && free) this.look(palm, who, side, physics);
      const rate = palm.held ? (palm.braced ? 17 : 8.5) : 7;
      palm.amount += (Number(palm.held) - palm.amount) * ease(dt, rate);
      if (palm.amount < 0.004 && !palm.held) palm.amount = 0;
      if (palm.held && !palm.landed && palm.amount > 0.86) {
        palm.landed = true;
        this.touches++;
        this.force = palm.braced ? clamp(0.5 + 0.2 * pace, 0, 1) : 0.3;
      }
      if (palm.amount > 0) this.lay(palm, who, side);
    }
  }

  /** Metres from its shoulder to that point, or Infinity where no arm would go. */
  private strain(point: Vector3, who: Toucher, side: -1 | 1): number {
    const { x, y, z } = who.toView(point, seen);
    // Beside or behind them, or over their head, they would not see their own hand.
    if (z > -0.26 || x * side < -0.12 || y > 0.24 || y < -0.42) return Infinity;
    return Math.hypot(x + SHOULDER.x * side, y - SHOULDER.y, z - SHOULDER.z);
  }

  /** Whether it still lies well, or has to be taken along. */
  private hold(
    palm: Palm,
    who: Toucher,
    side: -1 | 1,
    pace: number,
    free: boolean,
    physics: Pick<PhysicsService, 'raycast'> | undefined,
  ): void {
    const { at, normal } = palm;
    const { dt, course } = who;
    if (palm.trails) {
      // Along the wall and not into it, as fast as they go themselves.
      at.addScaledVector(course, dt).addScaledVector(normal, -course.dot(normal) * dt);
      at.lerp(palm.goal, ease(dt, 9));
      palm.goal.addScaledVector(course, dt);
    }
    const far = this.strain(at, who, side);
    const over =
      palm.time > (palm.braced ? 1.1 : palm.trails ? TRAILS : LIES) && (palm.trails || pace < 0.25);
    if (!free || over || pace > BRISK + 1.2) {
      this.leave(palm, over ? AGAIN : LATER);
      return;
    }
    if (palm.trails ? !physics : far < DRAWN) {
      if (palm.trails && far === Infinity && palm.time > 0.4) this.leave(palm, LATER);
      return;
    }
    // Asked only a few times a second, and until then it stays a little behind.
    if (!physics) return;
    const next = pace > 0.25 && !palm.braced ? this.cast(who, side, ways[2], FIRM, physics) : null;
    if (next === null || next > BESIDE + 0.12 || this.strain(spot, who, side) > DRAWN) {
      this.leave(palm, palm.trails ? LATER : 0.4);
      return;
    }
    if (!palm.trails) palm.time = 0;
    palm.trails = true;
    palm.goal.copy(spot);
    normal.lerp(facing, 0.5).normalize();
  }

  private leave(palm: Palm, wait: number): void {
    palm.held = palm.trails = false;
    palm.wait = wait;
  }

  /** What is there, that many degrees to that side, in `spot` and `facing`. Returns how far off. */
  private cast(
    { eye, yaw }: Toucher,
    side: -1 | 1,
    way: number,
    groups: typeof FIRM | typeof AHEAD,
    physics: Pick<PhysicsService, 'raycast'>,
  ): number | null {
    const turn = yaw - side * way * rad;
    ray.set(-Math.sin(turn), 0, -Math.cos(turn));
    // From where the arms hang, a little under the eyes.
    const origin: Vec3 = [eye.x, eye.y - 0.14, eye.z];
    const hit = physics.raycast(origin, [ray.x, ray.y, ray.z], 1.5, groups);
    // Nobody leans on the ground, or on a ceiling.
    if (!hit || Math.abs(hit.normal[1]) > 0.62) return null;
    facing.fromArray(hit.normal);
    spot.fromArray(hit.point);
    return Math.abs(ray.dot(facing)) * hit.distance;
  }

  private look(
    palm: Palm,
    who: Toucher,
    side: -1 | 1,
    physics: Pick<PhysicsService, 'raycast'>,
  ): void {
    const { course, stroke } = who;
    for (const [n, way] of ways.entries()) {
      const brace = n === 0;
      if (!brace && (palm.wait > 0 || stroke > 0.3 || palm.amount > 0.3)) continue;
      const gap = this.cast(who, side, way, brace ? AHEAD : FIRM, physics);
      if (gap === null) continue;
      const pace = Math.hypot(course.x, course.z);
      if (brace) {
        const into = -course.dot(facing);
        if (into < RUSH || gap - 0.32 > into * SOON || gap > 1.15) continue;
        // It is put out to where they will be by then.
        spot.addScaledVector(from.copy(course).addScaledVector(facing, into), 0.1);
      } else {
        if (pace > BRISK) continue;
        const rests = this.stood > SETTLES && gap < CLOSE;
        const passes = pace > 0.25 && gap < BESIDE;
        if (!rests && !passes) continue;
        // Hands are not put down in the same place twice.
        spot.y += 0.03 * Math.sin(palm.time * 3.7 + side);
      }
      // Too far off now can be close enough by the time that the hand is there.
      if (this.strain(spot, who, side) > (brace ? 1.1 : REACHES + 0.04)) continue;
      palm.at.copy(spot);
      palm.normal.copy(facing);
      palm.held = true;
      palm.braced = brace;
      palm.landed = false;
      palm.time = 0;
      return;
    }
  }

  /** How the hand lies there, as they see it now. */
  private lay(palm: Palm, who: Toucher, side: -1 | 1): void {
    const { at, normal, amount, braced } = palm;
    back.copy(who.turn).invert();
    // It comes in from a little way off, and settles on it.
    from.copy(at).addScaledVector(normal, PALM + 0.07 * (1 - smooth(amount)));
    who.toView(from, seen);
    // Too far to be reached yet, the arm is only held out towards it.
    from.set(SHOULDER.x * -side, SHOULDER.y, SHOULDER.z);
    const long = seen.distanceTo(from);
    if (long > DRAWN)
      seen
        .sub(from)
        .multiplyScalar(DRAWN / long)
        .add(from);
    // Up along the wall, and ahead along it the more it goes past them.
    ray.set(0, 0, -1).applyQuaternion(who.turn);
    ray.y = 0;
    ray.normalize();
    fingers.set(0, 1, 0).addScaledVector(ray, 0.55);
    fingers.addScaledVector(normal, -fingers.dot(normal)).normalize();
    // Of a wall at their side only the fingers and the heel of the hand touch anything.
    const aside = ramp(1 - Math.abs(ray.dot(normal)), 0.35, 1);
    fingers.addScaledVector(normal, -0.3 * aside).applyQuaternion(back);
    facing
      .copy(normal)
      .negate()
      .addScaledVector(ray, 0.45 * aside)
      .applyQuaternion(back);
    const mirror = -side;
    const push = smooth(amount);
    palm.pose.set(
      pose(
        [seen.x * mirror, seen.y, seen.z],
        [fingers.x * mirror, fingers.y, fingers.z],
        [facing.x * mirror, facing.y, facing.z],
        braced ? curls.flat : [0.1, 0.08, 0.1, 0.16],
        { thumb: 0.02, spread: 0.05 + 0.05 * push, elbow: braced ? 0.65 : 0.5 },
      ),
    );
  }
}

import { Quaternion, Vector3 } from 'three';
import type { Escorted, Vec3 } from '../contracts';
import { chance } from './land';
import { dread, felt, within } from './neighbours';
import type { Point } from './round';
import { apart, clamp, ease, type Sea } from './sea';
import { uneven } from '../core/uneven';

const { abs, asin, atan2, ceil, cos, exp, floor, hypot, max, min, round, sign, sin, sqrt } = Math;

/** How many there can be, and how many come to a hull that is still new to the sea. */
export const MOST = 12;
const FIRST = 3;
/** Metres that each keeps from the skin of the hull, and the thickness of its own body. */
const GAP = 0.24;
const GIRTH = 0.13;
/** Metres from the middle of the hull to where a wing is safely gone round. */
const ROUND = 2.85;
/** Seconds for which the motors have to give all they have before anybody minds. */
const MINDS = 0.45;
/** Seconds of calm until the first of those still about comes back, and until the first new one does. */
const [BACK, NEW] = [8, 11];
/** Metres to the hull from which one that has fled still finds back to it. */
const FINDS = 24;
/** Metres behind the hull that new ones come from. */
const BEHIND = 16;
/** Metres to somebody at which one that is on its way out of here cannot be made out any more. */
const DIM = 24;
/** Metres a second lost in one frame that make all of them jump. */
const JOLT = 1.7;
/** Seconds on its back until they go round to the other side of it. */
const TURNED = 2.5;
/** Seconds that each keeps one place for. */
const KEEPS = 17;

/**
 * Places round the hull: to starboard and astern, in metres. They take turns between right under it,
 * out by the tips, and trailing behind, so that a few of them are in sight from anywhere.
 */
const seats: readonly (readonly [x: number, z: number, down: number])[] = [
  [1.3, 0.1, 0],
  [-2.12, 0.8, 0.12],
  [0.5, 2.25, 0.2],
  [-1.35, 0.3, 0.05],
  [2.05, 0.75, 0.15],
  [-0.45, 2, 0.35],
  [1.2, -0.5, 0.2],
  [-1.75, 0.55, 0.3],
  [1.7, 1.35, 0.3],
  [-1.2, -0.35, 0.12],
  [2.3, 1.1, 0.15],
  [-1.65, 1.5, 0.2],
];

export type EscortMood = 'away' | 'coming' | 'with' | 'fled' | 'leaving';

/** One of them. Its own way through the water is on top of `carry`, its share of the hull's. */
export class Escort {
  mood: EscortMood = 'away';
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  roll = 0;
  beat: number;
  bend = 0;
  rise = 0;
  push = 0.3;
  /** How much there is to see of it. */
  here = 0;
  readonly v = new Vector3();
  carry = 0;
  bed = -Infinity;
  since = 0;
  /** From 0 to 1. Some lose theirs before others do. */
  readonly nerve: number;

  constructor(readonly index: number) {
    this.nerve = chance(index * 3.7 + 0.3);
    this.beat = this.nerve * 6.28;
  }
}

/**
 * Small swimmers that keep under the wings of a hull, as others do with a ray. The water that it
 * pushes carries them, so they hardly work for it. They lie closer in when a swell is due, and one
 * or two go out in front to see what is there. Full speed or anything that hunts scatters them, and
 * once it has been calm for a while they come back.
 */
export class Escorts {
  readonly each = Array.from({ length: MOST }, (_, i) => new Escort(i));
  /** Set for one frame, as they scatter. */
  rush = false;
  /** Seconds since anything last gave them a reason to go. */
  calm = 0;
  private id = 0;
  private known = false;
  private rushed = 0;
  private frame = 0;
  /** Seconds that the hull has been on its back, and whether they have gone round to what is under it now. */
  private capsized = 0;
  private over = false;
  private readonly was = new Vector3();
  private readonly velocity = new Vector3();
  private readonly moved = new Vector3();
  private readonly jolt = new Vector3();
  private readonly turn = new Vector3();
  private readonly ahead = new Vector3();
  private readonly right = new Vector3();
  private readonly at = new Vector3();
  private readonly goal = new Vector3();
  private readonly own = new Vector3();
  private readonly spot: Point = [0, 0, 0];
  private readonly go: Point = [0, 0, 0];

  /** Nobody saw what became of them. */
  forget(): void {
    this.known = false;
    this.calm = this.rushed = 0;
    for (const one of this.each) {
      one.mood = 'away';
      one.here = 0;
    }
  }

  /** `eye` is where somebody looks from. */
  update(sea: Sea, dt: number, hull: Escorted | null, eye: Vec3): void {
    this.rush = false;
    this.frame++;
    if (dt <= 0) return;
    const at = hull && this.afloat(sea, hull) ? hull : null;
    if (at) this.follow(sea, dt, at, eye);
    else {
      this.known = false;
      this.velocity.multiplyScalar(exp(-2 * dt));
      this.moved.set(0, 0, 0);
      this.calm = 0;
    }
    const want = at ? round(FIRST + (MOST - FIRST) * sqrt(at.grown)) : 0;
    for (const one of this.each) this.live(one, sea, dt, at, eye, one.index < want);
  }

  /** In the sea, and not up on a bank. For a moment it may well be over the water. */
  private afloat(sea: Sea, { position: { x, y, z } }: Escorted): boolean {
    const bed = sea.floor(x, z, y + 1);
    return y < 4 && bed !== null && bed < min(y, 0) - 0.8;
  }

  /** What the hull does, and whether that is any reason to go. */
  private follow(sea: Sea, dt: number, hull: Escorted, eye: Vec3): void {
    const { was, velocity, moved, jolt, ahead, right, each } = this;
    const { x, y, z } = hull.position;
    const here: Vec3 = [x, y, z];
    if (!this.known || this.id !== hull.id) {
      // One that was left somewhere has had company all the while.
      const unseen = !this.known && !hull.flown && apart(here, eye) > 20;
      const over = this.known;
      this.known = true;
      this.id = hull.id;
      was.copy(hull.position);
      velocity.set(0, 0, 0);
      this.calm = unseen ? 60 : 0;
      for (const one of each) {
        if (unseen && one.mood === 'away') this.place(one, hull);
        if (over && one.mood === 'with') one.mood = 'coming';
      }
    }
    moved.subVectors(hull.position, was);
    was.copy(hull.position);
    ahead.set(0, 0, -1).applyQuaternion(hull.turn);
    right.set(1, 0, 0).applyQuaternion(hull.turn);
    // A roll takes them round with it. Once it goes on like that they want its shade again.
    const up = this.at.set(0, 1, 0).applyQuaternion(hull.turn).y;
    this.capsized = up < -0.3 ? this.capsized + dt : 0;
    if (this.over ? up > 0.3 : this.capsized > TURNED) this.over = !this.over;
    jolt.copy(velocity);
    // It was put somewhere else, and they with it.
    if (moved.length() > 6) velocity.set(0, 0, 0);
    else velocity.copy(moved).divideScalar(dt);
    jolt.sub(velocity);

    this.calm += dt;
    this.rushed = hull.rushed ? this.rushed + dt : 0;
    const { around } = sea;
    const hunter = within(here, around.hunters, 3) ?? within(here, around.alarms);
    if (hunter) this.scatter(hunter.position);
    else if (this.rushed > MINDS) this.scatter(null);
    else if (jolt.length() > JOLT + 30 * dt || around.clap * felt(y) > 0.8) this.flinch();
  }

  /** All of them out from under it at once, each its own way. */
  private scatter(from: Vec3 | null): void {
    const { each, velocity, right, was, own } = this;
    this.calm = 0;
    for (const one of each) {
      if (one.mood !== 'with' && one.mood !== 'coming') continue;
      const { position: p, index, nerve } = one;
      own.set(p[0], p[1], p[2]).sub(was);
      const side = sign(own.dot(right)) || 1;
      own.normalize().addScaledVector(right, side * (0.7 + 0.5 * nerve));
      own.y += 0.9 * sin(index * 2.3) - 0.35;
      if (from) {
        this.at.set(p[0] - from[0], p[1] - from[1], p[2] - from[2]).normalize();
        own.addScaledVector(this.at, 1.6);
      }
      own.normalize().multiplyScalar(5 + 2.5 * nerve);
      one.v.addScaledVector(velocity, 0.75 * one.carry).add(own);
      one.carry = 0;
      one.mood = 'fled';
      one.since = 0;
      if (one.here > 0.5) this.rush = true;
    }
  }

  /** A knock, or thunder. They are out from under it and back before it has stopped ringing. */
  private flinch(): void {
    for (const one of this.each) {
      if (one.mood !== 'with') continue;
      const { index, nerve, position: p } = one;
      const side =
        sign(
          this.own
            .set(...p)
            .sub(this.was)
            .dot(this.right),
        ) || 1;
      one.v.addScaledVector(this.right, side * (1.4 + 1.6 * nerve));
      one.v.y -= 1.1 + 0.9 * sin(index * 1.9);
    }
  }

  /** Under it, as if it had never been anywhere else. */
  private place(one: Escort, hull: Escorted): void {
    const { goal, ahead } = this;
    this.seat(one, hull, 0, 0, goal);
    goal.applyQuaternion(hull.turn).add(hull.position).toArray(one.position);
    ahead.set(0, 0, -1).applyQuaternion(hull.turn).toArray(one.nose);
    one.v.set(0, 0, 0);
    one.mood = 'with';
    one.carry = one.here = 1;
    one.since = 0;
  }

  /** From out of the dark behind it, below everything that somebody in it can see. */
  private arrive(one: Escort, sea: Sea, hull: Escorted, eye: Vec3): void {
    const { at, ahead } = this;
    const { position: h } = hull;
    if (hull.flown) at.copy(ahead).negate();
    else at.set(h.x - eye[0], 0, h.z - eye[2]);
    at.y = 0;
    if (at.lengthSq() < 0.01) at.set(0, 0, 1);
    at.normalize();
    const side = (one.nerve - 0.5) * 7;
    for (const far of [BEHIND, BEHIND / 2, 4]) {
      const [x, z] = [h.x + at.x * far - at.z * side, h.z + at.z * far + at.x * side];
      const bed = sea.floor(x, z, h.y + 2) ?? Infinity;
      const y = max(h.y - 2.2 - 2 * one.nerve, bed + 0.5);
      if (y > min(h.y, -0.6)) continue;
      one.position[0] = x;
      one.position[1] = y;
      one.position[2] = z;
      one.bed = bed;
      at.negate().toArray(one.nose);
      one.v.set(0, 0, 0);
      one.mood = 'coming';
      one.carry = 1;
      one.here = one.since = 0;
      return;
    }
  }

  /** Where one of them wants to be, in the frame of the hull. `pace` is how fast that goes ahead. */
  private seat(
    { index, nerve }: Escort,
    hull: Escorted,
    time: number,
    pace: number,
    out: Vector3,
  ): boolean {
    // They change places now and then, one a little after another.
    const turns = floor((time + index * 0.9) / KEEPS);
    const [sx, sz, down] = seats[(index + turns) % seats.length] ?? [1.3, 0, 0];
    const gather = max(0, hull.beat);
    const loose = (0.09 + 0.2 * (1 - min(1, abs(pace) / 4))) * (1 - 0.6 * gather);
    const own = nerve * 40 + index;
    const sway = (rate: number, more: number) => sin(time * rate + own + more);
    // Out in front of the nose, where whoever is in there can see them as well.
    const scout = floor(time / 11) % 5;
    if (pace > 1.6 && gather < 0.25 && (index === scout || index === scout + 5)) {
      const side = index % 2 ? 1 : -1;
      out.set(
        side * (0.95 + 0.4 * sway(0.7, 0)),
        -0.12 + 0.22 * sway(0.9, 1.3),
        -3.5 + 0.45 * sway(0.53, 2.6),
      );
      return true;
    }
    const x = sx + loose * 1.3 * sway(0.61, 0);
    const z = sz + loose * 1.6 * sway(0.47, 2.1);
    const [low, high] = hull.over(x, z) ?? [-0.2, 0.2];
    const off = (GAP + down * (1 - 0.7 * gather)) * (1 + loose);
    const bob = 0.5 * loose * sway(0.83, 4);
    out.set(x, this.over ? high + off - bob : low - off + bob, z);
    return false;
  }

  private live(
    one: Escort,
    sea: Sea,
    dt: number,
    hull: Escorted | null,
    eye: Vec3,
    wanted: boolean,
  ): void {
    const { index, nerve } = one;
    const { calm } = this;
    const shy = hull ? dread(sea.around, hull.position.y, nerve) > 0.4 : true;
    const far = hull ? this.own.set(...one.position).distanceTo(hull.position) : Infinity;
    one.since += dt;
    switch (one.mood) {
      case 'away':
        if (hull && wanted && !shy && calm > NEW + 3 * index) this.arrive(one, sea, hull, eye);
        return;
      case 'coming':
      case 'with':
        if (shy || !wanted || !hull) {
          one.mood = 'leaving';
          one.since = 0;
          one.v.addScaledVector(this.velocity, one.carry);
          one.carry = 0;
        }
        break;
      case 'fled':
      case 'leaving':
        if (hull && wanted && !shy && calm > BACK + 0.8 * index && far < FINDS) {
          one.mood = 'coming';
          one.since = 0;
        }
    }
    const steps = ceil(dt / 0.034);
    const { v, position: p } = one;
    const [wx, wy, wz] = [v.x, v.y, v.z];
    const attached = hull && (one.mood === 'with' || one.mood === 'coming') ? hull : null;
    if (attached) {
      // The whole of it is behind them once they have caught up with the water round it.
      const before = one.carry;
      one.carry = min(1, one.carry + dt / 1.4);
      v.addScaledVector(this.velocity, before - one.carry);
      p[0] += this.moved.x * one.carry;
      p[1] += this.moved.y * one.carry;
      p[2] += this.moved.z * one.carry;
      // It gets away under them by a little, and they by a little under it.
      if (this.jolt.length() < JOLT + 30 * dt) v.addScaledVector(this.jolt, 0.35 * one.carry);
      for (let i = 0; i < steps; i++) this.ride(one, sea, dt / steps, attached);
    } else this.stray(one, sea, dt);
    this.shun(one, sea, dt);
    this.hold(one, sea, dt);
    this.carriage(one, dt, attached, hypot(v.x - wx, v.y - wy, v.z - wz) / dt);

    const off = apart(p, eye);
    const goes = !attached && off > DIM;
    one.here = clamp(one.here + (goes ? -dt / 1.5 : dt / 1.6));
    if (!one.here) one.mood = 'away';
  }

  private readonly unturn = new Quaternion();
  /** One step for one that swims with it, in the frame of the hull. */
  private ride(one: Escort, sea: Sea, dt: number, hull: Escorted): void {
    const { at, goal, own, ahead, velocity } = this;
    const { position: p, v } = one;
    const back = this.unturn.copy(hull.turn).conjugate();
    at.set(...p)
      .sub(hull.position)
      .applyQuaternion(back);
    own.copy(v).applyQuaternion(back);
    const out = this.seat(one, hull, sea.time, velocity.dot(ahead), goal);
    const room = hull.position.y - one.bed;
    const over = hull.over(goal.x, goal.z);
    // With the bed right under it there is only the water over its wings.
    if (!out && room < 1.15 && over) {
      goal.x = sign(goal.x) * max(1.35, abs(goal.x));
      const [low, high] = hull.over(goal.x, goal.z) ?? over;
      goal.y = this.over ? low - GAP - 0.1 : high + GAP + 0.1;
    }
    if (over && (goal.y < over[0] ? at.y > over[1] : at.y < over[0])) {
      // That is on the other side of a wing, so it is round the end of it.
      goal.x = (sign(at.x) || 1) * ROUND;
      if (hull.over(at.x, at.z)) goal.y = at.y;
    }
    const near = at.distanceTo(goal);
    if (one.mood === 'coming' && near < 0.7) one.mood = 'with';
    // Quick to the sides and up, and softer ahead, where it slides back and forth.
    const most = one.mood === 'coming' ? 4.2 : 3;
    goal.sub(at);
    for (const [axis, w] of [
      ['x', 5],
      ['y', 6],
      ['z', 3.2],
    ] as const) {
      const pull = clamp(goal[axis], (-2 * most) / w, (2 * most) / w);
      own[axis] = (own[axis] + w * w * pull * dt) / (1 + 2 * w * dt);
      at[axis] += own[axis] * dt;
    }
    const skin = hull.over(at.x, at.z);
    if (skin && at.y > skin[0] - GIRTH && at.y < skin[1] + GIRTH) {
      const under = at.y < (skin[0] + skin[1]) / 2;
      at.y = under ? skin[0] - GIRTH : skin[1] + GIRTH;
      own.y = under ? min(0, own.y) : max(0, own.y);
    }
    at.applyQuaternion(hull.turn).add(hull.position).toArray(p);
    v.copy(own).applyQuaternion(hull.turn);
  }

  /** Gone from it: first as fast as it can, and then about, or down and away. */
  private stray(one: Escort, sea: Sea, dt: number): void {
    const { v, position: p, index, nerve } = one;
    v.multiplyScalar(exp(-(one.since < 0.5 ? 0.5 : 1.7) * dt));
    const turn = sea.time * 0.4 + index * 2.4;
    const pace = one.mood === 'leaving' ? 1.6 : 0.7;
    this.own.set(cos(turn * 0.6 + nerve * 6), one.mood === 'leaving' ? -0.5 : 0.1 * sin(turn), 0);
    this.own.z = sin(turn * 0.6 + nerve * 6);
    v.addScaledVector(this.own, pace * 1.7 * dt);
    p[0] += v.x * dt;
    p[1] += v.y * dt;
    p[2] += v.z * dt;
  }

  /** Out of the way of somebody who is swimming there themselves. */
  private shun({ position: p, v }: Escort, { visitor }: Sea, dt: number): void {
    if (!visitor.near || visitor.craft) return;
    const reach = 1.2 + 0.6 * max(0, visitor.speed - 1);
    const far = max(0.1, apart(p, visitor.position));
    if (far >= reach) return;
    const kick = (22 * (1 - far / reach) * dt) / far;
    this.own.set(...p).sub(this.turn.set(...visitor.position));
    v.addScaledVector(this.own, kick);
  }

  /** In the water, off the bed, and out of everything that somebody has built. */
  private hold(one: Escort, sea: Sea, dt: number): void {
    const { position: p, v, index } = one;
    const { spot, go } = this;
    if ((this.frame + index) % 5 === 0 || one.bed === -Infinity)
      one.bed = sea.floor(p[0], p[2], p[1] + 2) ?? -Infinity;
    const low = one.bed + 0.2;
    const roof = -0.35 - (sea.rough ?? 0);
    const y = clamp(p[1], low, max(roof, low));
    if (y !== p[1]) v.y = 0;
    p[1] = y;
    const blocks = sea.walls.around(p, 3);
    if (!blocks) return;
    for (const k of [0, 1, 2] as const) spot[k] = p[k];
    v.toArray(go);
    if (!sea.walls.keep(spot, go, GIRTH, dt, { bed: low, roof, blocks })) return;
    for (const k of [0, 1, 2] as const) p[k] = spot[k];
    v.fromArray(go);
  }

  /** Which way it faces, and what its body does about that. */
  private carriage(one: Escort, dt: number, hull: Escorted | null, work: number): void {
    const { v, nose, carry, mood } = one;
    const { turn, ahead, right, velocity } = this;
    turn.copy(v).addScaledVector(velocity, carry);
    const speed = turn.length();
    // With nowhere to go they lie the way that it does.
    if (hull) turn.addScaledVector(ahead, mood === 'with' ? 0.9 : 0.2);
    if (turn.lengthSq() < 1e-4) turn.set(...nose);
    turn.normalize();
    const [yaw, pitch] = [atan2(nose[0], nose[2]), asin(clamp(nose[1], -1, 1))];
    const share = 1 - exp(-(mood === 'fled' && one.since < 0.6 ? 16 : 7) * dt);
    const aside = atan2(turn.x, turn.z) - yaw;
    const by = atan2(sin(aside), cos(aside)) * share;
    const up = (clamp(asin(clamp(turn.y, -1, 1)), -0.9, 0.9) - pitch) * share;
    nose[0] = sin(yaw + by) * cos(pitch + up);
    nose[1] = sin(pitch + up);
    nose[2] = cos(yaw + by) * cos(pitch + up);
    const soft = 1 - exp(-9 * dt);
    one.bend += (clamp((by / dt) * 0.14, -1.2, 1.2) - one.bend) * soft;
    one.rise += (clamp((up / dt) * 0.14, -0.6, 0.6) - one.rise) * soft;
    const lean = hull && mood === 'with' ? -asin(clamp(right.y, -1, 1)) : 0;
    one.roll += (lean + clamp(-by / dt / 6, -0.5, 0.5) - one.roll) * (1 - exp(-5 * dt));
    // The water does most of it for one that is in its place.
    const idle = 0.17 + 0.1 * sin(one.beat * 0.11 + one.index * 2.4);
    const rides = mood === 'with' ? idle : 0.3 + 0.1 * min(4, speed);
    const hard = clamp(rides + 0.035 * work, 0, mood === 'fled' && one.since < 1 ? 1.4 : 1);
    one.push += (hard - one.push) * (1 - exp(-(hard > one.push ? 11 : 3) * dt));
    const pace = mood === 'with' ? 1.6 + 0.12 * speed : min(5, speed);
    one.beat = (one.beat + dt * (5 + 7 * pace) * (0.4 + 0.8 * one.push)) % 6283.2;
  }

  /** How many of them somebody could count under it. */
  get along(): number {
    return this.each.filter(({ mood }) => mood === 'with').length;
  }

  /** How closely the light of the sea is followed by theirs: once with every beat. */
  static glow(elapsed: number, index: number): number {
    const t = (((elapsed - index * 0.05) % 12) + 12) % 12;
    return (
      exp(-(((t < 6 ? t : t - 12) / 0.5) ** 2)) + 0.15 * ease(uneven(elapsed * 0.6 + index), 0, 1)
    );
  }
}

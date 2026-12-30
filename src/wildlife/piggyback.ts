import { PETTING, stroking, type Call, type Vec3 } from '../contracts';
import { Countenance } from './countenance';
import { Ear } from './ear';
import { chance, settle } from './land';
import { dread, within } from './neighbours';
import { crownAt, lengthAt, placeOn, sizeAt, type Carriage } from './piggyback-body';
import { CARRIES, SHOULDER } from './raising';
import type { Point } from './round';
import { apart, clamp, ease, lit, Rover, Swing, veer, type Sea } from './sea';
import { uneven } from '../core/uneven';

const { asin, atan2, cos, exp, hypot, max, min, PI, sin } = Math;
const TURN = PI * 2;
const AXES = [0, 1, 2] as const;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A hand reaches this far, and a head is this far from their eyes while it is stroked. */
export const IN_REACH = 1.9;
const STROKED = 0.72;
/** Metres in front of their eyes at which it stops to ask, from there to its nose. */
const ASKS = 0.85;
/** Seconds between two times that it asks for a hand, and how often it asks then. */
const SELDOM = 55;
const ASKED = 2;
/** Metres a second that it can swim, just hatched and grown up. It is never left far behind. */
const PACE = [5.6, 11.5] as const;
/** Further off than this it has lost them, and comes after them out of sight. */
const LOST = 62;
const BACK_FROM = 27;
/** Metres from which it hears a whistle. */
const HEARS = 120;
/** Seconds that it takes from a shoulder to a bed, and the other way. */
export const HOPS = 0.85;
/** With somebody on its back, in metres a second: as fast as it goes, by itself, and held back. */
const CARRIED = { fast: 9.6, idle: 2.6, slow: 0.7 } as const;
/** Radians a second that it can come round with them. */
const COMES_ROUND = 1.5;
const FALLS = 9.4;
/** Seconds with a hand on its brow after which it has understood that it may go. */
export const PARTS = 4.4;
/** Seconds for which one that was let go stays when it comes by. */
const STAYS = 200;

export type PiggybackMood =
  /** Somebody else says where it is: a pair of hands, a shoulder, or a bed. */
  | ('held' | 'perched' | 'bed' | 'hops')
  | ('follows' | 'plays' | 'noses' | 'comes' | 'asks' | 'petted' | 'glad' | 'eats')
  | ('hides' | 'waits' | 'away' | 'carries')
  /** Its own kind is out there, and it looks from them to whoever raised it. */
  | ('torn' | 'parting' | 'goes');
export type PiggybackCall =
  | ('chirp' | 'ask' | 'purr' | 'glad' | 'start' | 'call' | 'sad' | 'munch' | 'sleep' | 'far')
  | 'leap';

/** Whoever raised it, as it finds them. */
export interface Carer {
  readonly eye: Vec3;
  readonly gaze: Vec3;
  /** The way that they face, level. */
  readonly front: Vec3;
  readonly place: 'sea' | 'home' | 'craft' | 'land';
  /** Where they were last seen in the water. */
  readonly water: Vec3;
}

/** Moods in which a hand may be put out to it. */
const ASKABLE = new Set<PiggybackMood>(['follows', 'plays', 'noses', 'comes', 'asks', 'torn']);
/** Moods in which it swims about as it likes, and can be called away from. */
const LOOSE = new Set<PiggybackMood>(['follows', 'plays', 'noses', 'comes', 'asks', 'waits']);

/**
 * One that somebody has raised. It thinks that they are its mother: a small one sits on their shoulder
 * and hides behind them, and a large one takes them on its back. It is only ever lost for a moment,
 * and nothing in the sea can hurt it.
 */
export class Piggyback {
  rover = new Rover(0.25, 0.3, { girth: 0.12, fore: 0.14, aft: 0.18 });
  mood: PiggybackMood = 'away';
  act: PiggybackCall | null = null;
  private says: PiggybackCall | null = null;
  private readonly looks = new Countenance();
  readonly mien = this.looks.mien;
  readonly face = this.looks.face;
  light = 0.3;
  /** Its flippers and its tail are drawn in, from 0 to 1. */
  tuck = 0;
  /** Seconds in this mood. */
  since = 0;
  /** It has not eaten for a while. Whoever runs all this says so. */
  hungry = false;
  /** Its own kind waits there. */
  kin: Vec3 | null = null;
  /** It was let go, and only comes by. */
  free = false;
  /** Seconds that one that comes by still has for them. */
  stays = STAYS;
  private grew = -1;
  private wait = 12;
  private asked = 0;
  private side = 1;
  private turned = 0;
  private lies = 0;
  /** Times that it still comes out of the water on its way, because it can. */
  private jumps = 0;
  private readonly ear = new Ear(0.3);
  private readonly goal: Point = [0, 0, 0];
  private readonly look: Point = [0, 0, 0];
  private readonly spot: Point = [0, 0, 0];
  private readonly toward: Point = [0, 0, 1];
  private readonly from: Point = [0, 0, 0];
  private readonly yaw = new Swing();
  private readonly pitch = new Swing();
  /** It is out of the water, and falls. */
  private flies = false;
  /** It has come up through the top of the water, or down on it. Whoever hears of that takes it back. */
  splashes = false;

  constructor(
    readonly seed: number,
    public grown: number,
  ) {
    this.fit();
  }

  get size(): number {
    return sizeAt(this.grown);
  }
  /** Small enough for a shoulder. */
  get small(): boolean {
    return this.grown < SHOULDER;
  }
  get strong(): boolean {
    return this.grown >= CARRIES;
  }
  /** Its position is not its own. */
  get carried(): boolean {
    return this.mood === 'held' || this.mood === 'perched' || this.mood === 'bed';
  }

  /** It has grown. It needs more room now. */
  private fit(): void {
    if (this.grew > 0 && lengthAt(this.grown) < this.grew * 1.08) return;
    const long = (this.grew = lengthAt(this.grown));
    const old = this.rover;
    const next = new Rover(0.12 + 0.13 * long, 0.16 + 0.12 * long, {
      ...{ girth: 0.06 + 0.115 * long, fore: 0.38 * long, aft: 0.45 * long },
    });
    next.place(old.position);
    for (const k of AXES) {
      next.velocity[k] = old.velocity[k];
      next.nose[k] = old.nose[k];
    }
    Object.assign(next, { beat: old.beat, roll: old.roll, push: old.push });
    this.rover = next;
  }

  become(mood: PiggybackMood): void {
    this.mood = mood;
    this.since = 0;
  }

  /** How it holds itself, for whoever puts something on its back. */
  private get carriage(): Carriage {
    return this.rover;
  }
  /** Where a point of its body at rest is now, in the metres that it has. */
  place(x: number, y: number, z: number, out: Point): Point {
    return placeOn(this.carriage, this.size, [x, y, z], out);
  }
  /** Where the palm lies now, or is about to. */
  palm(out: Point): Point {
    const along = this.mood === 'parting' ? 0 : stroking(this.since).along;
    return this.place(...crownAt(this.grown, along), out);
  }
  crown(out: Point): Point {
    return this.place(...crownAt(this.grown, 0), out);
  }

  /** It holds still for a hand, with its brow `far` metres from their eyes. */
  offers(far: number, eye: Vec3): boolean {
    if (!ASKABLE.has(this.mood) || far >= IN_REACH) return false;
    // Nobody says goodbye to its tail.
    return this.mood !== 'torn' || this.faces(eye) > 0.55;
  }
  /** From 1, for somebody straight ahead of it, to -1. */
  private faces(at: Vec3): number {
    const { nose: n, position: p } = this.rover;
    const off = max(1e-3, apart(at, p));
    return AXES.reduce<number>((sum, k) => sum + (n[k] * (at[k] - p[k])) / off, 0);
  }

  pet(): boolean {
    if (!ASKABLE.has(this.mood)) return false;
    this.become(this.mood === 'torn' ? 'parting' : 'petted');
    return true;
  }

  /** The hand goes away before it is done. Returns whether it got anything out of it. */
  letGo(): boolean {
    if (this.mood === 'parting') {
      this.become('torn');
      return false;
    }
    if (this.mood !== 'petted') return false;
    const stroked = this.since > PETTING.touch + 0.3;
    this.become(stroked ? 'glad' : 'asks');
    this.wait = 4;
    if (stroked) this.says = 'glad';
    return stroked;
  }

  /** Go to its own kind, and wherever they go. */
  leaveWith(kin: Vec3 | null): void {
    this.become('goes');
    this.kin = kin;
    this.asked = this.lies = 0;
    this.jumps = 1;
    this.says = 'call';
  }

  feed(): void {
    this.become('eats');
    this.asked = 0;
    this.says = 'munch';
  }

  /** Somebody has climbed on, or let go. */
  carry(on: boolean): void {
    if (on === (this.mood === 'carries')) return;
    this.become(on ? 'carries' : 'follows');
    this.wait = 25;
    this.yaw.speed = this.pitch.speed = 0;
    if (on) this.says = 'glad';
  }

  /** From wherever it is to somebody's shoulder, or to its bed. */
  hop(): void {
    for (const k of AXES) this.from[k] = this.rover.position[k];
    this.become('hops');
    this.says = 'chirp';
  }

  /** Let it be somewhere at once, facing along `nose`. */
  set(at: Vec3, nose: Vec3): void {
    const { rover } = this;
    const long = hypot(...nose) || 1;
    for (const k of AXES) {
      rover.position[k] = at[k];
      rover.velocity[k] = 0;
      rover.nose[k] = nose[k] / long;
    }
  }
  /** The same over some moments, while something else moves it. */
  bring(at: Vec3, nose: Vec3, rate: number, dt: number): void {
    const { position: p, nose: n, velocity: v } = this.rover;
    for (const k of AXES) {
      p[k] = settle(p[k], at[k], rate, dt);
      n[k] = settle(n[k], nose[k], rate, dt);
      v[k] = 0;
    }
    const long = hypot(...n) || 1;
    for (const k of AXES) n[k] /= long;
  }

  /** How it holds its face and its flippers while it is not swimming. */
  rests(
    sea: Sea,
    dt: number,
    eye: Vec3,
    how: {
      shut: number;
      ears: number;
      tilt?: number;
      watches: boolean;
      tuck?: number;
      glow?: number;
    },
  ): void {
    const { rover } = this;
    this.looks.hold(sea, dt, rover, eye, {
      ...{ plumes: how.ears, paws: 0, shut: how.shut, tilt: how.tilt ?? 0 },
      ...{ watches: how.watches, fond: true },
    });
    this.tuck = settle(this.tuck, how.tuck ?? 1, 5, dt);
    rover.push = settle(rover.push, 0.05, 4, dt);
    rover.bend = settle(rover.bend, 0, 4, dt);
    rover.roll = settle(rover.roll, 0, 5, dt);
    rover.beat += dt * 1.6;
    this.light = settle(this.light, how.glow ?? 0.35, 4, dt);
  }

  /** Every frame, whatever it is up to. `to` is where it hops to. */
  update(sea: Sea, dt: number, who: Carer, to: Vec3 | null): void {
    this.act = this.says;
    this.says = null;
    this.since += dt;
    this.wait -= dt;
    this.fit();
    if (this.carried) return;
    if (this.mood === 'hops') this.hopping(sea, dt, who, to);
    else if (this.mood !== 'carries') this.swims(sea, dt, who);
  }

  private hopping(sea: Sea, dt: number, { eye }: Carer, to: Vec3 | null): void {
    const { rover, from } = this;
    if (!to) {
      this.become('follows');
      return;
    }
    const t = ease(this.since, 0, HOPS);
    const { position: p, nose: n } = rover;
    const before: Point = [...p];
    for (const k of AXES) p[k] = mix(from[k], to[k], t);
    p[1] += 0.28 * sin(PI * t);
    const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
    const long = hypot(dx, dz);
    if (long > 0.1) {
      const climb = clamp((p[1] - before[1]) / max(1e-3, long * 0.02), -0.6, 0.6);
      for (const [k, v] of [dx / long, climb, dz / long].entries())
        n[k as 0 | 1 | 2] = settle(n[k as 0 | 1 | 2], v, 9, dt);
      const whole = hypot(...n) || 1;
      for (const k of AXES) n[k] /= whole;
    }
    this.rests(sea, dt, eye, { shut: 0, ears: 1, watches: false, tuck: 0.2, glow: 0.8 });
    rover.push = 0.9 * sin(PI * t);
    rover.beat += dt * 14;
  }

  private swims(sea: Sea, dt: number, who: Carer): void {
    const { rover, goal, look, spot, toward, size, grown, seed } = this;
    const { eye, gaze, place, water } = who;
    const { visitor, around, time } = sea;
    const p = rover.position;
    const long = lengthAt(grown);
    const far = apart(p, eye);
    const home = place === 'sea' || place === 'craft';
    /** Where they are, or were when there was still water round them. */
    const mark = home ? eye : water;
    const near = place === 'sea' && !visitor.craft;
    const top = mix(PACE[0], PACE[1], grown ** 0.7);

    const danger = within(p, around.hunters, 7) ?? within(eye, around.hunters, 5);
    const storm = dread(around, p[1], 0.4);
    const call = this.ear.hear(around.whistles, dt, p, HEARS);
    if (call) this.whistled(call, danger !== null);

    let pace = 1;
    let grip = 1.8;
    let ears = 0.25 + 0.2 * uneven(time * 0.6 + seed * 9);
    let shut = 0;
    let tilt = 0;
    let watches = far < 14 + long;
    let glow = 0.3 + 0.4 * sea.dark;
    let spin = 0;
    let under = 0.8;
    for (const k of AXES) look[k] = p[k] + rover.nose[k];
    look[1] += 0;

    const leaves = this.mood === 'goes';
    if (far > LOST && !leaves && this.mood !== 'away') this.become(home ? 'away' : 'waits');
    if (danger && (LOOSE.has(this.mood) || this.mood === 'glad') && near && !this.strong) {
      this.become('hides');
      this.act = 'start';
    }
    if (
      !near &&
      ['comes', 'asks', 'petted', 'glad', 'hides', 'torn', 'parting'].includes(this.mood)
    )
      this.become(home ? 'follows' : 'waits');

    /** Its place beside them: behind one shoulder, and a little higher or lower all the time. */
    const beside = (out: number, round: number) => {
      const a = atan2(who.front[0], who.front[2]) + this.side * round + 0.3 * uneven(time * 0.21);
      goal[0] = mark[0] + out * sin(a);
      goal[2] = mark[2] + out * cos(a);
      goal[1] = mark[1] - 0.12 - 0.1 * long + (0.18 + 0.1 * long) * uneven(time * 0.47 + seed * 5);
    };

    switch (this.mood) {
      case 'follows': {
        const out = 0.75 + 0.62 * long + (visitor.craft ? 5.5 : 0);
        beside(out, visitor.craft ? 2.4 : 1.25);
        const off = apart(p, goal);
        pace = min(top, 0.7 + 1.5 * off + visitor.speed);
        grip = 2.4;
        if (visitor.speed > 1.5) for (const k of AXES) look[k] = p[k] + visitor.velocity[k];
        else for (const k of AXES) look[k] = eye[k];
        if (!home) this.become('waits');
        else if (near && visitor.speed < 1.2 && off < 2 + long && this.wait <= 0 && storm < 0.4) {
          const draw = chance(time * 0.7 + seed);
          if (this.hungry || (draw < 0.45 && this.turned > SELDOM)) {
            this.become('comes');
            this.asked = 0;
          } else {
            this.become(draw < 0.75 ? 'plays' : 'noses');
            this.side = chance(time) < 0.5 ? -1 : 1;
            this.act = 'chirp';
          }
        }
        this.turned += dt;
        break;
      }

      case 'plays': {
        // Round and round them, over and under, for as long as it feels like it.
        const a = this.since * (1.5 - 0.7 * grown) * this.side + seed * TURN;
        const out = 1.35 + 0.55 * long;
        goal[0] = eye[0] + out * sin(a);
        goal[1] = eye[1] - 0.1 + (0.45 + 0.12 * long) * sin(a * 1.7);
        goal[2] = eye[2] + out * cos(a);
        [pace, grip] = [min(top, 2.6 + 2.6 * grown), 3];
        ears = 0.8;
        glow += 0.3;
        if (this.since > 2.6 && this.since < 4) spin = TURN * ease(this.since, 2.6, 3.9);
        if (this.since > 7 || visitor.speed > 2.6) this.rest(9 + 10 * chance(time));
        break;
      }

      case 'noses': {
        // Something on the bed smells of something.
        const a = atan2(who.front[0], who.front[2]) + this.side * 0.6;
        const out = 2.6 + 0.6 * long;
        const [x, z] = [eye[0] + out * sin(a), eye[2] + out * cos(a)];
        const bed = sea.floor(x, z, eye[1] + 1);
        if (bed === null || eye[1] - bed > 9 || visitor.speed > 2) {
          this.rest(6);
          break;
        }
        [goal[0], goal[1], goal[2]] = [x, bed + 0.14 + 0.2 * long, z];
        for (const k of AXES) look[k] = goal[k];
        look[1] -= 1;
        [pace, grip] = [1.8, 2];
        watches = false;
        tilt = 0.25 * sin(this.since * 2.3);
        ears = 0.5 + 0.5 * sin(this.since * 3.1);
        if (this.since > 9) this.rest(14 + 14 * chance(time));
        break;
      }

      case 'comes':
      case 'asks': {
        const off = this.choose(eye, gaze, ASKS + 2 * size);
        for (const k of AXES) {
          goal[k] = spot[k];
          look[k] = eye[k];
        }
        ears = this.hungry ? -0.2 + 0.3 * uneven(time * 2) : 0.85;
        glow = 0.6;
        if (this.mood === 'comes') {
          [pace, grip] = [min(top, 0.8 + 1.1 * off + visitor.speed), 2.6];
          if (off < 0.4 + 0.1 * long) {
            this.become('asks');
            this.wait = 0.5;
          } else if (this.since > 14) this.rest(20);
          break;
        }
        [pace, grip] = [min(3.4, 0.8 + 1.1 * visitor.speed + off), 2.8];
        goal[1] += 0.04 * uneven(time * 1.7);
        tilt = 0.34 * clamp(2.2 * uneven(time * 0.75 + seed * 4), -1, 1);
        if (off > 3 + long) this.become('comes');
        else if (this.wait <= 0) {
          if (this.asked >= ASKED) this.rest(this.hungry ? 60 : 30);
          else {
            this.act = 'ask';
            this.asked++;
            this.wait = 6 + 3 * chance(time);
          }
        }
        this.turned = 0;
        break;
      }

      case 'petted':
      case 'parting': {
        const { press } = stroking(this.since);
        const says = this.mood === 'parting';
        const [rx, rz] = [-toward[2] * this.side, toward[0] * this.side];
        this.choose(eye, gaze, STROKED);
        // A large one turns more of its side to them, so that its nose does not end up in their face.
        const [a, b] = [mix(0.5, 0.9, grown), -mix(0.85, 0.42, grown)];
        const [nx, nz] = [a * rx + b * toward[0], a * rz + b * toward[2]];
        const [, up, along] = crownAt(grown, 0);
        const flat = hypot(nx, nz);
        goal[0] = spot[0] - (nx / flat) * along;
        goal[1] = spot[1] - up + 0.03 * press;
        goal[2] = spot[2] - (nz / flat) * along;
        for (const k of AXES) goal[k] = p[k] + (goal[k] - p[k]) * 2.8;
        look[0] = p[0] + nx * 4;
        look[1] = p[1] + (says ? -0.3 : 0.3);
        look[2] = p[2] + nz * 4;
        [pace, grip, under] = [2.6, 5, 3];
        watches = says;
        shut = ease(this.since, PETTING.touch - 0.12, PETTING.touch + 0.25);
        ears = says ? -0.35 : 0.3 - 0.9 * press;
        tilt = says ? 0.12 : -0.14 * shut + 0.12 * sin(this.since * 1.9);
        glow = 0.6 + 0.7 * shut;
        if (this.since - dt < PETTING.touch && this.since >= PETTING.touch) this.act = 'purr';
        if (!says && (this.since > PETTING.over || far > 3 + long)) {
          this.become('glad');
          this.act = 'glad';
        }
        break;
      }

      case 'glad': {
        this.choose(eye, gaze, ASKS + 0.4 + 2 * size);
        const t = this.since / 1.5;
        goal[0] = spot[0] + toward[2] * (0.6 + 0.2 * long) * sin(t * PI);
        goal[1] = spot[1] + 0.35 * sin(t * PI);
        goal[2] = spot[2] - toward[0] * (0.6 + 0.2 * long) * sin(t * PI);
        for (const k of AXES) look[k] = eye[k];
        [pace, grip] = [2.4, 3.2];
        [ears, glow] = [1, 1.1];
        shut = t < 0.7 ? 1 : 0;
        spin = TURN * ease(this.since, 0, 1.3);
        if (this.since > 2.2) this.rest(16 + 10 * chance(time));
        this.turned = 0;
        break;
      }

      case 'eats': {
        this.choose(eye, gaze, ASKS + 2 * size);
        for (const k of AXES) {
          goal[k] = spot[k];
          look[k] = eye[k];
        }
        // It chews with its whole head.
        look[1] += 0.5 * sin(this.since * 13) - 0.2;
        shut = 0.55 + 0.45 * sin(this.since * 6.5);
        ears = 0.6 + 0.4 * sin(this.since * 13);
        watches = false;
        if (this.since > 2.6) {
          this.become('glad');
          this.act = 'glad';
        }
        break;
      }

      case 'hides': {
        // Behind them, with them between it and whatever that is.
        const from = danger?.position ?? eye;
        const off = max(0.5, apart(eye, from));
        const out = 0.55 + 0.6 * long;
        for (const k of AXES) goal[k] = eye[k] + ((eye[k] - from[k]) / off) * out;
        goal[1] = max(goal[1], eye[1] - 0.6);
        for (const k of AXES) look[k] = from[k];
        [pace, grip] = [min(top, 2.5 + 2 * apart(p, goal) + visitor.speed), 4];
        ears = -1;
        glow = 0;
        if (danger) this.since = min(this.since, 1);
        else if (this.since > 5) this.rest(12);
        break;
      }

      case 'waits': {
        // They are where it cannot go. It keeps to the nearest water, and looks in at them.
        const a = time * 0.13 + seed * TURN;
        const out = (place === 'home' ? 6.5 : 3) + long;
        goal[0] = mark[0] + out * sin(a);
        goal[1] = mark[1] + (place === 'home' ? 0.3 : -0.5) + 0.5 * uneven(time * 0.3);
        goal[2] = mark[2] + out * cos(a);
        const looks = uneven(time * 0.24 + seed * 7) > 0.25;
        if (looks && far < 30) {
          for (const k of AXES) {
            goal[k] = p[k];
            look[k] = eye[k];
          }
          [pace, ears] = [0.4, 0.6];
        } else pace = 1.3;
        if (apart(p, mark) > 24) pace = top;
        if (home) this.rest(6);
        break;
      }

      case 'away': {
        // As soon as they stop somewhere it has caught up with them.
        for (const k of AXES) goal[k] = p[k];
        pace = 0;
        const calm = home && visitor.speed < 6 && visitor.near;
        this.lies = calm ? this.lies + dt : 0;
        if (this.lies > 2.5 && this.returns(sea, who)) {
          this.become('follows');
          this.act = 'call';
          this.wait = 8;
        }
        break;
      }

      case 'torn': {
        const { kin } = this;
        if (!kin) {
          this.rest(15);
          break;
        }
        // Between those and them. It cannot be on both sides at once.
        const off = max(1, apart(eye, kin));
        this.choose(eye, gaze, ASKS + 0.2 + 2 * size);
        const turns = this.since % 9;
        const back = turns < 5.2;
        const out = back ? 0 : 3.5;
        for (const k of AXES) {
          goal[k] = spot[k] + ((kin[k] - eye[k]) / off) * out;
          look[k] = back ? eye[k] : kin[k];
        }
        [pace, grip] = [min(top, 1 + 1.2 * apart(p, goal) + visitor.speed), 2];
        ears = back ? -0.3 : 0.9;
        tilt = back ? 0.2 * uneven(time * 0.8) : 0;
        if (this.since > 0.1 && turns < dt) this.act = 'sad';
        else if (turns >= 5.2 && turns - dt < 5.2) this.act = 'call';
        break;
      }

      case 'goes': {
        const to = this.kin ?? goal;
        const out = far;
        for (const k of AXES) goal[k] = to[k];
        [pace, grip] = [min(5.5, 1.6 + 0.6 * this.since), 1.4];
        ears = 0.7;
        glow = 0.9;
        // Once, on the way, it turns round.
        if (out > 9 + long && this.asked < 1) {
          this.asked = 1 + 1e-3;
          this.lies = 3.4;
          this.act = 'sad';
        }
        const sky = p[1] > -17 && out > 12 + long && this.asked >= 1 && this.lies <= 0;
        if (this.flies) this.jumps = 0;
        else if (this.jumps > 0 && sky) {
          // Once more, so that they see it. It has to be fast before it goes up.
          const [dx, dz] = [to[0] - p[0], to[2] - p[2]];
          const flat = max(1, hypot(dx, dz));
          const climb = rover.speed > 7.2 || p[1] < -9 ? 0.72 : p[1] > -5 ? -0.35 : 0;
          const level = Math.sqrt(1 - climb * climb) / flat;
          this.steer(sea, dt, eye, [dx * level, climb, dz * level], 1, 0);
          return;
        }
        if (this.lies > 0) {
          this.lies -= dt;
          for (const k of AXES) {
            goal[k] = p[k];
            look[k] = eye[k];
          }
          [pace, under, ears] = [0.3, 3, -0.2];
        }
        break;
      }

      default:
    }

    if (this.free && LOOSE.has(this.mood)) {
      this.stays -= dt;
      if (this.stays <= 0) {
        this.become('goes');
        this.asked = 0;
        this.lies = 0;
        for (const k of AXES) this.from[k] = p[k] - eye[k];
        const flat = hypot(this.from[0], this.from[2]) || 1;
        this.kin = [
          ...([p[0] + (this.from[0] / flat) * 90, p[1]] as const),
          p[2] + (this.from[2] / flat) * 90,
        ];
      }
    }

    if (this.leaps(sea, dt)) return;
    rover.swim(sea, dt, goal, pace, grip, look, under);
    if (visitor.near) {
      const room = visitor.craft ? 3 + 0.4 * long : 0.42 + 0.1 * long;
      const { position: v } = visitor;
      if (this.mood !== 'petted' && this.mood !== 'parting') rover.keepOff(v, room);
    }
    if (spin && !sea.still) rover.roll = spin * this.side;
    // A small one has to beat more often to get anywhere.
    rover.stroke(dt, mix(3.4, 1.1, grown ** 0.5), mix(2.8, 0.55, grown ** 0.5));
    this.tuck = settle(this.tuck, 0, 3, dt);
    const fond = this.mood === 'asks';
    this.looks.hold(sea, dt, rover, eye, { plumes: ears, paws: 0, shut, tilt, watches, fond });
    this.light = settle(this.light, glow + 0.25 * ease(lit(sea.lamps, p), 0.02, 0.4), 4, dt);
  }

  private rest(wait: number): void {
    this.become('follows');
    this.wait = wait;
  }

  /** Put it where they cannot see it come from. */
  private returns(sea: Sea, { eye, front }: Carer): boolean {
    const out = BACK_FROM;
    const at: Point = [eye[0] - front[0] * out, eye[1] - 1, eye[2] - front[2] * out];
    const bed = sea.floor(at[0], at[2], at[1] + 4);
    if (bed !== null) at[1] = max(at[1], bed + 1.2);
    if (at[1] > -0.8) at[1] = -0.8;
    if (bed !== null && bed > at[1] - 0.5) return false;
    this.set(at, front);
    this.rover.place(at);
    this.lies = 0;
    return true;
  }

  private whistled(call: Call, danger: boolean): void {
    if (call === 'twice') {
      this.act = 'call';
      return;
    }
    const { mood } = this;
    if (call === 'thrice') {
      if (LOOSE.has(mood)) this.become('hides');
    } else if (call === 'short-long') {
      this.act = 'call';
      if (mood === 'away') this.lies = 5;
      else if (LOOSE.has(mood) && mood !== 'waits' && !danger) {
        this.become('comes');
        this.asked = 0;
      }
    } else if (LOOSE.has(mood)) {
      this.act = 'chirp';
      if (call === 'falling') this.wait = max(this.wait, 25);
    }
  }

  /** The same as `Burble` does it: a place in front of their eyes that stays while they look about. */
  private choose(eye: Vec3, gaze: Vec3, metres: number): number {
    const { spot, toward, rover } = this;
    const flat = hypot(gaze[0], gaze[2]);
    const close = this.mood === 'petted' || this.mood === 'parting';
    const [gx, gz] = flat > 0.05 ? [gaze[0] / flat, gaze[2] / flat] : [toward[0], toward[2]];
    const climb = clamp(gaze[1], -0.6, 0.35);
    const out = metres * Math.sqrt(1 - climb * climb);
    const [x, y, z] = [
      eye[0] + gx * out,
      eye[1] + climb * metres - (close ? 0.12 : 0.16 + 0.05 * this.grew),
      eye[2] + gz * out,
    ];
    const comes = this.mood === 'comes';
    const slack = close ? 0.12 : this.mood === 'glad' ? 0 : 0.3 + 0.12 * this.grew;
    const off = hypot(x - spot[0], y - spot[1], z - spot[2]);
    if (off > slack || comes) {
      const by = comes ? 1 : (off - slack) / off;
      spot[0] += (x - spot[0]) * by;
      spot[1] += (y - spot[1]) * by;
      spot[2] += (z - spot[2]) * by;
      const long = max(0.05, hypot(spot[0] - eye[0], spot[2] - eye[2]));
      toward[0] = (spot[0] - eye[0]) / long;
      toward[2] = (spot[2] - eye[2]) / long;
    }
    return apart(rover.position, spot);
  }

  /** Out of the water on what it had when it came to the top of it. Returns whether it still is. */
  private leaps(sea: Sea, dt: number): boolean {
    const { rover } = this;
    const { position: p, velocity: v, nose: n } = rover;
    const roof = -0.1 - (sea.rough ?? 0);
    if (!this.flies) {
      const rises = v[1] > 2.4 && rover.speed > 5.5 && p[1] + v[1] * dt > roof - 0.35;
      if (!rises || (this.mood !== 'carries' && this.mood !== 'goes')) return false;
      this.flies = true;
      this.splashes = true;
      this.says = 'leap';
    }
    v[1] -= FALLS * dt;
    for (const k of AXES) p[k] += v[k] * dt;
    const speed = max(0.1, rover.speed);
    for (const k of AXES) n[k] = settle(n[k], v[k] / speed, 5, dt);
    const long = hypot(...n) || 1;
    for (const k of AXES) n[k] /= long;
    rover.push = settle(rover.push, 0.1, 5, dt);
    rover.rise = settle(rover.rise, -0.3, 3, dt);
    if (p[1] < roof - 0.4 && v[1] < 0) {
      this.flies = false;
      this.splashes = true;
      v[1] *= 0.55;
    }
    return true;
  }

  /**
   * With somebody on its back it goes where they look, and as fast as they lean. `ahead` and `left`
   * are how far they push that way, from -1 to 1.
   */
  steer(sea: Sea, dt: number, eye: Vec3, look: Vec3, ahead: number, left: number): void {
    const { rover, yaw, pitch } = this;
    const { position: p, velocity: v, nose: n } = rover;
    const glow = 0.7 + 0.4 * sea.dark;
    const lay = () => {
      this.looks.hold(sea, dt, rover, eye, {
        ...{ plumes: 0.3 - 0.9 * max(0, ahead), paws: 0, shut: 0, tilt: 0, watches: false },
      });
      this.light = settle(this.light, glow, 3, dt);
      this.tuck = settle(this.tuck, 0, 3, dt);
    };
    if (this.leaps(sea, dt)) {
      rover.stroke(dt, 0.6, 0.1);
      lay();
      return;
    }
    const want =
      ahead > 0 ? mix(CARRIED.idle, CARRIED.fast, ahead) : mix(CARRIED.idle, CARRIED.slow, -ahead);
    const heading = atan2(n[0], n[2]);
    const climb = asin(clamp(n[1], -1, 1));
    const to = atan2(look[0], look[2]) + 0.8 * left;
    const long = lengthAt(this.grown);
    // The bed ahead of it lifts its nose, and so does the top of the water press it down again.
    const speed = rover.speed;
    const reach = 1.5 + 0.55 * speed;
    const bed = max(
      sea.floor(p[0] + n[0] * reach, p[2] + n[2] * reach, p[1] + 3) ?? -Infinity,
      sea.floor(p[0], p[2], p[1] + 2) ?? -Infinity,
    );
    const room = 0.35 + 0.13 * long;
    let up = clamp(asin(clamp(look[1], -1, 1)), -1.1, 0.95);
    if (bed + room + 0.8 > p[1]) up = max(up, 0.9 * ease(bed + room + 0.9 - p[1], 0, 1.4));
    const slow = 0.55 + 0.45 * ease(speed, 0.5, 5);
    const turn = clamp(yaw.step(veer(heading, to), 2.4, dt), -COMES_ROUND * dt, COMES_ROUND * dt);
    yaw.speed = clamp(yaw.speed, -COMES_ROUND, COMES_ROUND);
    const a = heading + turn * slow;
    const b = clamp(climb + pitch.step(up - climb, 2.4, dt), -1.15, 1.15);
    n[0] = sin(a) * cos(b);
    n[1] = sin(b);
    n[2] = cos(a) * cos(b);
    const pull = 1 - exp(-(want > speed ? 0.9 : 0.7) * dt);
    const next = speed + (want - speed) * pull;
    // It slides a little wide in a turn.
    const way = max(speed, 1e-3);
    for (const k of AXES) v[k] = speed < 0.1 ? n[k] : settle(v[k] / way, n[k], 3.2, dt);
    const whole = next / (hypot(...v) || 1);
    for (const k of AXES) v[k] *= whole;
    sea.walls.cushion(p, v, 0.2 * long);
    for (const k of AXES) p[k] += v[k] * dt;
    if (p[1] < bed + room && bed > -Infinity) {
      p[1] = settle(p[1], bed + room, 6, dt);
      v[1] = max(0, v[1]);
    }
    const roof = -0.35 - (sea.rough ?? 0);
    // Only with some way on does it come out. Otherwise it lies on the top with its back in the air.
    if (p[1] > roof && !(v[1] > 2.4 && speed > 5.5)) {
      p[1] = settle(p[1], roof, 6, dt);
      v[1] = min(0, v[1]);
    }
    sea.walls.keep(p, v, 0.16 * long, dt, { bed: bed + room, roof });
    rover.bend = settle(rover.bend, clamp(yaw.speed * 0.42, -0.6, 0.6), 4, dt);
    rover.rise = settle(rover.rise, clamp(pitch.speed * 0.3, -0.4, 0.4), 4, dt);
    rover.roll = settle(rover.roll, clamp(-yaw.speed * speed * 0.055, -0.5, 0.5), 3, dt);
    rover.push = settle(rover.push, want > speed + 0.4 ? 0.85 : 0.2 + 0.05 * speed, 2.5, dt);
    rover.stroke(dt, 0.9, 0.42);
    lay();
  }
}

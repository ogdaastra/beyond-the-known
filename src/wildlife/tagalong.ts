import type { Call, Vec3 } from '../contracts';
import { Ear } from './ear';
import { Familiar } from './familiar';
import { chance, settle, type Ground } from './land';
import { dread, within } from './neighbours';
import type { Point } from './round';
import { apart, ease, lit, Rover, type Sea } from './sea';
import { uneven } from '../core/uneven';

const { cos, hypot, max, min, sin } = Math;
/** Metres from which it comes to see who is there, and how far from home it will go with them. */
const COMES = 17;
const LEASH = 60;
/** Metres from which it can be whistled for. */
const HEARS = 46;
/** Where it swims: ahead of somebody and beside them, in metres, so that both can see. */
const AHEAD = 3.1;
const BESIDE = 1.9;

export type TagalongMood = 'hovering' | 'coming' | 'beside' | 'leaving' | 'fled';

/**
 * Wants to know what somebody is looking at. It comes alongside, looks the same way, goes when they
 * go and stops when they stop. It shows its colours to a lamp. Haste, motors and anything that
 * hunts make it leave a cloud behind instead.
 */
export class Tagalong {
  readonly rover = new Rover(0.55, 0.8, { girth: 0.3, fore: 0.6, aft: 0.45 });
  mood: TagalongMood = 'hovering';
  /** How far its arms are open. */
  arms = 0;
  light = 0.2;
  /** Set for one frame. */
  act: 'hello' | 'call' | 'ink' | null = null;
  seated = false;
  /** There is company already, and two would be a crowd. */
  crowded = false;
  /** What it makes of the explorer. Whoever looks after it may know better. */
  familiar = new Familiar();
  private readonly ear = new Ear(0.3);
  /** Seconds for which it is still looking for whoever has called it. */
  private called = 0;
  /** Seconds for which it shows all that it has, because somebody asked who is there. */
  private shows = 0;
  private wait = 0;
  private side = 1;
  private readonly goal: Point = [0, 0, 0];
  private readonly look: Point = [0, 0, 0];

  constructor(
    readonly ground: Ground,
    readonly index: number,
  ) {
    this.rover.beat = index * 2.1;
  }

  reset(): void {
    this.mood = 'hovering';
    this.seated = false;
    this.called = this.shows = 0;
  }

  /** Which side of them it will keep to. */
  private choose({ visitor: { position: v } }: Sea, gaze: Vec3): void {
    const p = this.rover.position;
    this.side = gaze[0] * (p[2] - v[2]) > gaze[2] * (p[0] - v[0]) ? -1 : 1;
  }

  /** Somebody whistles. It says hello from where it is, and comes unless somebody else has. */
  private whistled(call: Call, sea: Sea, gaze: Vec3): void {
    if (call === 'falling') {
      // Whatever that was just now, it is forgiven.
      if (this.mood === 'beside') this.wait += 30;
      else if (this.mood === 'fled' || this.mood === 'leaving') this.mood = 'hovering';
      if (this.mood === 'hovering') this.wait = min(this.wait, 0.6);
      return;
    }
    if (call === 'thrice') {
      this.flees(this.ear.from);
      return;
    }
    const near = this.mood === 'coming' || this.mood === 'beside';
    if (call === 'long-short') {
      if (near) this.mood = 'leaving';
      this.wait = 40;
      return;
    }
    // Whoever is asked to come and stay does, whatever there was, and however many are there.
    const asked = call === 'short-long';
    if (this.mood === 'fled' && !asked) return;
    this.act = 'call';
    if (call === 'twice') {
      this.shows = 3.5;
      return;
    }
    if (this.mood === 'beside' && asked) this.wait += 60;
    if (near || (this.crowded && !asked)) return;
    this.mood = 'coming';
    this.called = this.wait = asked ? 40 : 20;
    this.choose(sea, gaze);
  }

  /** Off, with a cloud where it was. */
  private flees(from: Vec3): void {
    const { goal } = this;
    const p = this.rover.position;
    this.mood = 'fled';
    this.act = 'ink';
    this.wait = 5;
    const off = max(0.3, apart(p, from));
    for (const k of [0, 1, 2] as const) goal[k] = p[k] + ((p[k] - from[k]) / off) * 16;
    goal[1] = max(goal[1], p[1] - 2);
  }

  /** Somebody else is there already. */
  waits(): void {
    this.wait = Math.max(this.wait, 2);
  }

  /** `gaze` is where the visitor looks. */
  update(sea: Sea, dt: number, gaze: Vec3): void {
    const { rover, ground, goal, look, index } = this;
    const { visitor, around, time } = sea;
    const p = rover.position;
    this.act = null;
    if (!this.seated) {
      const turn = index * 2.39996;
      const out = ground.radius * 0.7 * chance(index * 1.3);
      rover.place([ground.at[0] + sin(turn) * out, ground.at[1], ground.at[2] + cos(turn) * out]);
      this.seated = true;
    }
    this.wait -= dt;
    const far = visitor.near ? apart(p, visitor.position) : Infinity;
    const home = hypot(p[0] - ground.at[0], p[2] - ground.at[2]);
    const hunter = within(p, around.hunters, -2);
    const { known } = this.familiar;
    this.familiar.meets(far);
    const haste = visitor.speed > 3.4 + 1.4 * known || visitor.noise > 0.45 + 0.2 * known;
    const close = (haste ? 6 : 0.8) * (1 - 0.4 * known);
    const shies = hunter ?? (far < close ? visitor : null);
    if (shies && this.mood !== 'fled') {
      this.flees(shies.position);
    }
    // Good company, but not in a storm.
    const wary = dread(around, p[1], chance(index * 2.7));
    if (wary > 0.4 && (this.mood === 'coming' || this.mood === 'beside')) {
      this.mood = 'leaving';
      this.wait = 30;
    }
    this.called = max(0, this.called - dt);
    this.shows = max(0, this.shows - dt);
    const call = this.ear.hear(around.whistles, dt, p, HEARS);
    if (call && visitor.near && wary < 0.2) this.whistled(call, sea, gaze);
    let pace = 0.35;
    let grip = 1.4;
    switch (this.mood) {
      case 'hovering': {
        const a = time * 0.06 + index * 2.4;
        const strays = 0.6 * (1 - 0.8 * wary) * ground.radius;
        goal[0] = ground.at[0] + strays * sin(a);
        goal[2] = ground.at[2] + strays * cos(a * 1.3);
        // Right down on the bed, where the water is quiet.
        goal[1] = (sea.floor(goal[0], goal[2], p[1] + 2) ?? ground.at[1] - 1.5) + 1.6 - 1.1 * wary;
        for (const k of [0, 1, 2] as const) look[k] = p[k] + rover.nose[k];
        look[1] = p[1];
        const calm = visitor.speed < 2.6 && visitor.noise < 0.25;
        // It knows a friend from further off, and has not had enough of them for as long.
        const waits = 14 * known;
        if (
          this.wait <= waits &&
          far < COMES * (1 + 0.6 * known) &&
          calm &&
          wary < 0.2 &&
          around.sees(p)
        ) {
          this.mood = 'coming';
          this.act = 'hello';
          this.wait = 12;
          this.choose(sea, gaze);
        }
        break;
      }
      case 'coming':
      case 'beside': {
        const level = max(0.2, hypot(gaze[0], gaze[2]));
        const v = visitor.position;
        const [fx, fz] = [gaze[0] / level, gaze[2] / level];
        const s = this.side * BESIDE * (1 - 0.25 * known);
        goal[0] = v[0] + fx * AHEAD + fz * s;
        goal[1] = v[1] + gaze[1] * AHEAD * 0.7 - 0.25 + 0.14 * uneven(time * 0.9);
        goal[2] = v[2] + fz * AHEAD - fx * s;
        // It looks where they look, and now and then at them, to see whether that was right.
        const asks = this.mood === 'coming' || uneven(time * 0.55 + index) > 0.8;
        for (const k of [0, 1, 2] as const) look[k] = asks ? v[k] : v[k] + gaze[k] * 30;
        [pace, grip] = [min(3.6, 0.8 + 1.15 * visitor.speed + 0.5 * apart(p, goal)), 2.4];
        if (this.mood === 'coming' && apart(p, goal) < 1.2) {
          this.mood = 'beside';
          this.wait = (80 + 60 * chance(index + time)) * (1 + known);
        }
        if (
          this.wait <= 0 ||
          home > LEASH * (1 + 0.4 * known) ||
          far > COMES * (1 + 0.6 * known) + 8 + (this.called ? HEARS : 0)
        ) {
          this.mood = 'leaving';
          this.wait = 20;
        }
        break;
      }
      case 'leaving':
        for (const k of [0, 1, 2] as const) {
          goal[k] = ground.at[k];
          look[k] = ground.at[k];
        }
        pace = 1.3 + 1.4 * wary;
        if (home < ground.radius || this.wait <= 0) {
          this.mood = 'hovering';
          this.wait = 25;
        }
        break;
      case 'fled':
        for (const k of [0, 1, 2] as const) look[k] = goal[k];
        [pace, grip] = [this.wait > 3.4 ? 7 : 1.2, this.wait > 3.4 ? 6 : 1.5];
        if (this.wait <= 0) {
          this.mood = 'leaving';
          this.wait = 25;
        }
        break;
    }
    rover.swim(sea, dt, goal, pace, grip, look);
    if (visitor.near) rover.keepOff(visitor.position, visitor.craft ? 2.8 : 1.1);
    const near = this.mood === 'coming' || this.mood === 'beside';
    const asks = near && uneven(time * 0.55 + index) > 0.8;
    this.arms = settle(
      this.arms,
      this.mood === 'coming' ? 0.55 : asks || this.shows ? 1 : 0.06,
      3,
      dt,
    );
    const shown = ease(lit(sea.lamps, p), 0.02, 0.4);
    const glow =
      this.mood === 'fled'
        ? 0
        : 0.2 + (near ? 0.35 : 0) + 0.7 * max(shown, this.shows ? 0.5 + 0.5 * sin(time * 7) : 0);
    this.light = settle(this.light, glow, this.mood === 'fled' ? 9 : 2.5, dt);
    rover.stroke(dt, 3.2, 3.5);
  }
}

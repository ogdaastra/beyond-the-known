import { Ear } from './ear';
import type { Vec3 } from '../contracts';
import type { Ground } from './land';
import type { Point } from './round';
import { apart, clamp, ease, type Sea } from './sea';
import { Shoal, type Fright } from './shoal';

const { exp, hypot, max, min, sign } = Math;
/** Seconds of every beat for which those that stop stand still. */
const STOPS = 2.6;
/** Metres further down that those of the evening spend the day. */
const DOWN = 54;
/** Metres a second at which they come up. */
const RISES = 1.1;

/** Schools that stop dead on the beat, all of them at once and edge on. A hunter swims past them. */
export class Folding {
  readonly shoal: Shoal;
  /** 1 while they stand, and there is nothing to be seen of them. */
  still = 0;
  /** Set for one frame, as they stop. */
  stops = false;

  constructor(
    readonly ground: Ground,
    seed: number,
  ) {
    this.shoal = new Shoal([...ground.at], ground.radius, ground.count, seed, { loose: 1.25 });
  }

  /** `at` is how many seconds of this beat are over. */
  update(sea: Sea, dt: number, frights: readonly Fright[], at: number): void {
    const { shoal } = this;
    const holds = at < STOPS && shoal.fear < 0.6;
    const before = this.still;
    this.still = clamp(this.still + (holds ? dt / 0.16 : -dt / 0.5));
    this.stops = before < 0.5 && this.still >= 0.5;
    shoal.update(sea, dt * (1 - 0.97 * this.still), frights);
  }
}

/** Goes down before the light does, and comes back up after it, in clouds. */
export class Rising {
  readonly shoal: Shoal;
  /** Coming up, 1. Going down, -1. */
  way = 0;
  private readonly home: Point;
  private settled = false;

  constructor(
    readonly ground: Ground,
    seed: number,
  ) {
    this.home = [...ground.at];
    this.shoal = new Shoal(this.home, ground.radius, ground.count, seed, { loose: 3.4 });
  }

  forget(): void {
    this.settled = false;
  }

  /** How deep they want to be, at this hour. They live too far down for weather. */
  private want(sea: Sea): number {
    const [x, y, z] = this.ground.at;
    const bed = sea.floor(x, z) ?? -Infinity;
    return max(y - DOWN * (1 - ease(sea.night, 0.1, 0.9)), min(y, bed + 14));
  }

  update(sea: Sea, dt: number, frights: readonly Fright[], eye: Vec3): void {
    const { home, shoal } = this;
    const off = this.want(sea) - home[1];
    // Nobody saw where they were before.
    if (!this.settled || apart(home, eye) > 95) {
      home[1] += off;
      shoal.middle[1] = home[1];
      this.settled = true;
      this.way = 0;
    } else {
      home[1] += sign(off) * min(Math.abs(off), RISES * dt);
      this.way = Math.abs(off) > 1.5 ? sign(off) : 0;
    }
    shoal.update(sea, dt, frights);
  }
}

/** Metres from which they hear a whistle. */
const SHRILL = 40;

/**
 * Has no eyes, and hears everything. They come to a sound that is slow and small, and go round it.
 * At a loud one every light among them is out before anybody has turned to look.
 */
export class Hearing {
  readonly shoal: Shoal;
  /** How much of their light they show. */
  light = 0.6;
  /** Set for one frame, as they go dark. */
  hushed = false;
  /** Round somebody. */
  gathered = 0;
  private quiet = 0;
  private readonly ear = new Ear(0.12);
  /** Seconds for which they come to a low whistle, from much further off. */
  private lured = 0;
  /** Seconds for which they keep to themselves, and for which every light among them blinks. */
  private sent = 0;
  private blinks = 0;
  private readonly home: Point;
  private readonly fright = { position: [0, 0, 0] as Point, reach: 0, person: true as const };
  private readonly heard: Fright[] = [];

  constructor(
    readonly ground: Ground,
    seed: number,
    top: number,
  ) {
    this.home = [...ground.at];
    this.shoal = new Shoal(this.home, ground.radius, ground.count, seed, { loose: 1.5, top });
    // They have always had a way of their own to do that.
    this.shoal.joins = false;
  }

  update(sea: Sea, dt: number, giants: readonly Fright[]): void {
    const { shoal, home, ground, fright, heard } = this;
    const { visitor, around } = sea;
    const p = visitor.position;
    const { known } = shoal.familiar;
    const loud = visitor.near
      ? clamp(max(0, visitor.speed - 1.5) * 0.5 + 1.6 * visitor.noise) *
        visitor.quiet *
        (1 - 0.45 * known)
      : 0;
    const far = visitor.near ? apart(shoal.middle, p) : Infinity;
    const alarmed = around.alarms.some(({ position, reach }) => apart(position, home) < reach + 10);
    this.hushed = false;
    this.lured = max(0, this.lured - dt);
    this.sent = max(0, this.sent - dt);
    this.blinks = max(0, this.blinks - dt);
    const call = this.ear.hear(around.whistles, dt, shoal.middle, SHRILL);
    if (call === 'falling') {
      this.lured = 16;
      this.quiet = max(this.quiet, 2.4);
    }
    if (call === 'short-long') {
      this.lured = 34;
      this.sent = 0;
      this.quiet = max(this.quiet, 3.2);
    } else if (call === 'long-short') {
      this.sent = 25;
      this.lured = 0;
    } else if (call === 'twice') this.blinks = 3;
    const shout =
      (far < 9 + 20 * loud && loud > 0.35) || alarmed || call === 'rising' || call === 'thrice';
    if (shout) {
      this.hushed = this.quiet > -2;
      this.quiet = -7;
    } else this.quiet = min(8, this.quiet + dt);
    const comes =
      !this.sent &&
      far < (this.lured ? SHRILL : 20 + 8 * known) &&
      this.quiet > 3 - 2 * known &&
      hypot(p[0] - ground.at[0], p[2] - ground.at[2]) < 34;
    this.gathered = clamp(this.gathered + (comes ? dt / 5 : -dt / 2.5));
    const pull = 1 - exp(-0.6 * dt);
    const to = comes ? p : ground.at;
    for (const k of [0, 1, 2] as const) home[k] += (to[k] - home[k]) * pull;
    shoal.range = 0.8 + (ground.radius - 0.8) * (1 - this.gathered);
    heard.length = 0;
    heard.push(...giants);
    if (visitor.near) {
      for (const k of [0, 1, 2] as const) fright.position[k] = p[k];
      fright.reach = 1 + (visitor.craft ? 1.8 : 0) + 7 * loud;
      heard.push(fright);
    }
    shoal.update(sea, dt, heard);
    const on = this.blinks > 0 && this.blinks % 0.75 > 0.35 ? 1.3 : 0.55 + 0.75 * this.gathered;
    const light = this.quiet < 0 || (this.blinks > 0 && on < 1.3) ? 0 : on;
    this.light +=
      (light - this.light) * (1 - exp(-(this.quiet < 0 || this.blinks ? 14 : 1.2) * dt));
  }
}

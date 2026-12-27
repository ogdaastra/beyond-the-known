import type { Vec3 } from '../contracts';
import { ease } from './springs';
import { haulOf, kickOf, pullOf } from './strokes';

/** Seconds for a whole stroke at the pace of the bare suit, and that pace. */
const PERIOD = 1.42;
const PACE = 2.4;
/** The same for a front crawl, in which each arm has a stroke of its own. */
const LAPS = 1.5;
/** How much faster that is. */
export const CRAWL = 1.3;
/** Where in a stroke somebody starts who was hanging still: arms on their way out, legs kicking. */
const START = 0.72;

/** Each stroke has two pushes, one of the arms and a stronger one of the legs. */
const push = (turn: number) => 0.6 * pullOf(turn) + kickOf(turn);
/** What that comes to on average. The pace of a swimmer is meant to be the average as well. */
const usual = (() => {
  let sum = 0;
  for (let i = 0; i < 400; i++) sum += push(i / 400);
  return sum / 400;
})();
const SURGE = 0.62;
/** A crawl hardly ever slows down. */
const steady = (() => {
  let sum = 0;
  for (let i = 0; i < 400; i++) sum += haulOf(i / 400);
  return sum / 400;
})();
const PULSE = 0.22;

/** How a player moves themselves, for everything that shows it. Currents and vehicles are no part. */
export interface PlayerMotion {
  /** Metres a second in the world. */
  readonly velocity: Vec3;
  /** The way that they are trying to go, in the world. As long as they are trying, at most 1. */
  readonly wish: Vec3;
  /** Strokes swum so far, with the part of the one that they are in. */
  readonly turn: number;
  /** How much of that is a front crawl, from 0 to 1. */
  readonly crawl?: number;
  /** An edge of rock that they are pulling themselves over. */
  readonly edge: Vec3 | null;
}

/**
 * The weight of somebody on their feet or in the water. They take a moment to get going and to
 * stop, and in the water every stroke is a push, with a glide after it.
 */
export class Momentum {
  readonly velocity: [number, number, number] = [0, 0, 0];
  readonly wish: [number, number, number] = [0, 0, 0];
  private turned = START;
  private before = START;
  private idle = 1;
  /** How much of a front crawl they swim, from 0 to 1. */
  crawl = 0;

  reset(): void {
    this.velocity.fill(0);
    this.wish.fill(0);
    this.turned = this.before = START;
    this.idle = 1;
    this.crawl = 0;
  }

  /** Strokes swum, `alpha` of the way through the last step. */
  turn(alpha: number): number {
    return this.before + (this.turned - this.before) * alpha;
  }

  /** What the last push does to a speed that is meant to be 1 on average. */
  get surge(): number {
    const { crawl, turned } = this;
    const even = PULSE * (haulOf(turned) - steady);
    return 1 + (1 - crawl) * SURGE * (push(turned) - usual) + crawl * even;
  }

  /**
   * One step of swimming that way, which is no longer than 1. Up and down are the business of
   * whoever keeps the depth, but they count as a reason to swim. `got` is how much of the last
   * step the water and the rock let them have. `fast` is a front crawl.
   */
  swim(
    dt: number,
    x: number,
    rise: number,
    z: number,
    pace: number,
    got: number,
    fast = false,
  ): void {
    const { velocity, wish } = this;
    this.crawl += (Number(fast) - this.crawl) * ease(dt, 3.4);
    if (!fast && this.crawl < 0.01) this.crawl = 0;
    const speed = pace * (1 + (CRAWL - 1) * this.crawl);
    const hard = Math.min(1, Math.hypot(x, rise, z));
    wish[0] = x;
    wish[1] = rise;
    wish[2] = z;
    this.before = this.turned;
    if (hard > 0.02) {
      if (this.idle > 0.45) {
        // Nobody finishes a stroke that they stopped long ago.
        const lap = Math.floor(this.turned) + (this.turned % 1 > START ? 1 : 0);
        this.turned = this.before = lap + START;
      }
      this.idle = 0;
      const lap = PERIOD + (LAPS * Math.sqrt(CRAWL) - PERIOD) * this.crawl;
      const rate = (Math.sqrt(speed / PACE) * (0.55 + 0.45 * hard)) / lap;
      this.turned += dt * rate * (0.5 + 0.5 * got);
    } else this.idle += dt;
    const flat = Math.hypot(x, z);
    const wanted = speed * this.surge;
    const k = ease(dt, flat > 0.02 ? 5.2 : 3.6);
    velocity[0] += (x * wanted - velocity[0]) * k;
    velocity[2] += (z * wanted - velocity[2]) * k;
    this.rest(flat, 0.02);
  }

  /** One step on foot, or in the air, where there is little to push against. */
  walk(dt: number, x: number, z: number, speed: number, grounded: boolean): void {
    const { velocity, wish } = this;
    wish[0] = x;
    wish[1] = 0;
    wish[2] = z;
    this.idle += dt;
    this.before = this.turned;
    const flat = Math.hypot(x, z);
    const k = ease(dt, !grounded ? 5 : flat > 0.02 ? 13 : 16);
    velocity[0] += (x * speed - velocity[0]) * k;
    velocity[2] += (z * speed - velocity[2]) * k;
    this.rest(flat, 0.03);
  }

  private rest(flat: number, least: number): void {
    const { velocity } = this;
    if (flat < 0.02 && Math.hypot(velocity[0], velocity[2]) < least) velocity[0] = velocity[2] = 0;
  }

  /**
   * Something was in the way, and that part of the speed is gone. Returns how much they got of what
   * was `asked`, from 0 to 1. Whoever slides along it, or up it, keeps going.
   */
  meet(asked: Vec3, applied: Vec3, dt: number): number {
    const far = Math.hypot(asked[0], asked[2]);
    if (far < 1e-6) return 1;
    const got = Math.min(1, Math.hypot(...applied) / far);
    if (got < 0.35) {
      this.velocity[0] -= (asked[0] - applied[0]) / dt;
      this.velocity[2] -= (asked[2] - applied[2]) / dt;
    }
    return got;
  }
}

/** Metres of a climb in which each hand is moved once. */
export const LAP = 1;
/** Hand over hand is a pull for each hand. How fast that goes at this height, 1 on average. */
export const haul = (height: number): number => 1 + 0.3 * Math.cos((4 * Math.PI * height) / LAP);

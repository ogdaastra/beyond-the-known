import type { Vec3 } from '../contracts';
import { chance, settle, type Ground } from './land';
import type { Point } from './round';
import { apart, clamp, Rover, type Sea } from './sea';
import type { Fright } from './shoal';
import { uneven } from '../core/uneven';

const { cos, hypot, PI, sin, sqrt } = Math;
/** How many of those in one herd are not grown. */
const CALVES = 2;
/** Metres round each of them that somebody quiet may come to. */
const LEAVE = 2.6;

export interface Beast {
  readonly rover: Rover;
  readonly size: number;
  /** 0 is trunk level, and 1 is up among the ends of what it eats. */
  reach: number;
}

export type DroveMood = 'browsing' | 'moving' | 'bunching';

/**
 * Hangs in the water under a forest, and eats the ends of it. They go from place to place together,
 * with the young in the middle. Somebody slow and quiet can swim up to them. From anybody else they
 * close up, and leave.
 */
export class Drove {
  readonly each: readonly Beast[];
  readonly middle: Point;
  mood: DroveMood = 'browsing';
  /** Set for one frame, as they close up. */
  startled = false;
  private wait: number;
  private turn: number;
  private readonly goal: Point;
  private readonly spot: Point = [0, 0, 0];
  private readonly look: Point = [0, 0, 0];

  constructor(
    readonly ground: Ground,
    private readonly seed: number,
  ) {
    this.middle = [...ground.at];
    this.goal = [...ground.at];
    this.turn = seed * 1.7;
    this.wait = 12 + 14 * chance(seed);
    this.each = Array.from({ length: ground.count }, (_, i) => {
      const rover = new Rover(1.6, 3, { girth: 1.5, fore: 2.9, aft: 2.4 });
      rover.place(this.slot(i, 1));
      rover.beat = i * 1.3;
      const young = i < CALVES;
      return { rover, size: young ? 0.5 : 0.88 + 0.26 * chance(seed + i * 2.7), reach: 0 };
    });
  }

  /** Where one of them belongs. `wide` draws all of them in or out. */
  private slot(i: number, wide: number): Vec3 {
    const { middle, seed } = this;
    const young = i < CALVES;
    const n = i - CALVES;
    // A loose crowd and not a ring: the first few close to the young, and the others where there is room.
    const a = seed + (young ? i * PI : n * 2.39996 + 0.7 * (chance(seed + i) - 0.5));
    const out = (young ? 1.5 : 3.9 + 1.75 * sqrt(n) + 0.8 * chance(seed * 3 + i)) * wide;
    const high = young ? -0.4 : 1.3 * sin(i * 2.4 + seed);
    return [middle[0] + sin(a) * out, middle[1] + high * wide, middle[2] + cos(a) * out];
  }

  /** Somewhere else over the same ground, as far as it can be from whatever is not wanted. */
  private leave(from: Vec3 | null): void {
    const { ground, goal, middle } = this;
    let best = -Infinity;
    for (let i = 0; i < 5; i++) {
      this.turn += 2.39996;
      const out = ground.radius * sqrt(chance(this.turn));
      const x = ground.at[0] + sin(this.turn) * out;
      const z = ground.at[2] + cos(this.turn) * out;
      const gone = hypot(x - middle[0], z - middle[2]);
      const score = from ? hypot(x - from[0], z - from[2]) : gone > 6 ? 5 - i : -i;
      if (score <= best) continue;
      best = score;
      goal[0] = x;
      goal[2] = z;
    }
    goal[1] = ground.at[1] + 2.5 * (chance(this.turn * 1.9) - 0.5);
  }

  update(sea: Sea, dt: number, giants: readonly Fright[]): void {
    const { middle, goal, spot, look, seed } = this;
    const { visitor, time } = sea;
    this.startled = false;
    this.wait -= dt;
    // Motors and haste are heard from much further off than somebody drifting is.
    const loud = clamp(visitor.noise + Math.max(0, visitor.speed - 1.4) * 0.4) * visitor.quiet;
    const room = LEAVE + (visitor.craft ? 2.5 : 0) + 7 * loud;
    let nearest = Infinity;
    if (visitor.near)
      for (const { rover } of this.each)
        nearest = Math.min(nearest, apart(rover.position, visitor.position));
    const passing = giants.some(({ position, reach }) => apart(position, middle) < reach + 6);
    if (nearest < room && this.mood !== 'bunching') {
      this.startled = this.mood === 'browsing';
      this.mood = 'bunching';
      this.wait = 1.6;
    } else if (this.mood === 'bunching') {
      if (this.wait <= 0) {
        this.mood = 'moving';
        this.leave(visitor.position);
        this.wait = 30;
      }
    } else if (this.mood === 'moving') {
      if (apart(middle, goal) < 0.8 || this.wait <= 0) {
        this.mood = 'browsing';
        this.wait = 30 + 25 * chance(this.turn);
      }
    } else if (this.wait <= 0) {
      this.mood = 'moving';
      this.leave(null);
      this.wait = 60;
    }
    const hurried = this.mood === 'moving' && this.wait > 0 && nearest < room + 9;
    const pace = this.mood === 'moving' ? (hurried ? 2.1 : 0.75) : 0;
    const far = Math.max(0.01, apart(middle, goal));
    const step = Math.min(far, pace * dt);
    for (const k of [0, 1, 2] as const) middle[k] += ((goal[k] - middle[k]) / far) * step;

    const close = this.mood === 'bunching' || passing;
    const wide = close ? 0.62 : hurried ? 0.8 : 1;
    this.each.forEach((one, i) => {
      const { rover } = one;
      const [x, y, z] = this.slot(i, wide);
      spot[0] = x + 0.5 * sin(time * 0.13 + i * 1.9);
      spot[1] = y + 0.4 * uneven(time * 0.17 + i * 2.7);
      spot[2] = z + 0.5 * cos(time * 0.11 + i * 1.3);
      const a = seed + i * 2.39996 + 0.4 * sin(time * 0.05 + i);
      const p = rover.position;
      // They look up at what they eat, or out at whatever they do not like.
      const eats = this.mood === 'browsing' && !close;
      const at = passing ? (giants[0]?.position ?? visitor.position) : visitor.position;
      look[0] = eats ? p[0] + sin(a) : at[0];
      look[1] = eats ? p[1] + 0.7 : at[1];
      look[2] = eats ? p[2] + cos(a) : at[2];
      rover.swim(sea, dt, spot, close ? 2.4 : hurried ? 2.7 : 1.1, close ? 1.8 : 0.9, look);
      if (visitor.near) rover.keepOff(visitor.position, visitor.craft ? 3.4 : 1.9);
      const bite = eats && rover.speed < 0.5 && uneven(time * 0.31 + i * 1.7) > -0.45;
      one.reach = settle(one.reach, bite ? 1 : 0, bite ? 1.1 : 2.4, dt);
      rover.stroke(dt, 0.9, 2);
    });
  }
}

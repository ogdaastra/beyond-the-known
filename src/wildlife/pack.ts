import type { Vec3 } from '../contracts';
import { chance, settle, type Ground } from './land';
import type { Point } from './round';
import { apart, clamp, Rover, type Sea } from './sea';
import type { Shoal } from './shoal';

const { cos, hypot, max, min, PI, sin } = Math;
/** Metres round its ground in which the pack looks for a shoal. */
const RANGE = 62;
/** Seconds of driving before the first of them goes in, and between one and the next. */
const GATHERS = 7;
const NEXT = 3.4;
/** How often each shoal is gone through. */
const TURNS = 6;

export interface Driver {
  readonly rover: Rover;
  /** Its long fins, from folded to wide open. */
  spread: number;
  /** In the middle of a dash, or 0. */
  dash: number;
  readonly aim: Point;
  hit: boolean;
}

export type PackMood = 'resting' | 'travelling' | 'driving';

/**
 * Four that hunt by day, and only together. They go round a shoal with their fins open until it is
 * a ball, and then they go through it one after the other. People are not food. One of them comes
 * to make sure, and goes back.
 */
export class Pack {
  readonly each: readonly Driver[];
  readonly middle: Point;
  mood: PackMood = 'resting';
  prey: Shoal | null = null;
  /** Set for one frame: they begin, one of them has caught something, or one has come to look. */
  act: 'call' | 'catch' | 'look' | null = null;
  readonly caught: Point = [0, 0, 0];
  private wait: number;
  private clock = 0;
  private turn: number;
  private went = 0;
  private scout = -1;
  private seen = 0;
  private readonly goal: Point;
  private readonly spot: Point = [0, 0, 0];

  constructor(
    readonly ground: Ground,
    private readonly seed: number,
  ) {
    this.middle = [...ground.at];
    this.goal = [...ground.at];
    this.turn = seed;
    this.wait = 6 + 14 * chance(seed);
    this.each = Array.from({ length: ground.count }, (_, i) => {
      const rover = new Rover(1.1, 1.1);
      rover.place([ground.at[0] + 2.2 * i, ground.at[1], ground.at[2] + 1.5 * (i % 2)]);
      rover.beat = i * 1.7;
      return { rover, spread: 0, dash: 0, aim: [0, 0, 0] as Point, hit: false };
    });
  }

  reset(): void {
    this.mood = 'resting';
    this.prey = null;
    this.wait = 10;
    for (const one of this.each) one.dash = 0;
  }

  private patrol(): void {
    const { ground, goal } = this;
    this.turn += 1.1 + 0.8 * chance(this.turn);
    goal[0] = ground.at[0] + sin(this.turn) * ground.radius;
    goal[1] = ground.at[1] + 2.5 * sin(this.turn * 1.7);
    goal[2] = ground.at[2] + cos(this.turn) * ground.radius;
  }

  private choose(shoals: readonly Shoal[]): Shoal | null {
    let best: Shoal | null = null;
    let least = RANGE;
    for (const one of shoals) {
      const far = apart(one.middle, this.ground.at);
      if (far >= least) continue;
      least = far;
      best = one;
    }
    return best;
  }

  update(sea: Sea, dt: number, shoals: readonly Shoal[]): void {
    const { each, middle, goal, spot, seed } = this;
    const { visitor, time } = sea;
    this.act = null;
    this.wait -= dt;
    this.clock += dt;
    const loud = visitor.near && apart(middle, visitor.position) < 9 + 14 * visitor.noise;
    if (this.mood === 'resting') {
      if (this.wait <= 0 && sea.dark < 0.4) {
        this.prey = this.choose(shoals);
        this.mood = this.prey ? 'travelling' : 'resting';
        this.wait = 30;
      }
      if (hypot(goal[0] - middle[0], goal[2] - middle[2]) < 2) this.patrol();
    } else if (this.prey) {
      for (const k of [0, 1, 2] as const) goal[k] = this.prey.middle[k];
      if (this.mood === 'travelling' && apart(middle, goal) < 6) {
        this.mood = 'driving';
        this.clock = this.went = 0;
        this.act = 'call';
      }
      const lost = apart(goal, this.ground.at) > RANGE + 15 || this.wait < -60 || sea.dark > 0.6;
      if (lost || this.went > TURNS || (loud && visitor.noise > 0.5)) {
        this.mood = 'resting';
        this.prey = null;
        // Full, they leave everybody alone for a while.
        this.wait = 55 + 45 * chance(this.turn);
        this.patrol();
      }
    }
    const driving = this.mood === 'driving';
    const pace = driving ? 3 : this.mood === 'travelling' ? 2.8 : 1.1 - 0.5 * sea.dark;
    const far = max(0.01, apart(middle, goal));
    const step = min(far, pace * dt);
    for (const k of [0, 1, 2] as const) middle[k] += ((goal[k] - middle[k]) / far) * step;

    this.watch(sea, dt);
    if (driving && this.prey) this.prey.driven = 1;
    const due = driving && this.clock > GATHERS + this.went * NEXT;
    if (due) {
      const next = each[this.went % each.length];
      this.went++;
      if (next) {
        next.dash = 2.4;
        next.hit = false;
        const p = next.rover.position;
        const off = max(0.5, apart(p, middle));
        for (const k of [0, 1, 2] as const)
          next.aim[k] = middle[k] + ((middle[k] - p[k]) / off) * 7;
      }
    }
    const close = 5.2 - 1.9 * clamp(this.clock / GATHERS);
    each.forEach((one, i) => {
      const { rover, aim } = one;
      const p = rover.position;
      if (one.dash > 0) {
        one.dash -= dt;
        rover.swim(sea, dt, aim, 8.5, 3.4);
        if (!one.hit && apart(p, middle) < 1.5) {
          one.hit = true;
          this.act = 'catch';
          for (const k of [0, 1, 2] as const) this.caught[k] = p[k];
        }
        if (apart(p, aim) < 1.2) one.dash = 0;
      } else if (i === this.scout) {
        // Once round whoever it is, side on, and then away.
        const v = visitor.position;
        const a = Math.atan2(p[0] - v[0], p[2] - v[2]) + 0.7;
        spot[0] = v[0] + sin(a) * 4;
        spot[1] = v[1] + 0.5 * sin(time);
        spot[2] = v[2] + cos(a) * 4;
        rover.swim(sea, dt, spot, 2.6, 1.8);
      } else if (driving) {
        const a = seed + (i / each.length) * PI * 2 + this.clock * 0.85;
        spot[0] = middle[0] + sin(a) * close;
        spot[1] = middle[1] + 1.5 * sin(this.clock * 0.9 + i * 1.6);
        spot[2] = middle[2] + cos(a) * close;
        rover.swim(sea, dt, spot, 5, 2.6);
      } else {
        // One behind the other, a little to the side.
        const a = Math.atan2(goal[0] - middle[0], goal[2] - middle[2]);
        const back = 1.4 + 1.9 * i;
        const side = 1.25 * (i % 2 ? 1 : -1);
        spot[0] = middle[0] - sin(a) * back + cos(a) * side;
        spot[1] = middle[1] + 0.5 * sin(time * 0.4 + i * 2);
        spot[2] = middle[2] - cos(a) * back - sin(a) * side;
        rover.swim(sea, dt, spot, this.mood === 'travelling' ? 3.6 : 1.7, 1.4);
      }
      if (visitor.near) rover.keepOff(visitor.position, visitor.craft ? 3.2 : 1.8);
      const wide = one.dash > 0 ? 0.05 : driving ? 1 : i === this.scout ? 0.7 : 0.25;
      one.spread = settle(one.spread, wide, 4, dt);
      rover.beat = (rover.beat + dt * (1.2 + 2.6 * min(5, rover.speed))) % (PI * 200);
    });
  }

  /** One of them goes to see who it is, but not twice in a row. */
  private watch({ visitor }: Sea, dt: number): void {
    const { each } = this;
    this.seen -= dt;
    if (this.scout >= 0) {
      const { rover } = each[this.scout] ?? {};
      const gone = !visitor.near || !rover || apart(rover.position, visitor.position) > 24;
      if (this.seen <= 0 || gone) {
        this.scout = -1;
        this.seen = 50;
      }
      return;
    }
    if (this.seen > 0 || !visitor.near || visitor.noise > 0.4) return;
    let least = 15;
    each.forEach(({ rover, dash }, i) => {
      const far = apart(rover.position, visitor.position);
      if (dash > 0 || far >= least) return;
      least = far;
      this.scout = i;
    });
    if (this.scout < 0) return;
    this.seen = 11;
    this.act ??= 'look';
  }

  /** Where the one that looks is, for whoever wants to hear it. */
  get looker(): Vec3 | null {
    return this.each[this.scout]?.rover.position ?? null;
  }
}

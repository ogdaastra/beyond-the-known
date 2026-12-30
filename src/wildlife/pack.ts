import type { Vec3 } from '../contracts';
import { Ear } from './ear';
import { chance, settle, type Ground } from './land';
import { felt } from './neighbours';
import type { Point } from './round';
import { apart, clamp, lit, Rover, type Sea } from './sea';
import type { Shoal } from './shoal';
import { uneven } from '../core/uneven';

const { cos, hypot, max, min, PI, sin } = Math;
/** Metres round its ground in which the pack looks for a shoal. */
const RANGE = 80;
/** Nor do they go down after one that is this much deeper. */
const DEEP = 26;
/** Seconds of driving before the first of them goes in, and between one and the next. */
const GATHERS = 7;
const NEXT = 3.4;
/** How often each shoal is gone through. */
const TURNS = 6;
/** Seconds that they go round one which is out of their reach, before they give it up. */
const TRIES = 11;
/** Seconds of the planet's day from one hunt to the next, for whoever was not there to see it. */
const EVERY = 175;
/** How far into that they begin to drive, and for how long. */
const DRIVES = 100;
const DRIVEN = GATHERS + TURNS * NEXT;
/** In the murk of a storm all of them come, this close, for as many seconds, and not a sound first. */
const RING = 4.4;
const RINGS = 10;
/** Metres from which they do, and the light in their eyes that is enough to send them off. */
const CREEPS = 26;
const GLARE = 0.4;
/** Metres from which they hear a whistle, and seconds that they go on looking for whoever that was. */
const HEARS = 55;
const SEEKS = 20;
/** Seconds from one tug at something dead to the next. */
const TUGS = 6;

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
 * to make sure, and goes back. While a storm hides them they all come, and look for longer.
 */
export class Pack {
  readonly each: readonly Driver[];
  readonly middle: Point;
  mood: PackMood = 'resting';
  prey: Shoal | null = null;
  /**
   * Set for one frame: they begin, one of them has caught something, one has come to look, or they
   * answer somebody.
   */
  act: 'call' | 'catch' | 'look' | 'tear' | 'answer' | null = null;
  /** Their shoal has got in among others that will not let them through. Said again in every frame. */
  barred = false;
  /** Something dead within reach of them, or null. */
  table: Vec3 | null = null;
  private tried = 0;
  private tug = 0;
  readonly caught: Point = [0, 0, 0];
  private wait: number;
  private clock = 0;
  private turn: number;
  private went = 0;
  private scout = -1;
  private seen = 0;
  private readonly ear = new Ear(0.5);
  /** Seconds for which they still wonder who has whistled. */
  private called = 0;
  /** Seconds that they still go round somebody. */
  ring = 0;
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
      const rover = new Rover(1.1, 1.1, { girth: 0.4, fore: 1, aft: 1.3 });
      rover.place([ground.at[0] + 2.2 * i, ground.at[1], ground.at[2] + 1.5 * (i % 2)]);
      rover.beat = i * 1.7;
      return { rover, spread: 0, dash: 0, aim: [0, 0, 0] as Point, hit: false };
    });
  }

  reset(): void {
    this.mood = 'resting';
    this.prey = null;
    this.wait = 10;
    this.ring = this.called = 0;
    for (const one of this.each) one.dash = 0;
  }

  /**
   * Nobody has seen them for a while. The hour says what they are at: about, or in the middle of a
   * hunt, or done with one. True if there is still something of that on its way down.
   */
  settle(sea: Sea, hour: number, shoals: readonly Shoal[]): boolean {
    const { each, middle, seed } = this;
    this.reset();
    this.turn = seed + Math.floor(hour / EVERY) * 1.9;
    this.patrol();
    for (const k of [0, 1, 2] as const) middle[k] = this.goal[k];
    const at = (((hour + seed * 61) % EVERY) + EVERY) % EVERY;
    const since = at - DRIVES;
    const prey = sea.dark < 0.4 ? this.choose(shoals) : null;
    const hunts = !!prey && since >= 0 && since < DRIVEN;
    this.wait = since < 0 ? -since : EVERY - at + 40;
    if (prey && since >= 0) for (const k of [0, 1, 2] as const) middle[k] = prey.middle[k];
    if (hunts) {
      this.prey = prey;
      this.mood = 'driving';
      this.wait = 30;
      this.clock = since;
      this.went = Math.max(0, Math.ceil((since - GATHERS) / NEXT));
    }
    each.forEach(({ rover }, i) => {
      const a = seed + (i / each.length) * PI * 2;
      rover.place([middle[0] + sin(a) * 5, middle[1] + 0.4 * i, middle[2] + cos(a) * 5]);
    });
    return !!prey && !hunts && since >= 0;
  }

  private patrol(): void {
    const { ground, goal, table } = this;
    this.turn += 1.1 + 0.8 * chance(this.turn);
    if (table) {
      goal[0] = table[0] + sin(this.turn) * 4.5;
      goal[1] = table[1] + 1.6;
      goal[2] = table[2] + cos(this.turn) * 4.5;
      return;
    }
    goal[0] = ground.at[0] + sin(this.turn) * ground.radius;
    goal[1] = ground.at[1] + 2.5 * sin(this.turn * 1.7);
    goal[2] = ground.at[2] + cos(this.turn) * ground.radius;
  }

  private choose(shoals: readonly Shoal[]): Shoal | null {
    let best: Shoal | null = null;
    let least = RANGE;
    for (const one of shoals) {
      const far = apart(one.middle, this.ground.at);
      if (far >= least || one.middle[1] < this.ground.at[1] - DEEP) continue;
      least = far;
      best = one;
    }
    return best;
  }

  update(sea: Sea, dt: number, shoals: readonly Shoal[]): void {
    const { each, middle, goal, spot, seed } = this;
    const { visitor, time } = sea;
    this.act = null;
    const { barred, table } = this;
    this.barred = false;
    const { around } = sea;
    const shaken = felt(middle[1]);
    // With so much stirred up, they are hungry again much sooner.
    this.wait -= dt * (1 + 1.5 * around.stirred * shaken);
    this.clock += dt;
    const loud = visitor.near && apart(middle, visitor.position) < 9 + 14 * visitor.noise;
    if (this.mood === 'resting') {
      if (this.wait <= 0 && sea.dark < 0.4) {
        this.prey = this.choose(shoals);
        this.mood = this.prey ? 'travelling' : 'resting';
        this.went = 0;
        this.wait = 30;
      }
      if (hypot(goal[0] - middle[0], goal[2] - middle[2]) < 2) this.patrol();
      this.eat(dt);
    } else if (this.prey) {
      for (const k of [0, 1, 2] as const) goal[k] = this.prey.middle[k];
      if (this.mood === 'travelling' && apart(middle, goal) < 6) {
        this.mood = 'driving';
        this.clock = this.went = this.tried = 0;
        this.act = 'call';
      }
      const lost = apart(goal, this.ground.at) > RANGE + 15 || this.wait < -60 || sea.dark > 0.6;
      this.tried = barred ? this.tried + dt : max(0, this.tried - dt);
      const beaten = this.tried > TRIES;
      const scared = this.mood === 'driving' && this.shooed(sea);
      if (lost || beaten || scared || this.went > TURNS || (loud && visitor.noise > 0.5)) {
        this.mood = 'resting';
        this.prey = null;
        // Full, they leave everybody alone for a while.
        this.wait = beaten || scared ? 25 : 55 + 45 * chance(this.turn);
        this.tried = 0;
        this.patrol();
      }
    }
    const driving = this.mood === 'driving';
    const pace = driving ? 3 : this.mood === 'travelling' ? 2.8 : 1.1 - 0.5 * sea.dark;
    const far = max(0.01, apart(middle, goal));
    const step = min(far, pace * dt);
    for (const k of [0, 1, 2] as const) middle[k] += ((goal[k] - middle[k]) / far) * step;

    this.heed(sea, dt);
    this.watch(sea, dt);
    this.creep(sea, dt, around.storm * shaken * around.omen);
    if (driving && this.prey) this.prey.driven = 1;
    const due = driving && !barred && this.clock > GATHERS + this.went * NEXT;
    // Until somebody can go in, nobody's turn has gone by.
    if (barred) this.clock = min(this.clock, GATHERS + this.went * NEXT);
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
    const close = 5.2 - 1.9 * clamp(this.clock / GATHERS) + (barred ? 2.8 : 0);
    each.forEach((one, i) => {
      const { rover, aim } = one;
      const p = rover.position;
      if (one.dash > 0) {
        one.dash -= dt;
        rover.swim(sea, dt, aim, 8.5, 3.4);
        if (!one.hit && apart(p, driving || !table ? middle : table) < 1.5) {
          one.hit = true;
          this.act = driving || !table ? 'catch' : 'tear';
          for (const k of [0, 1, 2] as const) this.caught[k] = p[k];
        }
        if (apart(p, aim) < 1.2) one.dash = 0;
      } else if (this.ring > 0) {
        // Side on, with everything spread, and closer than they would come on any other day.
        const v = visitor.position;
        const a = seed + (i / each.length) * PI * 2 + time * 0.42;
        spot[0] = v[0] + sin(a) * RING;
        spot[1] = v[1] + 0.7 * uneven(time * 0.6 + i * 1.9);
        spot[2] = v[2] + cos(a) * RING;
        rover.swim(sea, dt, spot, 3.4 + visitor.speed, 2);
      } else if (i === this.scout) {
        // Once round whoever it is, side on, and then away.
        const v = visitor.position;
        const a = Math.atan2(p[0] - v[0], p[2] - v[2]) + 0.7;
        spot[0] = v[0] + sin(a) * 4;
        spot[1] = v[1] + 0.5 * sin(time);
        spot[2] = v[2] + cos(a) * 4;
        // Somebody who has asked for it is not kept waiting.
        const haste = this.called ? min(3.4, 0.35 * max(0, apart(p, v) - 6)) : 0;
        rover.swim(sea, dt, spot, 2.6 + haste, 1.8);
      } else if (driving) {
        const a = seed + (i / each.length) * PI * 2 + this.clock * 0.85;
        spot[0] = middle[0] + sin(a) * close;
        spot[1] = middle[1] + 1.5 * uneven(this.clock * 0.9 + i * 1.6);
        spot[2] = middle[2] + cos(a) * close;
        rover.swim(sea, dt, spot, 5, 2.6);
      } else {
        // One behind the other, a little to the side.
        const a = Math.atan2(goal[0] - middle[0], goal[2] - middle[2]);
        const back = 1.4 + 1.9 * i;
        const side = 1.25 * (i % 2 ? 1 : -1);
        spot[0] = middle[0] - sin(a) * back + cos(a) * side;
        spot[1] = middle[1] + 0.5 * uneven(time * 0.4 + i * 2);
        spot[2] = middle[2] - cos(a) * back - sin(a) * side;
        rover.swim(sea, dt, spot, this.mood === 'travelling' ? 3.6 : 1.7, 1.4);
      }
      if (visitor.near) rover.keepOff(visitor.position, visitor.craft ? 3.2 : 1.8);
      const wide =
        one.dash > 0 ? 0.05 : driving || this.ring > 0 ? 1 : i === this.scout ? 0.7 : 0.25;
      one.spread = settle(one.spread, wide, 4, dt);
      rover.stroke(dt, 1.2, 2.6);
    });
  }

  /** One after another they go down to what is lying there, and pull. */
  private eat(dt: number): void {
    const { table, middle, each } = this;
    this.tug -= dt;
    if (!table || this.tug > 0 || apart(middle, table) > 7) return;
    this.tug = TUGS * (0.7 + 0.6 * chance(this.clock));
    const next = each[this.went++ % each.length];
    if (!next || next.dash > 0) return;
    next.dash = 2.6;
    next.hit = false;
    const p = next.rover.position;
    const off = max(0.5, apart(p, table));
    for (const k of [0, 1, 2] as const) next.aim[k] = table[k] + ((table[k] - p[k]) / off) * 3;
    next.aim[1] = table[1] + 1.4;
  }

  /** Something that is not to be argued with has just told everybody to clear off. */
  private shooed({ around }: Sea): boolean {
    return around.alarms.some(({ position, reach }) => apart(position, this.middle) < reach);
  }

  /** A whistle that goes up is something to look into. One that goes down says that it was nothing. */
  private heed({ visitor, around }: Sea, dt: number): void {
    this.called = max(0, this.called - dt);
    const call = this.ear.hear(around.whistles, dt, this.middle, HEARS);
    if (!call || !visitor.near) return;
    if (call !== 'rising' && call !== 'twice' && call !== 'short-long') {
      this.called = 0;
      if (this.ring > 0 || this.scout >= 0) this.seen = 110;
      this.ring = 0;
      this.scout = -1;
      return;
    }
    // In the middle of a hunt they have no ear for it.
    if (this.mood === 'driving' || this.ring > 0) return;
    this.act ??= 'answer';
    if (this.scout >= 0 || call === 'twice') return;
    this.called = call === 'short-long' ? 2 * SEEKS : SEEKS;
    this.seen = 0;
  }

  /** `murk` is how much of a storm there is between them and somebody. */
  private creep(sea: Sea, dt: number, murk: number): void {
    const { visitor, lamps } = sea;
    const { each, middle } = this;
    if (this.ring > 0) {
      this.ring -= dt;
      const lost = !visitor.near || apart(middle, visitor.position) > CREEPS + 14;
      const caught = each.some(({ rover }) => lit(lamps, rover.position) > GLARE);
      if (lost || caught || visitor.noise > 0.7) this.ring = 0;
      if (this.ring <= 0) {
        this.ring = 0;
        this.seen = 110;
      }
      return;
    }
    if (murk < 0.6 || this.mood !== 'resting' || !visitor.near || this.seen > 0) return;
    // Not even motors are heard from far off in this.
    if (visitor.noise > 0.6 || apart(middle, visitor.position) > (this.called ? HEARS : CREEPS))
      return;
    this.scout = -1;
    this.ring = RINGS;
  }

  /** One of them goes to see who it is, but not twice in a row. */
  private watch({ visitor, around }: Sea, dt: number): void {
    const { each } = this;
    if (this.ring > 0) return;
    this.seen -= dt;
    if (this.scout >= 0) {
      const { rover } = each[this.scout] ?? {};
      const gone =
        !visitor.near ||
        !rover ||
        apart(rover.position, visitor.position) > (this.called ? HEARS + 10 : 24);
      if (this.seen <= 0 || gone) {
        this.scout = -1;
        this.seen = 110;
      }
      return;
    }
    if (this.seen > 0 || !visitor.near || visitor.noise > 0.4) return;
    // With a storm about nobody goes alone.
    if (around.omen > 0 && felt(this.middle[1]) > 0.6) return;
    let least = this.called ? HEARS + 6 : 15;
    each.forEach(({ rover, dash }, i) => {
      const far = apart(rover.position, visitor.position);
      if (dash > 0 || far >= least) return;
      least = far;
      this.scout = i;
    });
    if (this.scout < 0) return;
    this.seen = this.called ? SEEKS : 11;
    this.act ??= 'look';
  }

  /** Where the one that looks is, for whoever wants to hear it. */
  get looker(): { readonly at: Vec3; readonly index: number } | null {
    const at = this.each[this.scout]?.rover.position;
    return at ? { at, index: this.scout } : null;
  }
}

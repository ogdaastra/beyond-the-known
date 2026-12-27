import type { Vec3 } from '../contracts';
import { Ear } from './ear';
import { chance, settle, type Ground } from './land';
import { within } from './neighbours';
import type { Point } from './round';
import { apart, clamp, Rover, type Sea } from './sea';

const { abs, cos, floor, hypot, max, min, PI, sin, sqrt } = Math;
/** Metres over the bed at which one of them can crop it. */
const CROPS = 0.62;
/** How far under the surface the herd hangs at night, where the water is deep enough. */
const SLEEPS = 7;
/** Metres that somebody slow may come to. */
const LEAVE = 1.7;
/** Seconds that they stay in one part of their meadow. */
export const MEAL = 66;
/** Metres from which they hear a whistle, seconds that they look round for it, and that they believe one. */
const HEARS = 48;
const LOOKS = 3.4;
const TRUSTS = 45;
/** Seconds that they keep away from where somebody drove them off. */
const SHY = 60;

export interface Grazer {
  readonly rover: Rover;
  readonly young: boolean;
  readonly size: number;
  /** How far up its thatch stands. */
  raised: number;
  /** Seconds until it is done with this place. */
  wait: number;
  turn: number;
  readonly goal: Point;
  /** Set for one frame, with every mouthful. */
  crops: boolean;
}

export type PastureMood = 'grazing' | 'closing' | 'leaving' | 'asleep';

/**
 * A herd that goes over the bed from one good place to the next. At night they let go of it and
 * hang in the water, nose up, in a loose ring. When something that hunts comes near they put the
 * young in the middle, and stand round them with their backs up.
 */
export class Pasture {
  readonly each: readonly Grazer[];
  readonly middle: Point;
  mood: PastureMood = 'grazing';
  /** Set for one frame, as they close up. */
  startled = false;
  /** Set for one frame, as one of them answers somebody. */
  answers = false;
  private readonly ear = new Ear(0.7);
  private looking = 0;
  /** Seconds for which they mind somebody less, because they were told to. */
  private trust = 0;
  /**
   * The one that is being picked clean, or -1. It holds still for it. Whoever sees to that says so
   * again in every frame.
   */
  host = -1;
  /** What somebody small is hiding among them from. They close up for it as for one of their own. */
  threat: Vec3 | null = null;
  private wait = 0;
  private shy = 0;
  private turn: number;
  private readonly spot: Point = [0, 0, 0];
  private readonly look: Point = [0, 0, 0];

  constructor(
    readonly ground: Ground,
    private readonly seed: number,
  ) {
    this.middle = [...ground.at];
    this.turn = seed * 1.7;
    this.each = Array.from({ length: ground.count }, (_, i) => {
      const young = i % 4 === 3;
      const size = young ? 0.42 + 0.12 * chance(seed + i) : 0.85 + 0.3 * chance(seed + i * 2.7);
      const rover = new Rover(CROPS * size, 1.2, {
        ...{ girth: size, fore: 1.25 * size, aft: 1.85 * size },
      });
      const turn = seed + i * 2.39996;
      const out = 2.4 + 1.5 * sqrt(i);
      rover.place([ground.at[0] + sin(turn) * out, ground.at[1], ground.at[2] + cos(turn) * out]);
      rover.beat = i * 1.3;
      return {
        ...{ rover, young, size, turn },
        ...{ raised: 0, wait: 3 + 6 * chance(i + seed), crops: false },
        goal: [...rover.position] as Point,
      };
    });
  }

  /** Somewhere else in the same meadow, and away from whatever is not wanted. */
  private move(from: Vec3 | null): void {
    const { ground, middle } = this;
    let best = -Infinity;
    const [x, z] = [middle[0], middle[2]];
    for (let i = 0; i < 6; i++) {
      this.turn += 2.39996;
      const out = ground.radius * 0.8 * sqrt(chance(this.turn));
      const nx = ground.at[0] + sin(this.turn) * out;
      const nz = ground.at[2] + cos(this.turn) * out;
      const score = from ? hypot(nx - from[0], nz - from[2]) : -abs(9 - hypot(nx - x, nz - z));
      if (score <= best) continue;
      best = score;
      [middle[0], middle[2]] = [nx, nz];
    }
    for (const one of this.each) one.wait = min(one.wait, 2.5 * chance(one.turn));
  }

  /** Where they are for the `n`th meal since the world began. */
  meadow(n: number): [x: number, z: number] {
    const { ground, seed } = this;
    const turn = seed * 1.7 + n * 0.8;
    const out = ground.radius * (0.3 + 0.45 * chance(n * 1.9 + seed));
    return [ground.at[0] + sin(turn) * out, ground.at[2] + cos(turn) * out];
  }

  /** Nobody has seen them for a while. They are where this hour finds them, as if all along. */
  settle(sea: Sea, hour: number): void {
    const { middle, each, seed } = this;
    const n = floor(hour / MEAL);
    [middle[0], middle[2]] = this.meadow(n);
    this.wait = (n + 1) * MEAL - hour;
    this.shy = this.looking = this.trust = 0;
    this.mood = sea.night > 0.5 ? 'asleep' : 'grazing';
    each.forEach((one, i) => {
      const turn = seed + n + i * 2.39996;
      const out = 1.6 + 1.3 * sqrt(i);
      const [x, z] = [middle[0] + sin(turn) * out, middle[2] + cos(turn) * out];
      const bed = sea.floor(x, z, middle[1] + 6) ?? middle[1] - 1;
      const high = this.mood === 'asleep' ? max(min(-SLEEPS, bed + 9), bed + 2.4) : bed + CROPS;
      one.rover.place([x, high, z]);
      [one.goal[0], one.goal[2]] = [x, z];
      one.wait = 4 + 8 * chance(one.turn);
      one.raised = 0;
    });
  }

  /** Every head comes up for a whistle that goes up. After one that goes down they are not so strict. */
  private heed({ visitor, around }: Sea, dt: number, lead: Vec3): void {
    this.answers = false;
    this.looking = max(0, this.looking - dt);
    this.trust = max(0, this.trust - dt);
    const call = this.ear.hear(around.whistles, dt, lead, HEARS);
    if (!call || !visitor.near) return;
    if (call === 'falling') {
      this.trust = TRUSTS;
      this.shy = 0;
      if (this.mood === 'closing' || this.mood === 'leaving') this.wait = min(this.wait, 0.8);
    } else if (this.mood !== 'closing') {
      this.answers = true;
      this.looking = LOOKS;
    }
  }

  /** `hour` is the planet's own count of seconds. */
  update(sea: Sea, dt: number, hour = sea.time): void {
    const { middle, spot, look, seed, each } = this;
    const { visitor, around, time } = sea;
    this.startled = false;
    this.wait -= dt;
    const host = this.host;
    this.host = -1;
    let nearest = Infinity;
    if (visitor.near)
      for (const { rover } of each) nearest = min(nearest, apart(rover.position, visitor.position));
    const loud = clamp(visitor.noise + max(0, visitor.speed - 1.6) * 0.45) * visitor.quiet;
    const lead = each[0]?.rover.position ?? middle;
    this.heed(sea, dt, lead);
    const nerve = this.trust ? 0.6 : 1;
    const crowded = nearest < (LEAVE + (visitor.craft ? 1.5 : 0) + 8 * loud) * nerve;
    const { threat } = this;
    this.threat = null;
    const hunter =
      within(lead, around.hunters, 7) ??
      within(lead, around.giants, 6) ??
      (threat && { position: threat });
    const calm = this.mood === 'grazing' || this.mood === 'asleep';
    if ((hunter ?? crowded) && calm) {
      this.startled = true;
      this.mood = 'closing';
      this.wait = hunter ? 7 : 3.2;
    } else if (this.mood === 'closing') {
      if (hunter) this.wait = max(this.wait, 4);
      if (this.wait <= 0) {
        this.mood = crowded ? 'leaving' : 'grazing';
        this.move(crowded ? visitor.position : null);
        this.wait = 9;
        this.shy = crowded ? SHY : 0;
      }
    } else if (this.mood === 'leaving') {
      if (this.wait <= 0) this.mood = 'grazing';
    } else if (sea.night > (this.mood === 'asleep' ? 0.45 : 0.6)) {
      this.mood = 'asleep';
    } else {
      this.mood = 'grazing';
      if (host >= 0) this.wait = max(this.wait, 2);
      if (this.wait <= 0 && this.shy > 0) {
        this.wait = this.shy;
        this.shy = 0;
      } else if (this.wait <= 0) {
        const n = floor(hour / MEAL);
        [middle[0], middle[2]] = this.meadow(n);
        this.wait = max(8, (n + 1) * MEAL - hour);
        for (const one of each) one.wait = min(one.wait, 2.5 * chance(one.turn));
      }
    }
    const danger = hunter?.position ?? visitor.position;
    const level = this.mood === 'grazing' || this.mood === 'leaving';
    each.forEach((one, i) => {
      const { rover, young, goal } = one;
      const p = rover.position;
      one.crops = false;
      let pace = 0.75;
      let grip = 0.9;
      const bed = sea.floor(p[0], p[2], p[1] + 2) ?? middle[1];
      look[0] = p[0] + rover.nose[0];
      look[1] = p[1];
      look[2] = p[2] + rover.nose[2];
      if (this.mood === 'asleep') {
        const a = seed + i * 2.39996;
        const out = 2.2 + 1.25 * sqrt(i);
        const breath = 0.5 * sin(time * 0.21 + i * 1.7);
        spot[0] = middle[0] + sin(a) * out;
        spot[1] = max(min(-SLEEPS, bed + 9), bed + 2.4) + breath + sin(i * 2.4);
        spot[2] = middle[2] + cos(a) * out;
        // Nose up, and turning a little as the water does.
        look[0] = p[0] + 0.16 * sin(a + time * 0.05);
        look[1] = p[1] + 1.6;
        look[2] = p[2] + 0.16 * cos(a + time * 0.05);
        pace = 0.55;
        one.wait = 4 * chance(i);
      } else if (this.mood === 'closing') {
        const a = seed + (i / each.length) * PI * 2;
        const out = young ? 0.8 : 2.3 + 0.08 * each.length;
        spot[0] = middle[0] + sin(a) * out;
        spot[1] = bed + 1.3 + (young ? 0.6 : 0);
        spot[2] = middle[2] + cos(a) * out;
        // Those outside look at whatever it is, and the young look at nobody.
        look[0] = young ? middle[0] : danger[0];
        look[1] = young ? p[1] : danger[1];
        look[2] = young ? middle[2] : danger[2];
        [pace, grip] = [2.6, 2];
      } else if (i === host) {
        // Up off the bed a little, with its back open, and not a stroke more than it takes.
        for (const k of [0, 2] as const) spot[k] = p[k];
        spot[1] = bed + CROPS * one.size + 0.55 + 0.05 * sin(time * 0.7);
        look[1] = p[1] + 0.35;
        [goal[0], goal[2]] = [p[0], p[2]];
        [pace, grip] = [0.4, 1.2];
      } else {
        const there = hypot(goal[0] - p[0], goal[2] - p[2]) < 1;
        // The way there hardly counts.
        one.wait -= there ? dt : 0.2 * dt;
        if (one.wait <= 0) {
          one.turn += 2.39996;
          const out = 1.4 + 1.6 * sqrt(each.length) * sqrt(chance(one.turn));
          // Not all the way across the herd, but to the next good place on the way.
          goal[0] = p[0] + 0.6 * (middle[0] + sin(one.turn) * out - p[0]);
          goal[2] = p[2] + 0.6 * (middle[2] + cos(one.turn) * out - p[2]);
          one.wait = 8 + 10 * chance(one.turn * 1.3);
        }
        const hurried = this.mood === 'leaving';
        spot[0] = goal[0];
        spot[2] = goal[2];
        spot[1] = bed + CROPS * one.size + (hurried ? 0.9 : 0);
        if (hurried) [pace, grip] = [2.4, 1.3];
        if (there && !hurried) {
          // Head down, one mouthful after the other.
          const bite = time * 1.1 + i * 1.9;
          look[1] = p[1] - 0.55 - 0.3 * sin(bite);
          one.crops = Math.floor(bite / (PI * 2)) !== Math.floor((bite - dt * 1.1) / (PI * 2));
        }
      }
      if (this.looking && this.mood === 'grazing' && i !== host) {
        for (const k of [0, 1, 2] as const) {
          spot[k] = p[k];
          look[k] = visitor.position[k];
        }
        spot[1] += 0.25;
        one.crops = false;
      }
      rover.swim(sea, dt, spot, pace, grip, look);
      // They make room for each other, and for somebody who only came to look.
      for (let n = 0; n < i; n++) {
        const other = each[n];
        if (!other) continue;
        const { position: o } = other.rover;
        // To the side, and not up over each other's backs. The young may, to get to the middle.
        spot[0] = o[0];
        spot[1] = level ? p[1] : o[1];
        spot[2] = o[2];
        rover.keepOff(spot, 1.15 * (one.size + other.size));
      }
      if (visitor.near) rover.keepOff(visitor.position, visitor.craft ? 3 : 1.1 + 0.4 * one.size);
      const up = this.mood === 'closing' && !young ? 1 : this.mood === 'leaving' ? 0.35 : 0;
      const heeds = this.looking && !young ? 0.4 : 0;
      const open = i === host && this.mood === 'grazing' ? 0.55 : max(up, heeds);
      one.raised = settle(one.raised, open, up || heeds ? 5 : 0.8, dt);
      rover.stroke(dt, 0.55, 2.1);
    });
  }
}

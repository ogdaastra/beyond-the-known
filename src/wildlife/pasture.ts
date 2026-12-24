import type { Vec3 } from '../contracts';
import { chance, settle, type Ground } from './land';
import { within } from './neighbours';
import type { Point } from './round';
import { apart, clamp, Rover, type Sea } from './sea';

const { abs, cos, hypot, max, min, PI, sin, sqrt } = Math;
/** Metres over the bed at which one of them can crop it. */
const CROPS = 0.62;
/** How far under the surface the herd hangs at night, where the water is deep enough. */
const SLEEPS = 7;
/** Metres that somebody slow may come to. */
const LEAVE = 1.7;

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
  private wait = 0;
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
      const rover = new Rover(CROPS * size, 1.2);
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

  update(sea: Sea, dt: number): void {
    const { middle, spot, look, seed, each } = this;
    const { visitor, around, time } = sea;
    this.startled = false;
    this.wait -= dt;
    let nearest = Infinity;
    if (visitor.near)
      for (const { rover } of each) nearest = min(nearest, apart(rover.position, visitor.position));
    const loud = clamp(visitor.noise + max(0, visitor.speed - 1.6) * 0.45) * visitor.quiet;
    const crowded = nearest < LEAVE + (visitor.craft ? 1.5 : 0) + 8 * loud;
    const lead = each[0]?.rover.position ?? middle;
    const hunter = within(lead, around.hunters, 7) ?? within(lead, around.giants, 6);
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
      }
    } else if (this.mood === 'leaving') {
      if (this.wait <= 0) this.mood = 'grazing';
    } else if (sea.dark > (this.mood === 'asleep' ? 0.45 : 0.6)) {
      this.mood = 'asleep';
    } else {
      this.mood = 'grazing';
      if (this.wait <= 0) {
        this.move(null);
        this.wait = 45 + 40 * chance(this.turn);
      }
    }
    const danger = hunter?.position ?? visitor.position;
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
      rover.swim(sea, dt, spot, pace, grip, look);
      // They make room for each other, and for somebody who only came to look.
      for (let n = 0; n < i; n++) {
        const other = each[n];
        if (other) rover.keepOff(other.rover.position, 1.15 * (one.size + other.size));
      }
      if (visitor.near) rover.keepOff(visitor.position, visitor.craft ? 3 : 1.1 + 0.4 * one.size);
      const up = this.mood === 'closing' && !young ? 1 : this.mood === 'leaving' ? 0.35 : 0;
      one.raised = settle(one.raised, up, up ? 5 : 0.8, dt);
      rover.beat = (rover.beat + dt * (0.55 + 2.1 * rover.speed)) % (PI * 200);
    });
  }
}

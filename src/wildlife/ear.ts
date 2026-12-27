import type { Call, Vec3 } from '../contracts';
import type { Whistled } from './neighbours';
import { apart } from './sea';

/** Metres a second that a sound goes through water, and through air. */
export const IN_WATER = 1480;
export const IN_AIR = 343;

/** How much slower one of them may be than another of its kind. */
const slower = (at: Vec3) => (((at[0] * 0.37 + at[2] * 0.73) % 1) + 1) % 1;

/**
 * What one animal hears of somebody who whistles. A call takes as long as the way is far, and then as
 * long as this kind needs to make something of it. It is told once, in the frame in which it answers.
 */
export class Ear {
  /** Where the last one came from. */
  readonly from: [number, number, number] = [0, 0, 0];
  private call: Call | null = null;
  private due = 0;

  constructor(
    /** Seconds that it needs at the least, and as many more again at the most. */
    private readonly slow: number,
    private readonly speed = IN_WATER,
  ) {}

  /** Seconds from the whistle until it has reached this one, and been thought about. */
  private wait(far: number, at: Vec3): number {
    return far / this.speed + this.slow * (1 + slower(at));
  }

  /** One has reached it, and it is still thinking. */
  get busy(): boolean {
    return this.call !== null;
  }

  /** Call it in every frame. `reach` is how far off it can still make one out. */
  hear(calls: readonly Whistled[], dt: number, at: Vec3, reach: number): Call | null {
    // Nobody answers the second one while they are still thinking about the first.
    if (!this.call)
      for (const { call, position } of calls) {
        const far = apart(position, at);
        if (far > reach) continue;
        this.call = call;
        this.due = this.wait(far, at);
        for (const k of [0, 1, 2] as const) this.from[k] = position[k];
        return null;
      }
    if (!this.call) return null;
    this.due -= dt;
    if (this.due > 0) return null;
    const { call } = this;
    this.call = null;
    return call;
  }
}

/** Seconds after which it can be talked round once more, and how often it can be before that. */
const HARDENS = 40;
const TWICE = 2;

/**
 * What a whistle is to something that keeps its ground. Most of them tell it where somebody is, and three
 * short ones leave no doubt. One that goes down, or starts so, takes the edge off it, but not for ever: it is only so patient, and learns.
 */
export class Bristle {
  private readonly ear = new Ear(0.3);
  /** How often it was talked round lately. */
  private soothed = 0;

  reset(): void {
    this.soothed = 0;
  }

  /** By how much it is surer now that somebody is there, or less sure. `notices` as in its nature. */
  hear(calls: readonly Whistled[], dt: number, at: Vec3, notices: number): number {
    this.soothed = Math.max(0, this.soothed - dt / HARDENS);
    const reach = 2 * notices;
    const call = this.ear.hear(calls, dt, at, reach);
    if (!call) return 0;
    if (call === 'thrice') return 1;
    if (call !== 'falling' && call !== 'long-short')
      return 0.45 + 0.5 * (1 - apart(this.ear.from, at) / reach);
    if (this.soothed > TWICE - 1) return 0;
    this.soothed++;
    return -0.45;
  }
}

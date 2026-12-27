import { clamp, ease, ramp } from './springs';

/** The part of their pace that heavy things and a suit full of water take. Never more than `MOST`. */
const [LOADED, SOAKED, MOST] = [0.24, 0.16, 0.26];
/** Seconds of swimming in which a suit fills, in which it empties, and in which it stops dripping. */
const [FILLS, EMPTIES, DRIPS] = [6, 3.2, 8];
/** So frightened, or so badly hurt, that nothing may hold them up. */
const [AFRAID, HURT] = [0.42, 0.25];

export interface Laden {
  readonly dt: number;
  /** Nothing about them moves by itself, so nothing would tell them why they are slow. */
  readonly still: boolean;
  /** How much of something heavy hangs on their arms, from 0 to 1. */
  readonly lifts: number;
  /** They swim, and how much of them is out of the water, from 0 to 1. */
  readonly swims: boolean;
  readonly out: number;
  readonly fear: number;
  readonly condition: number;
}

/**
 * What weighs on somebody: a thing that takes both hands, and the sea in their suit for a few
 * seconds after they have climbed out of it. It slows them a little on the ground, never in the
 * water, and never when it could cost them their life.
 */
export class Heft {
  /** The thing in their hands, and the water that they carry, from 0 to 1. */
  load = 0;
  sodden = 0;
  /** How much there still is to drip. */
  runs = 0;
  /** What is left of their pace. 1 is all of it. */
  pace = 1;
  private sea = 0;

  update({ dt, still, lifts, swims, out, fear, condition }: Laden): void {
    if (dt <= 0) return;
    this.load += (lifts - this.load) * ease(dt, lifts > this.load ? 9 : 3);
    if (swims) {
      this.sea = Math.min(1, this.sea + dt / FILLS);
      this.runs = this.sea;
    } else {
      // What is still in the water does not run off, and does not weigh anything either.
      this.sea *= Math.exp((-dt * out) / EMPTIES);
      this.runs *= Math.exp((-dt * out) / DRIPS);
    }
    const weighs = swims ? 0 : this.sea * ramp(out, 0.15, 0.9);
    this.sodden += (weighs - this.sodden) * ease(dt, 5);
    const flees = fear > AFRAID || condition < HURT;
    const held = still || swims || flees ? 0 : LOADED * this.load + SOAKED * this.sodden;
    const goal = 1 - Math.min(MOST, held);
    this.pace = clamp(this.pace + (goal - this.pace) * ease(dt, flees ? 16 : 6), 1 - MOST, 1);
  }

  forget(): void {
    this.load = this.sodden = this.runs = this.sea = 0;
    this.pace = 1;
  }
}

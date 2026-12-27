import { BOOST } from './manta';

/** What is being pressed on this step. */
export interface Push {
  readonly up: boolean;
  readonly down: boolean;
  /** Everything that the motors have: held for as long as it takes, or tapped. */
  readonly boost: boolean;
}

/**
 * How far it moves in a second at the first touch, and once it has been pushed for `builds` seconds.
 * A touch is for a little more or less, and a long push goes the whole way in about three seconds.
 */
const PACE = { first: 0.35, most: 0.95, builds: 0.6 } as const;
/** What the shortest tap is good for. */
const TAP = 0.06;
/** Let go of this close to nothing or to full ahead, it settles there. That far in a second. */
const [NEAR, SETTLES] = [0.045, 0.2];
/** Seconds up to which a press is a tap, and how soon the key for everything gets there and back. */
const [SHORT, SHOVES] = [0.3, 5];

/**
 * The lever that stays where it is left. It goes from full astern at -1 through nothing and full
 * ahead at 1 to all that the motors can give at `BOOST`, in one sweep that stops nowhere.
 */
export class Throttle {
  /** Where the pilot has left it. */
  value = 0;
  /** How far the key for everything has it pushed from there to the end, from 0 to 1. */
  private shove = 0;
  private latched = false;
  /** Which way it is being pushed, for how long, and how far it still has to go for a tap. */
  private way = 0;
  private pushed = 0;
  private owed = 0;
  private held = 0;

  /** What the motors are asked for: share of cruise, from -1 to `BOOST`. */
  get asked(): number {
    return this.value + (BOOST - this.value) * this.shove;
  }
  /** How far past full ahead that is, from 0 to 1. */
  get burn(): number {
    return Math.max(0, (this.asked - 1) / (BOOST - 1));
  }

  /** Back to nothing, as it is found by whoever sits down. */
  rest(): void {
    this.value = this.shove = this.way = this.pushed = this.owed = this.held = 0;
    this.latched = false;
  }

  step(dt: number, { up, down, boost }: Push): void {
    if (boost) this.held += dt;
    else {
      if (this.held > 0 && this.held <= SHORT && (this.latched || this.value > 0))
        this.latched = !this.latched;
      this.held = 0;
    }
    const way = Number(up) - Number(down);
    if (way !== 0 && way !== this.way) {
      // It goes on from wherever it is by now.
      this.value = this.asked;
      this.shove = this.pushed = 0;
      this.latched = false;
      this.owed = TAP;
    }
    if (way !== 0) this.way = way;
    const to = this.latched || this.held > SHORT ? 1 : 0;
    this.shove += Math.max(-SHOVES * dt, Math.min(SHOVES * dt, to - this.shove));

    if (way === 0 && this.owed === 0) {
      this.way = 0;
      this.settle(dt);
      return;
    }
    this.pushed += dt;
    const { first, most, builds } = PACE;
    const by = (first + (most - first) * Math.min(1, this.pushed / builds)) * dt;
    const far = way === 0 ? Math.min(by, this.owed) : by;
    this.owed = Math.max(0, this.owed - far);
    this.value = Math.max(-1, Math.min(BOOST, this.value + this.way * far));
  }

  private settle(dt: number): void {
    for (const home of [0, 1]) {
      const off = home - this.value;
      if (Math.abs(off) > NEAR) continue;
      const by = Math.min(Math.abs(off), SETTLES * dt);
      this.value = by === Math.abs(off) ? home : this.value + Math.sign(off) * by;
    }
  }
}

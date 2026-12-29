import type { Vec3 } from '../../contracts';
import { gap } from '../../core/flue';

/**
 * What lives in the crack in the west. It is a mother with eggs on the walls. All that rises through
 * there is the water that she keeps moving over them, so it stops when she leaves them to look for
 * something. A small round thing that shines, with something alive in it, is to her an egg that has
 * come off, and belongs with the others. One that is dark and still has died, and is let go.
 *
 * This is only her mind. She never sees anything: she goes by light on her skin and by what she
 * feels through her arms. Nothing that she does kills anybody.
 */

const { exp, hypot, max, min } = Math;
const clamp = (x: number, low = 0, high = 1) => max(low, min(high, x));
const ramp = (x: number, from: number, to: number) => {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** What there is to notice about somebody in the ball. */
export interface Found {
  /** The middle of the ball, or null for nobody. */
  readonly at: Vec3 | null;
  /** Any light that they could put out, from 0 to 1. */
  readonly light: number;
  /** They do not hold their breath. */
  readonly breathes: boolean;
  /** How loud they are otherwise, each from 0 to 1: a gasp, a voice, the drum far above, a knock. */
  readonly gasp: number;
  readonly voice: number;
  readonly winch: number;
  readonly knock: number;
}

export type Mood = 'away' | 'coming' | 'feeling' | 'between' | 'leaving' | 'taking' | 'keeping';
/** Set for one step, each time that something begins. */
export type Deed =
  | 'stops'
  | 'arrives'
  | 'touches'
  | 'lifts'
  | 'presses'
  | 'takes'
  | 'lays'
  | 'loses'
  | 'goes'
  | 'breathes';

/** Nobody above this is ever found, and she is sure to come once to whoever first goes below this. */
export const [REACH, SURE] = [-250, -430] as const;
/** Seconds from the moment that the water stops to the first arm on the glass. */
export const WARNS = 14;
/** Seconds that an arm stays, and that she then feels about on the rock. */
const FEELS = [6.5, 9] as const;
const PAUSE = [5, 7.5] as const;
/** Seconds of quiet after which something in her arms has died. */
export const DIES = 8;
/** Seconds that she keeps it, whatever it does, and that she takes to go. */
const KEEPS = 36;
const GOES = 9;
/** Metres a second that she takes it down with. */
export const TAKES = 10.5;
/** Seconds until she may come again in the same dive. */
const RESTS = 130;
/** How often she comes at all to somebody who has met her. */
const OFTEN = 0.68;

export class Brooder {
  mood: Mood = 'away';
  /** Seconds in this mood. */
  clock = 0;
  /** How sure she is that it is alive, from 0 to 1. */
  sure = 0;
  /** Seconds for which it has been dark and still, while she has it. */
  still = 0;
  /** How far her arms are on the glass, and how hard they press, from 0 to 1. */
  contact = 0;
  press = 0;
  /** How much of the water still rises, from 0 to 1. */
  breath = 1;
  /** Metres from the ball to the nearest of her. */
  far = Infinity;
  deed: Deed | null = null;
  /** Times that she has come, and that she has taken somebody home, ever. */
  met = 0;
  taken = 0;
  /** How many arms have been on the glass this time, and from which side the last one came. */
  touch = 0;
  side = 0;
  private stays = 0;
  private left = 0;
  private risen = false;
  private due = 0;
  private wait = 0;
  private dived = false;
  private pressed = false;

  constructor(private readonly random: () => number = Math.random) {}

  /** She is about, and has not given up yet. */
  get about(): boolean {
    return this.mood !== 'away';
  }
  /** It is hers for now. */
  get holds(): boolean {
    return this.mood === 'taking' || this.mood === 'keeping';
  }

  /** Nobody is there, and it is as if she had never left her eggs. */
  reset(): void {
    this.mood = 'away';
    this.clock = this.sure = this.still = this.contact = this.press = this.touch = 0;
    this.breath = 1;
    this.far = Infinity;
    this.deed = null;
    this.dived = false;
    this.wait = 0;
  }

  /** Somebody has been at one of them with a light. */
  roused(): void {
    if (this.mood === 'away') this.due = min(this.due, 14 + 16 * this.random());
  }

  private turn(mood: Mood, deed: Deed | null): void {
    this.mood = mood;
    this.clock = 0;
    this.deed = deed;
  }
  private pick([low, high]: readonly [number, number]): number {
    return low + (high - low) * this.random();
  }

  step(dt: number, found: Found): void {
    this.deed = null;
    this.clock += dt;
    const { at } = found;
    if (!at || at[1] > REACH + 60) {
      // Out of her reach, with whatever she had of it.
      if (this.mood === 'away') {
        this.dived &&= !!at;
        this.breath += (1 - this.breath) * (1 - exp(-0.5 * dt));
        return;
      }
      if (this.mood !== 'leaving') this.turn('leaving', 'goes');
    }
    this.notice(dt, found);
    this[this.mood](dt, at ?? [0, 0, 0]);
    const out = this.about && this.mood !== 'leaving';
    this.breath += (Number(!out) - this.breath) * (1 - exp(-(out ? 1.5 : 0.45) * dt));
    const on = this.mood === 'feeling' || this.holds ? 1 : 0;
    this.contact += (on - this.contact) * (1 - exp(-(on ? 2.6 : 1.7) * dt));
    const hard = this.holds ? 1 : on * ramp(this.sure, 0.35, 0.95);
    this.press += (hard - this.press) * (1 - exp(-2.2 * dt));
  }

  /** What each thing that gives them away is worth to her, a second. */
  private notice(dt: number, { light, breathes, gasp, voice, winch, knock }: Found): void {
    const { mood } = this;
    const near = mood === 'feeling' || this.holds ? 1 : mood === 'between' ? 0.55 : 0.22;
    // An arm has only just come down, and nobody holds their breath sooner than they know.
    const settled = mood === 'feeling' ? ramp(this.clock, 0.5, 1.6) : this.holds ? 1 : 0;
    const signs =
      0.24 * light * near +
      (breathes ? 0.14 : 0) * settled +
      0.6 * gasp * near +
      0.5 * ramp(voice, 0.25, 0.8) * near +
      0.25 * winch * near +
      0.6 * knock * near;
    if (mood === 'away' || mood === 'leaving') this.sure = max(0, this.sure - 0.2 * dt);
    else this.sure = clamp(this.sure + (signs > 0.05 ? signs : -0.11) * dt);
    this.still = signs > 0.05 ? max(0, this.still - 2.5 * dt) : this.still + dt;
  }

  private away(dt: number, [, y]: Vec3): void {
    this.far = Infinity;
    if (!this.dived) {
      this.dived = true;
      // Whoever has never met her does so once they have come far enough down for it.
      this.due = !this.met || this.random() < OFTEN ? this.pick([18, 95]) : Infinity;
      this.wait = 0;
    }
    this.wait -= dt;
    if (y > REACH || this.wait > 0) return;
    // The deeper, the sooner.
    this.due -= dt * (0.5 + 1.3 * ramp(-y, -REACH, 820));
    if (!this.met && y < SURE) this.due = min(this.due, 16);
    if (this.due > 0) return;
    this.touch = 0;
    this.sure = this.still = 0;
    this.left = 2 + Math.floor(1.6 * this.random());
    this.met++;
    this.turn('coming', 'stops');
  }
  private coming(): void {
    // Whatever she has noticed on the way, she has to have a feel of it first.
    this.sure = min(this.sure, this.met > 1 ? 0.45 : 0.3);
    this.far = 120 * (1 - ramp(this.clock, 0, WARNS)) + 4;
    if (this.clock >= WARNS) this.lay('arrives');
  }
  private lay(deed: Deed): void {
    this.touch++;
    this.side += 1.9 + 1.7 * this.random();
    this.stays = this.pick(FEELS);
    this.pressed = false;
    this.turn('feeling', deed);
  }
  private feeling(): void {
    this.far = 0;
    if (this.sure >= 1 && this.clock > 2) {
      this.taken++;
      this.still = 0;
      this.turn('taking', 'takes');
    } else if (this.clock > this.stays && this.sure < 0.5) {
      this.left--;
      this.stays = this.pick(PAUSE);
      if (this.left > 0) this.turn('between', 'lifts');
      else {
        this.turn('leaving', 'goes');
        this.rest();
      }
    } else if (this.sure > 0.5 && !this.pressed) {
      this.pressed = true;
      this.deed = 'presses';
    }
  }
  private between(): void {
    this.far = 3 + 5 * ramp(this.clock, 0, 2) * (1 - ramp(this.clock, this.stays - 2, this.stays));
    // Shine at her while she feels about on the rock beside it, and she comes back for it at once.
    if (this.clock > this.stays || (this.sure > 0.8 && this.clock > 1.2)) this.lay('touches');
  }
  private leaving(): void {
    this.far = 6 + 14 * this.clock;
    if (this.clock > 5 && !this.risen) {
      this.risen = true;
      this.deed = 'breathes';
    }
    if (this.clock < GOES) return;
    this.risen = false;
    this.turn('away', null);
  }
  private taking(_: number, at: Vec3): void {
    this.far = 0;
    if (this.dead()) return;
    // The arms are strong, but nobody keeps this up for ever.
    if (hypot(at[0] - gap[0], at[1] - gap[1], at[2] - gap[2]) < 2.2 || this.clock > 130)
      this.turn('keeping', 'lays');
  }
  private keeping(): void {
    this.far = 0;
    if (!this.dead() && this.clock > KEEPS) this.loosen();
  }
  /** Dark, and nothing in it moves: what she has there is no egg any more. */
  private dead(): boolean {
    if (this.still < DIES) return false;
    this.loosen();
    return true;
  }
  /** Whoever hauls hard enough tears it out of her arms, or tears the cable. */
  torn(): void {
    if (this.holds) this.loosen();
  }
  private loosen(): void {
    this.turn('leaving', 'loses');
    this.rest();
  }
  private rest(): void {
    this.sure = 0;
    this.wait = RESTS;
    this.due = this.pick([30, 120]);
  }
}

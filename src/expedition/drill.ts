/** What a rover's drill is doing to the ground under it, for one step. */
export interface Boring {
  /** How hard the driver leans on it, 0 to 1. */
  readonly push: number;
  /** The motor has charge, and there is something down there and room for it in the hold. */
  readonly turns: boolean;
  /** How hard the rock is at this share of the way through the load, 0 to 1. */
  readonly hard: number;
}
export type Drilled =
  /** It stands on the ground with its feet down, or is stowed again. */
  | 'down'
  | 'up'
  /** One more load is out. */
  | 'load'
  /** The bit stuck fast for a moment, or it will not turn at all any more. */
  | 'bound'
  | 'jammed';

/** Seconds that it takes to swing out with its feet down, and to fold away. */
const LOWERS = 2.6;
const LIFTS = 2.2;
/** Seconds of a clean bit in soft rock for one load. */
export const LOAD_SECONDS = 5.2;
/** Seconds that a stuck bit stands still. */
const BINDS = 1.6;
/** Seconds of drilling until everything that lives down there has come to it. */
const GATHERS = 22;
/** Less than this is letting it run free. */
const EASED = 0.15;
/** One handful, and how clean it has to be before it turns again. */
const HANDFUL = 0.18;
const TURNS = 0.4;

const clamp = (x: number) => Math.max(0, Math.min(1, x));

/**
 * The drill on the nose of a Strider. Leaning on it is quick, and in hard rock too much of it binds
 * the bit. The noise brings up small animals that gum it up. What has only just got onto it is
 * shaken off when it runs free, and the rest has to be pulled off by hand.
 */
export class Drill {
  /** The share of the way out that it is, and whether it is wanted there. */
  out = 0;
  wanted = false;
  /** Turning effort, from 0 to where it binds. */
  strain = 0;
  /** How many of the animals are about, 0 to 1. */
  swarm = 0;
  /** What sits loose on the bit, and what is baked onto it. Together 1 is all that it takes. */
  loose = 0;
  caked = 0;
  jammed = false;
  /** The share of this load that is through, and how deep the bit is. */
  done = 0;
  deep = 0;
  /** How fast it turns, 0 to 1. */
  spin = 0;
  /** Seconds until a stuck bit comes free. */
  bound = 0;

  get gunk(): number {
    return Math.min(1, this.loose + this.caked);
  }
  get stowed(): boolean {
    return this.out === 0 && !this.wanted;
  }
  /** Its feet are down and the bit is upright. */
  get ready(): boolean {
    return this.out === 1 && this.wanted;
  }
  /** It is going through something at this moment. */
  get biting(): boolean {
    return this.ready && this.spin > 0.3 && this.deep > 0.15;
  }

  /** As it was in a save: folded away, with whatever still sits on it. */
  restore(gunk: number): void {
    this.out = this.strain = this.swarm = this.loose = this.done = 0;
    this.deep = this.spin = this.bound = 0;
    this.wanted = false;
    this.caked = clamp(gunk);
    this.jammed = gunk >= 1;
  }

  /** Pull one handful off. True for as long as there was any. */
  clean(): boolean {
    const left = this.gunk;
    if (left <= 0) return false;
    this.loose = 0;
    this.caked = left <= HANDFUL + 0.02 ? 0 : left - HANDFUL;
    if (this.caked < TURNS) this.jammed = false;
    return true;
  }

  step(dt: number, { push, turns, hard }: Boring): Drilled | null {
    const before = this.out;
    if (!this.wanted) {
      this.rest(dt);
      // The bit comes out of the ground before anything is folded.
      if (this.deep > 0 || !before) return null;
      this.out = Math.max(0, before - dt / LIFTS);
      return this.out ? null : 'up';
    }
    this.out = Math.min(1, before + dt / LOWERS);
    if (this.out < 1) return null;
    if (before < 1) return 'down';
    this.bound = Math.max(0, this.bound - dt);
    if (this.jammed || !turns || this.bound > 0) {
      const stuck = this.bound > 0 && !this.jammed;
      this.rest(dt, stuck);
      return null;
    }
    const eased = push < EASED;
    this.spin += ((eased ? 0.55 : 1) - this.spin) * Math.min(1, dt * 4);
    const aim = eased ? 0 : 0.3 + 0.7 * this.done;
    this.deep += Math.max(-0.9 * dt, Math.min(0.5 * dt, aim - this.deep));
    if (eased) this.deep = Math.max(this.deep, 0);

    // It is felt a moment before it is too late.
    const effort = eased ? 0 : push * (0.45 + 0.85 * hard) + 0.12 * this.gunk;
    this.strain += (effort - this.strain) * Math.min(1, dt * (effort > this.strain ? 0.95 : 2.4));
    this.swarm = clamp(this.swarm + (eased ? -dt / 14 : (push * dt) / GATHERS));
    if (eased) this.loose = Math.max(0, this.loose - (0.9 * this.loose + 0.02) * dt);
    else {
      const baked = 0.075 * this.loose * dt;
      this.caked += baked;
      this.loose += this.swarm * push * 0.03 * dt - baked;
    }
    if (this.strain >= 1) {
      this.strain = 0.5;
      this.bound = BINDS;
      this.caked += 0.08;
      if (this.loose + this.caked < 1) return 'bound';
    }
    if (this.loose + this.caked >= 1) {
      this.caked = 1;
      this.loose = this.strain = this.bound = 0;
      this.jammed = true;
      return 'jammed';
    }
    if (eased || this.deep < 0.12) return null;
    this.done += (push * (1 - 0.45 * this.gunk) * (1 - 0.35 * hard) * dt) / LOAD_SECONDS;
    if (this.done < 1) return null;
    this.done = 0;
    return 'load';
  }

  /** It stands still. Unless it is stuck down there, it comes up out of the hole. */
  private rest(dt: number, stuck = false): void {
    this.spin = Math.max(0, this.spin - dt * (stuck ? 8 : 1.6));
    this.strain = Math.max(0, this.strain - dt * (stuck ? 0.3 : 1.5));
    this.swarm = Math.max(0, this.swarm - dt / 14);
    if (!stuck) this.deep = Math.max(0, this.deep - 0.7 * dt);
  }
}

import { clamp, drift, ease, mix, ramp, smooth, Spring } from './springs';

/** Seconds at sea in which a body gets used to it by two thirds: a quiet sea, and a storm. */
const LEARNS = [260, 120] as const;
/** Seconds ashore in which all of that is unlearnt. */
const FORGETS = 85;
/** How used to it they have to be before land moves at all, and before it moves as much as it can. */
const USED = [0.3, 0.85] as const;
/** Radians a second at which the sea sways somebody on a quiet day, and at most in a storm. */
const QUIET = 0.42;
const QUICK = 0.8;
/** Seconds of waves by which they know how fast and how high those go, and metres that are high. */
const COUNTS = 25;
const HIGH = 0.9;
/** How much more a storm leaves behind. */
const WILD = 0.25;
/** What is left of it while they walk, and with a hand on something that does not move. */
const WALKING = 0.4;
const HELD = 0.2;
/** Between walls there is no horizon to go by, and it is stronger. */
const INDOORS = 1.2;

/** Where somebody is, as far as their balance goes. */
export interface Footing {
  readonly dt: number;
  /** How much the sea has them, from 0 on firm ground to 1 in the water. */
  readonly afloat: number;
  /** The wave that they are on: metres over the level of the sea, and metres a second upwards. */
  readonly wave: { readonly rise: number; readonly rate: number } | null;
  /** On their feet, and how much of a step they are taking. */
  readonly stands: boolean;
  readonly pace: number;
  readonly walled: boolean;
  /** How firmly a hand of theirs lies on something, from 0 to 1. */
  readonly held: number;
}

/**
 * Whoever has been at sea for long gets so used to it that land seems to sway for a while. What sways
 * is the sea that they were in: they have learnt how fast and how high it went. It is strongest for
 * somebody who stands still in a closed room, weaker on a walk, and nearly gone with a hand on a wall.
 */
export class SeaLegs {
  /** How used they are to the sea, from 0 to 1. */
  used = 0;
  /** How far it sways them now: -1 is all the way to the left, and up is up. */
  readonly sway = { aside: 0, up: 0 };
  /** What the waves were like, for as long as they remember. */
  private readonly waves = { middle: 0, high: 0, fast: 0 };
  private phase = 0;
  private readonly felt = new Spring();

  /** How much land sways for them, whatever they do about it, from 0 to 1. */
  get strength(): number {
    return ramp(this.used, ...USED);
  }

  forget(): void {
    const { waves, sway } = this;
    this.used = sway.aside = sway.up = waves.middle = waves.high = waves.fast = 0;
    this.felt.set(0);
  }

  /** Radians a second of the sway that they have learnt. */
  get rate(): number {
    const { high, fast } = this.waves;
    const wild = this.wild;
    if (wild < 0.02) return QUIET;
    return mix(QUIET, clamp(Math.sqrt(fast / Math.max(high, 1e-6)), QUIET, QUICK), wild);
  }
  /** How much of a storm that was. */
  private get wild(): number {
    return smooth(Math.sqrt(2 * this.waves.high) / HIGH);
  }

  update({ dt, afloat, wave, stands, pace, walled, held }: Footing): void {
    if (dt <= 0) return;
    const { waves, sway } = this;
    if (afloat > 0) {
      const rough = wave ? smooth(Math.abs(wave.rate)) : 0;
      const learns = mix(LEARNS[0], LEARNS[1], Math.max(rough, this.wild));
      this.used += (1 - this.used) * ease(dt, afloat / learns);
      const k = ease(dt, 1 / COUNTS);
      const { rise = 0, rate = 0 } = wave ?? {};
      waves.middle += (rise - waves.middle) * k;
      waves.high += ((rise - waves.middle) ** 2 - waves.high) * k;
      waves.fast += (rate ** 2 - waves.fast) * k;
    } else this.used = Math.max(0, this.used - dt / FORGETS);

    const there = stands && afloat <= 0 ? this.strength : 0;
    const eased = mix(1, WALKING, smooth(pace)) * mix(1, HELD, smooth(held));
    // It comes over them slowly, and a hand on the wall helps sooner than that.
    const goal = there * eased * (walled ? INDOORS : 1) * (1 + WILD * this.wild);
    const felt = this.felt.step(dt, goal, goal < this.felt.value ? 2.6 : 0.9);
    this.phase += dt * this.rate;
    sway.aside = felt * drift(this.phase, 17);
    sway.up = felt * drift(this.phase * 1.27, 29);
  }
}

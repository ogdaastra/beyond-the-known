import type { Vec3 } from './contracts';
import { Well } from './core';
import { DROPS, type WellLook } from './rendering/well-wall';

/**
 * The sea opens round somebody, down to its bed, goes with them as they walk there, and shuts again.
 * Rules only, written out by the clock. What it looks and sounds like is up to `standing-sea.ts`.
 */

const { exp, hypot, max, min, sqrt, sin, PI } = Math;
export const ease = (value: number, from: number, to: number) => {
  const t = max(0, min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const toward = (value: number, goal: number, rate: number, dt: number) =>
  value + (goal - value) * (1 - exp(-rate * dt));

export type Mood = 'shut' | 'signs' | 'opening' | 'open' | 'closing' | 'after';

/** Seconds of signs: no beat, no small voices, and the sand draws up into rings. */
export const SIGNS = 21;
/** Metres a second at which the surface comes down, and seconds in which the ring on the bed grows. */
const DOWN = 2.1;
const GROWS = 9;
/** Metres to the wall along the bed: for somebody who walks, stands still, and runs. */
export const WIDE = { walks: 19, stands: 27, runs: 12.5 } as const;
/** How much wider it is at the top. */
const FLARES = 8;
/** Seconds that it stays. */
export const STAYS = 215;
/** Seconds from the first beat until the wall lets go, until it is in the middle, and until it is full. */
export const SHUTS = { holds: 2.6, runs: 5.4, fills: 5 } as const;
const AFTER = 26;
/** How deep a bed it can stand on. */
export const DEPTHS = { from: 8, to: 46 } as const;

export interface Company {
  /** Where the eyes of whoever is in it are, and the metres a second that they go along the ground. */
  readonly eye: Vec3;
  readonly along: readonly [x: number, z: number];
  /** Where the bed is under a place, or null where there is none. */
  readonly bed: (x: number, z: number) => number | null;
  /** They must not be in it for any longer. */
  readonly over: boolean;
}

export class Parting {
  readonly well = new Well();
  readonly look: { -readonly [Key in keyof WellLook]: WellLook[Key] } = {
    time: 0,
    calm: 0,
    broken: 0,
    rings: [0, 0, 0],
    hole: [0, 0, 0, 0],
    buried: 0,
    drops: new Float32Array(4 * DROPS),
    hanging: 0,
    silt: 0,
    quiver: 0,
  };
  mood: Mood = 'shut';
  /** Seconds in this mood. */
  since = 0;
  /** Metres of water over the bed in the middle of it. */
  deep = 0;
  /** Metres to the wall along the bed. */
  wide = 0;
  /** How still they have been, from 0 to 1. */
  still = 0;
  /** A ring that is on its way out: seconds since, and how strong it began. */
  private ring = { at: 9, strong: 0, height: 0 };
  private top = 0;
  private speed = 0;
  private touch = 0;
  private from = { wide: 0, top: 0 };
  private readonly lead: [number, number] = [0, 0];

  get open(): boolean {
    return this.mood === 'open';
  }
  /** Seconds for which it will still stand open. */
  get left(): number {
    return this.mood === 'open' ? max(0, STAYS - this.since) : 0;
  }
  /** Something is going on, from the first sign until the last of the silt has gone. */
  get busy(): boolean {
    return this.mood !== 'shut';
  }

  begin({ eye: [x, , z], bed }: Company): void {
    this.well.x = x;
    this.well.z = z;
    this.deep = max(4, -(bed(x, z) ?? -12));
    this.turn('signs');
  }

  shut(): void {
    this.well.shut();
    this.look.broken = this.look.calm = this.look.silt = this.wide = 0;
    this.mood = 'shut';
    this.since = 0;
  }

  /** It lets go. */
  end(): void {
    if (this.mood === 'signs') this.shut();
    else if (this.mood === 'opening' || this.mood === 'open') {
      this.from = { wide: this.wide, top: this.top };
      this.turn('closing');
    }
  }

  /** Something loud at this height runs out through the wall. */
  sound(strong: number, height: number): void {
    if (this.ring.at < 1.2 && this.ring.strong > strong) return;
    this.ring = { at: 0, strong, height };
  }

  private turn(mood: Mood): void {
    this.mood = mood;
    this.since = 0;
  }

  update(dt: number, company: Company): void {
    if (this.mood === 'shut' || dt <= 0) return;
    this.since += dt;
    const { look, ring, well, since } = this;
    look.time += dt;
    ring.at += dt;
    look.rings = [ring.at * 14, ring.strong * exp(-ring.at * 0.75), ring.height];
    const pace = hypot(...company.along);
    this.speed = toward(this.speed, pace, 1.6, dt);
    this.still = toward(this.still, pace < 0.35 ? 1 : 0, pace < 0.35 ? 0.16 : 1.4, dt);
    switch (this.mood) {
      case 'signs':
        this.follow(dt, company, 0.5);
        if (company.over) this.shut();
        else if (since >= SIGNS) this.turn('opening');
        return;
      case 'opening':
        this.opens(dt, company);
        return;
      case 'open': {
        this.follow(dt, company, 0.85);
        look.calm = toward(look.calm, this.still, 0.5, dt);
        const goal =
          WIDE.walks +
          (WIDE.stands - WIDE.walks) * this.still -
          (WIDE.walks - WIDE.runs) * ease(this.speed, 2.6, 4.8);
        this.wide = toward(this.wide, goal, 0.42, dt);
        this.top = this.wide + FLARES;
        look.broken = toward(look.broken, 0, 0.8, dt);
        this.stand();
        if (company.over || since > STAYS) this.end();
        return;
      }
      case 'closing':
        this.closes(dt);
        return;
      case 'after':
        // It settles, quickly at first.
        look.silt = (1 - min(1, since / AFTER)) ** 1.6;
        if (since > AFTER) this.shut();
        return;
      default:
        well.shut();
    }
  }

  private follow(dt: number, { eye, along, bed }: Company, rate: number): void {
    const { well, lead } = this;
    // It goes before them, so that there is always ground ahead, and the water is at their heels.
    for (const i of [0, 1] as const) lead[i] = toward(lead[i], along[i] * 1.9, 0.9, dt);
    well.x = toward(well.x, eye[0] + lead[0], rate, dt);
    well.z = toward(well.z, eye[2] + lead[1], rate, dt);
    const floor = bed(well.x, well.z);
    if (floor !== null) this.deep = toward(this.deep, max(3, -floor), 0.8, dt);
  }

  /** The surface comes down over them like a bell. Once it is on the bed the ring there grows. */
  private opens(dt: number, company: Company): void {
    const { since, well, look } = this;
    const down = this.deep + 0.6;
    // It starts slowly, and touches down slowly.
    const takes = down / DOWN + 2;
    const t = min(1, since / takes);
    this.follow(dt, company, t < 1 ? 0.9 : 0.6);
    const from = 12;
    // Clear as glass on its way down, and white for a moment where it comes down on the bed.
    look.broken =
      0.05 +
      0.2 * ease(since, takes - 0.6, takes + 0.4) * (1 - ease(since, takes + 1, takes + GROWS));
    if (t < 1) {
      well.wide = from;
      well.foot = down * (0.5 - 0.5 * Math.cos(PI * t ** 1.15));
      look.buried = 0;
      this.touch = since;
      if (company.over) this.end();
      this.wide = 0;
      this.top = sqrt(from * well.foot);
      return;
    }
    const out = ease(since - this.touch, 0, GROWS);
    const first = sqrt(from * down);
    this.wide = 0.5 + (WIDE.walks - 0.5) * out;
    this.top = first + (WIDE.walks + FLARES - first) * out;
    this.stand();
    if (out >= 1) this.turn('open');
    if (company.over) this.end();
  }

  private stand(): void {
    this.well.shape(this.deep, this.wide, this.top);
    this.look.buried = max(0, this.well.foot - this.deep - 7);
  }

  /** The beat is back. The wall holds for a breath, and then all of it comes in along the ground. */
  private closes(dt: number): void {
    const { since, well, look, from, deep } = this;
    look.calm = toward(look.calm, 0, 3, dt);
    look.broken = toward(
      look.broken,
      since < SHUTS.holds ? 0.25 : 1,
      since < SHUTS.holds ? 2 : 1.3,
      dt,
    );
    const run = max(0, since - SHUTS.holds) / SHUTS.runs;
    if (run < 1) {
      // Slowly at first, and faster all the way.
      const left = 1 - run ** 1.7;
      this.wide = from.wide * left;
      // It caves in from the top as well, but later.
      this.top = max(this.wide + 5, from.top * (1 - 0.42 * run ** 2.4));
      // The wall leans over as it goes.
      this.wide += 0.6 * sin(run * PI);
      this.stand();
      return;
    }
    look.silt = toward(look.silt, 1, 1.5, dt);
    const full = min(1, (since - SHUTS.holds - SHUTS.runs) / SHUTS.fills);
    const last = from.top * 0.58;
    well.wide = max(6, (last * last) / max(1, deep)) * (1 + 2.2 * full);
    well.foot = deep * (1 - ease(full, 0, 1));
    look.buried = 0;
    this.wide = 0;
    if (full >= 1) {
      well.shut();
      this.turn('after');
    }
  }
}

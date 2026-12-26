import type { Vec3 } from '../contracts';
import { away, humming, within, type Hull } from './neighbours';
import type { Point } from './round';
import { apart, clamp, lit, Rover, type Sea } from './sea';

export type RaspMood = 'lying' | 'coming' | 'circling' | 'grating' | 'leaving';

/** Metres at which it hears a motor at full power. */
export const HEARS = 46;
/** A motor quieter than this is no different from the sea. */
export const QUIET = 0.14;
/** From the first tick to the first scrape. Long enough to cut the motors, or to turn round. */
export const WARNING = 6;
/** Share of a hull that one of them wears away in a second. */
export const WEAR = 0.002;
/** Nothing clings to a hull that is going faster than this. */
const FAST = 6;
/** Lamplight that it will not put up with. */
const GLARE = 0.14;

/**
 * Lies under stones and listens. The hum of a motor sounds like food to it, so it comes up in the
 * dark, ticks, circles once or twice, and settles on the plating to grate at it. It lets go of a
 * hull that falls quiet, one that moves off fast, and anything that is lit. Metal does not agree
 * with it, and it never gets all the way through.
 */
export class Rasp {
  readonly rover = new Rover(0.4, 1.2, { girth: 0.25, fore: 0.25, aft: 0.3 });
  mood: RaspMood = 'lying';
  glow = 0;
  /** Set for one frame. */
  act: 'tick' | 'grate' | 'let_go' | null = null;
  /** The hull it is on, while it is doing it harm. */
  victim: number | null = null;
  seated = false;
  private clock = 0;
  private wait = 0;
  private bored = 0;
  /** The hull it has settled on. A quiet one still has it for a moment. */
  private on: number | null = null;
  private spent: number;
  private readonly den: Point;
  private readonly goal: Point = [0, 0, 0];
  private readonly from: Point = [0, 0, 0];

  constructor(
    home: Vec3,
    range: number,
    private readonly seed: number,
  ) {
    const turn = seed * 2.39996;
    const wide = range * Math.sqrt((seed % 5) / 5 + 0.1);
    this.den = [home[0] + Math.sin(turn) * wide, home[1], home[2] + Math.cos(turn) * wide];
    this.spent = seed % 4;
  }

  reset(): void {
    this.seated = false;
    this.mood = 'lying';
    this.victim = null;
    this.clock = 0;
  }

  private leave(from: Vec3, seconds: number): void {
    if (this.mood === 'grating' || this.mood === 'circling') this.act = 'let_go';
    this.mood = 'leaving';
    this.victim = null;
    this.spent = seconds + (this.seed % 5);
    this.clock = 0;
    for (const k of [0, 1, 2] as const) this.from[k] = from[k];
  }

  update(sea: Sea, dt: number): void {
    const { rover, den, goal, seed } = this;
    const { position: p } = rover;
    const { around, visitor, lamps } = sea;
    this.act = null;
    if (!this.seated) {
      const bed = sea.floor(den[0], den[2]);
      if (bed === null) return;
      den[1] = bed + 0.22;
      rover.place(den);
      this.seated = true;
    }
    this.clock += dt;
    this.wait -= dt;
    this.spent = Math.max(0, this.spent - dt);
    // By day it only stirs where the day does not reach.
    const night = sea.dark > 0.35 || den[1] < -13;
    const hum = within(p, around.lures, 0, humming);
    const hull = hum ? null : this.loudest(around.hulls, p);
    const thing = hum ?? hull;
    const glare = lit(lamps, p);
    if (glare > GLARE && this.mood !== 'leaving' && this.mood !== 'lying') {
      const lamp = lamps.find(({ position }) => apart(position, p) < 60);
      this.leave(lamp?.position ?? visitor.position, 24);
    }
    if (within(p, around.giants, 3) && this.mood !== 'lying' && this.mood !== 'leaving')
      this.leave(p, 16);

    let glow = 0.1;
    switch (this.mood) {
      case 'lying':
        rover.swim(sea, dt, den, 0.9, 1.4);
        if (thing && night && this.spent <= 0) {
          this.mood = 'coming';
          this.wait = 0.8 * (seed % 3);
          this.bored = 0;
        }
        break;
      case 'coming':
      case 'circling': {
        if (!thing) {
          // It stops where it is and listens before it gives up.
          this.bored += dt;
          rover.swim(sea, dt, p, 0.4, 2);
          if (this.bored > 5) this.leave(p, 6);
          break;
        }
        this.bored = 0;
        const { position: h, reach } = thing;
        const far = apart(p, h);
        const near = far < reach + 5.5;
        if (near && this.mood === 'coming') {
          this.mood = 'circling';
          this.clock = 0;
          this.wait = 0;
        } else if (far > reach + 11) this.mood = 'coming';
        // The ticks come faster and faster until it settles.
        if (this.wait <= 0 && far < reach + 16) {
          this.act = 'tick';
          this.wait = near ? clamp(1.3 - this.clock * 0.18, 0.35) : 1.9;
        }
        const turn = seed * 2.1 + sea.time * 0.8;
        const wide = near ? reach + 2 - clamp(this.clock / WARNING) : reach;
        const speed = hull?.speed ?? 0;
        goal[0] = h[0] + Math.sin(turn) * wide + (hull?.velocity[0] ?? 0) * 0.8;
        goal[1] = h[1] - 1.4 + 0.5 * Math.sin(sea.time + seed);
        goal[2] = h[2] + Math.cos(turn) * wide + (hull?.velocity[2] ?? 0) * 0.8;
        rover.swim(sea, dt, goal, near ? speed + 2.6 : 3.6, 2, h);
        glow = near ? 0.4 + 0.5 * clamp(this.clock / WARNING) : 0.25;
        if (near && this.clock > WARNING && speed < FAST - 2) {
          this.mood = 'grating';
          this.clock = 0;
          this.wait = 0;
        }
        if (this.mood === 'coming' && this.clock > 40) this.leave(h, 10);
        break;
      }
      case 'grating': {
        // Quiet for a few seconds is enough. So is getting away from under it.
        this.bored = thing ? 0 : this.bored + dt;
        const held = hum ?? around.hulls.find(({ id }) => id === this.on) ?? hull;
        if (!held || this.bored > 3.5 || (hull && hull.speed > FAST) || this.clock > 45) {
          this.leave(held?.position ?? p, 30);
          break;
        }
        this.on = 'id' in held ? held.id : null;
        this.victim = this.on;
        const turn = seed * 2.39996;
        const wide = held.reach * 0.62;
        goal[0] = held.position[0] + Math.sin(turn) * wide;
        goal[1] = held.position[1] - 0.75;
        goal[2] = held.position[2] + Math.cos(turn) * wide;
        const follow = 'id' in held ? held.speed : 0;
        rover.swim(sea, dt, goal, follow + 3, 6, held.position);
        if (this.wait <= 0) {
          this.act = 'grate';
          this.wait = 1.7 + 0.3 * (seed % 3);
        }
        glow = 0.85 + 0.15 * Math.sin(sea.time * 13);
        break;
      }
      case 'leaving':
        if (this.clock < 3.5) {
          away(goal, p, this.from, 9);
          goal[1] = p[1] - 4;
          rover.swim(sea, dt, goal, 4.6, 3);
        } else {
          rover.swim(sea, dt, den, 2.2, 1.6);
          if (apart(p, den) < 0.8) this.mood = 'lying';
        }
        break;
    }
    if (this.mood !== 'grating') {
      this.victim = null;
      this.on = null;
      for (const one of around.hulls) rover.keepOff(one.position, one.reach + 0.4);
    }
    if (visitor.near && !visitor.craft) rover.keepOff(visitor.position, 1.6);
    this.glow += (glow - this.glow) * (1 - Math.exp(-4 * dt));
    rover.stroke(dt, 1.8, 3.8);
    if (this.mood === 'grating') rover.beat += dt * 9;
  }

  /** Whichever motor is loudest from here. */
  private loudest(hulls: readonly Hull[], p: Vec3): Hull | null {
    let best: Hull | null = null;
    let most = 0;
    for (const hull of hulls) {
      if (hull.noise < QUIET) continue;
      const heard = 1 - apart(hull.position, p) / (HEARS * Math.min(1, 0.25 + hull.noise));
      if (heard <= most) continue;
      most = heard;
      best = hull;
    }
    return best;
  }
}

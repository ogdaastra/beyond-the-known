import type { Vec3 } from '../contracts';
import { chance, flat, OVERHEAD, settle, Walker, type Land } from './land';
import { diversion } from './neighbours';
import type { Point } from './round';
import { clamp, lit } from './sea';
import { showing, Sightline, withdrawing, type Stage } from './vigil';

export type BulwarkMood =
  'grazing' | 'watching' | 'warning' | 'bluffing' | 'charging' | 'leaving' | 'kneeling';

/** It minds nothing further off than this. */
export const NOTICE = 19;
/** Metres round the middle of its own ground that it will not share. */
export const GROUND = 10;
/** From the first stamp to the bluff. */
export const WARNING = 5;
/** What is left of a warning after a bluff. There is one bluff, and then there is not. */
const AGAIN = 3.2;
const STAMPS = [0, 1.4, 2.6, 3.5, 4.2];
/** How far off a bluff ends. */
const SHORT = 3.4;
/** It is this wide, near enough. */
const GIRTH = 1.7;

/**
 * Grazes on one stretch of open ground. It lifts its head, turns its frill to whoever is there and
 * stamps. If they stay it runs at them and stops short, and only then does it mean it. Backing off
 * at any point is enough. So is getting out of its sight.
 */
export class Bulwark {
  readonly walker = new Walker();
  mood: BulwarkMood = 'grazing';
  notice = 0;
  /** 1 is head up, 0 level, and -1 is nose to the ground. */
  head = -1;
  /** 0 folded, and 1 spread. */
  frill = 0;
  /** How far it has sunk to its knees. */
  sunk = 0;
  /** How much of a stride it is making. */
  gait = 0;
  glow = 0.1;
  /** Set for one frame. */
  act: 'snort' | 'stamp' | 'rush' | 'halt' | 'shove' | null = null;
  /** It has seen somebody turn to go, or lost sight of them, and has stopped counting. */
  eased = false;
  /** Found level ground to stand on. */
  seated = false;
  private readonly sight = new Sightline();
  private clock = 0;
  private limit = WARNING;
  private spent = 0;
  private wait: number;
  private roll: number;
  private readonly goal: Point = [0, 0, 0];

  constructor(
    private readonly post: Vec3,
    private readonly range: number,
    seed: number,
  ) {
    this.roll = seed * 7.7;
    this.wait = 2 + 5 * chance(seed);
  }

  reset(): void {
    this.seated = false;
    this.mood = 'grazing';
    this.notice = this.spent = this.frill = 0;
    this.head = -1;
  }

  get stage(): Stage {
    if (this.mood === 'warning') return 'warning';
    if (this.mood === 'bluffing' || this.mood === 'charging') return 'charging';
    return this.mood === 'watching' ? 'wary' : 'none';
  }

  private next(): number {
    return chance((this.roll += 1.93));
  }

  update(land: Land, dt: number): void {
    const { walker, post, goal } = this;
    const { visitor, around } = land;
    const { position: p } = walker;
    this.act = null;
    this.eased = false;
    if (!this.seated) {
      const y = land.floor(post[0], post[2], post[1] + OVERHEAD);
      if (y === null) return;
      walker.place([post[0], y, post[2]], this.roll);
      this.seated = true;
    }
    const near = visitor.near && !visitor.craft;
    const far = near ? flat(p, visitor.position) : Infinity;
    const home = near ? flat(post, visitor.position) : Infinity;
    const reach = NOTICE * showing(visitor, lit(land.lamps, p) > 0.05);
    this.spent = Math.max(0, this.spent - dt);
    this.wait -= dt;
    this.clock += dt;
    const seen = far < reach && (far < 3 || this.sight.look(dt, () => around.sees(p)));
    const lure = diversion(p, around.lures);
    const aware = seen ? (0.3 + 0.9 * (1 - far / reach)) * (lure ? 0.3 : 1) : -0.2;
    this.notice = clamp(this.notice + aware * dt);
    // It sits out bad weather, and most of the night, with its head down and its back to it.
    const settled = around.storm > 0.6 || land.dark > 0.75;
    let head = -1;
    let frill = 0;
    let sunk = 0;
    let glow = 0.12 + 0.12 * land.dark;

    switch (this.mood) {
      case 'kneeling':
      case 'grazing': {
        if (this.notice > 0.3) {
          this.mood = 'watching';
          this.act = 'snort';
          break;
        }
        if (around.clap > 0.6) {
          // It only looks up for thunder. It has heard it before.
          this.wait = Math.max(this.wait, 2);
          head = 0.6;
        }
        this.mood = settled ? 'kneeling' : 'grazing';
        if (settled) {
          walker.halt(dt);
          sunk = 1;
          head = -0.35;
        } else if (lure) {
          walker.halt(dt);
          walker.face(lure.position, dt, 1.2);
          head = 0.4;
          frill = 0.15;
        } else if (this.wait > 0) {
          walker.halt(dt);
          // Head from side to side, one mouthful after another.
          walker.heading += 0.12 * Math.sin(land.time * 0.9 + this.roll) * dt;
          if (head === -1) head = -1 + 0.1 * Math.max(0, Math.sin(land.time * 3.1));
        } else {
          head = -0.5;
          if (flat(p, goal) < 0.6 || this.wait < -9 || !walker.walk(land, dt, goal, 0.7, 1.4))
            this.wander();
        }
        break;
      }
      case 'watching': {
        walker.halt(dt);
        walker.face(lure?.position ?? visitor.position, dt, 1.8);
        head = 0.8;
        frill = 0.3 + 0.3 * this.notice;
        glow = 0.4;
        const ground = this.spent > 0 ? 3.4 : GROUND;
        if (this.notice >= 1 && home < ground) {
          this.mood = 'warning';
          this.limit = WARNING;
          this.clock = 0;
          this.act = 'stamp';
        } else if (this.notice < 0.15) this.mood = 'grazing';
        break;
      }
      case 'warning': {
        walker.halt(dt);
        walker.face(visitor.position, dt, 3);
        head = 0.15 - 0.4 * Math.max(0, Math.sin(this.clock * 4.5));
        frill = 1;
        glow = 0.85 + 0.15 * Math.sin(this.clock * 9);
        this.eased = !seen || withdrawing(visitor, post);
        if (this.eased) {
          this.clock -= dt;
          frill = 0.65;
        } else
          for (const at of STAMPS) if (at > this.clock - dt && at <= this.clock) this.act = 'stamp';
        if (home > GROUND + 1.5 || !near || this.notice < 0.3) {
          this.mood = 'watching';
          this.notice = Math.min(this.notice, 0.6);
        } else if (this.clock >= this.limit) {
          // The first time is only to see what they do.
          this.mood = this.limit === WARNING ? 'bluffing' : 'charging';
          this.clock = 0;
          this.act = 'rush';
        }
        break;
      }
      case 'bluffing': {
        head = -0.15;
        frill = 1;
        glow = 1;
        const way = walker.walk(land, dt, visitor.position, 5.4, 6);
        if (far < SHORT || this.clock > 2.6 || !way || home > GROUND + 4) {
          this.act = 'halt';
          this.mood = 'warning';
          this.limit = AGAIN;
          this.clock = 0.2;
          walker.speed *= 0.2;
        }
        break;
      }
      case 'charging': {
        head = -0.3;
        frill = 0.7;
        glow = 1;
        const way = walker.walk(land, dt, visitor.position, 6.2, 3.4);
        if (far < GIRTH + 0.4) {
          this.act = 'shove';
          this.leave();
        } else if (this.clock > 2.8 || !way || home > GROUND + 6) this.leave();
        break;
      }
      case 'leaving': {
        head = 0.5;
        frill = 0.35;
        for (const k of [0, 2] as const) goal[k] = post[k];
        const way = walker.walk(land, dt, goal, 1.5, 2);
        if (!way || flat(p, goal) < 1.2 || this.clock > 16) this.mood = 'watching';
        break;
      }
    }
    this.head = settle(this.head, head, this.mood === 'warning' ? 7 : 2.4, dt);
    this.frill = settle(this.frill, frill, frill > this.frill ? 6 : 2, dt);
    this.sunk = settle(this.sunk, sunk, 0.9, dt);
    this.glow = settle(this.glow, glow, 4, dt);
    this.gait = settle(this.gait, clamp(walker.speed / 1.3), 6, dt);
    walker.beat += dt * (0.6 + 2.3 * walker.speed);
    walker.lie(land, 0.8);
  }

  private leave(): void {
    this.mood = 'leaving';
    this.clock = 0;
    this.spent = 26;
    this.notice = 0.2;
  }

  private wander(): void {
    const { goal, post, range } = this;
    const turn = this.next() * Math.PI * 2;
    const far = range * 0.7 * Math.sqrt(this.next());
    goal[0] = post[0] + Math.sin(turn) * far;
    goal[2] = post[2] + Math.cos(turn) * far;
    this.wait = 5 + 9 * this.next();
  }
}

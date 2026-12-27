import type { Vec3 } from '../contracts';
import { Bristle } from './ear';
import { diversion, within } from './neighbours';
import { apart, clamp, lit, rams, Rover, type Sea } from './sea';
import type { Point } from './round';
import { LOST, showing, Sightline, withdrawing, type Stage } from './vigil';

export type WardenMood = 'resting' | 'watching' | 'warning' | 'charging' | 'leaving';

/** It minds nothing further off than this. */
export const NOTICE = 14;
/** Come closer than this and stay, and it will do something about it. */
export const GROUND = 8.5;
/** From the first knock to the charge. Long enough to swim back out of its ground. */
export const WARNING = 4.2;
/** Seconds that it puts up with another animal on its ground, and that it leaves the next one alone. */
const BEARS = 3.6;
const REPEATS = 14;
const KNOCKS = [0, 1.1, 2.1, 2.9, 3.5];

/**
 * Lies on one patch of the bed and will not share it. It watches, then rises, spreads its crest
 * and knocks. Anybody who backs away is left alone. Anybody who stays is shoved out, once, and it
 * goes back to its place. Going slowly, unlit and without motors halves what it notices. Weed and
 * rock hide somebody from it, and something bright or humming left nearby takes its mind off them.
 * It minds other hunters just as much, and lies flat for anything it could not move.
 */
export class Warden {
  readonly rover = new Rover(0.5, 1.4, { girth: 0.9, fore: 1.4, aft: 2 });
  mood: WardenMood = 'resting';
  /** 0 folded, 1 spread. */
  crest = 0;
  /** How sure it is that somebody is there. */
  notice = 0;
  /** Set for one frame. */
  act: 'knock' | 'rush' | 'strike' | null = null;
  /** It has seen somebody turn to go, and has stopped counting. */
  eased = false;
  /** There is a cold layer between them. */
  cold = false;
  private readonly sight = new Sightline();
  private readonly bristle = new Bristle();
  private clock = 0;
  private spent = 0;
  private other = 0;
  private jolt = 0;
  /** Somebody small who has settled on its ground, or null. Said again in every frame. */
  trespass: Vec3 | null = null;
  /** Set for one frame, as it goes for another animal. */
  ousts = false;
  /** Seconds that it has put up with them, and that it still goes after them. */
  private bears = 0;
  private drive = 0;
  /** The ground it lies on has loaded. */
  seated = false;
  private readonly post: Point;
  private readonly goal: Point = [0, 0, 0];
  private readonly beyond: Point = [0, 0, 0];
  private readonly look: Point;

  constructor(at: Vec3, seed: number) {
    this.post = [...at];
    this.look = [at[0] + Math.sin(seed * 2), at[1], at[2] + Math.cos(seed * 2)];
  }

  /** The middle of its ground. */
  get home(): Vec3 {
    return this.post;
  }

  /** Metres at which this visitor is noticed, for how they are behaving. */
  static range(sea: Sea, at: Vec3, veil = 0): number {
    return NOTICE * showing(sea.visitor, lit(sea.lamps, at) > 0.05, veil);
  }

  /** It has only just thrown somebody out, and has nothing more to say. */
  get tired(): boolean {
    return this.mood === 'leaving' || (this.spent > 0 && this.mood !== 'warning');
  }

  /** What it makes of the explorer, in a word. */
  get stage(): Stage {
    if (this.mood === 'charging' || this.mood === 'warning') return this.mood;
    return this.mood === 'watching' && this.notice > 0.3 ? 'wary' : 'none';
  }

  update(sea: Sea, dt: number): void {
    const { rover, post, goal, look } = this;
    const { visitor, around } = sea;
    this.act = null;
    this.eased = this.ousts = false;
    const { trespass } = this;
    this.trespass = null;
    if (!this.seated) {
      const bed = sea.floor(post[0], post[2]);
      if (bed === null) return;
      post[1] = bed + 0.42;
      rover.place(post);
      this.seated = true;
    }
    const { position: p } = rover;
    const far = visitor.near ? apart(p, visitor.position) : Infinity;
    const home = visitor.near ? apart(post, visitor.position) : Infinity;
    const veil = visitor.near ? (around.veil?.(p) ?? 0) : 0;
    this.cold = veil > LOST;
    const range = Warden.range(sea, p, veil);
    this.spent = Math.max(0, this.spent - dt);
    // Whoever is right beside it is not hidden by anything.
    const seen = far < range && (far < 3 || this.sight.look(dt, () => around.sees(p)));
    const lure = diversion(p, around.lures);
    const aware = seen ? (0.35 + 1.1 * (1 - far / range)) * (lure ? 0.3 : 1) : -0.22;
    this.notice = clamp(this.notice + aware * dt);
    this.clock += dt;
    const told = this.bristle.hear(this.cold ? [] : around.whistles, dt, p, NOTICE);
    if (told && this.mood !== 'charging' && this.mood !== 'leaving') {
      this.notice = clamp(this.notice + told);
      if (told < 0 && this.mood === 'warning') this.clock = Math.max(0, this.clock - 1.4);
    }
    let crest = 0;
    if (within(p, around.giants, 8) && this.mood !== 'charging') {
      // Nothing it has would move that. It lies as flat as the rock until it has gone.
      this.mood = 'resting';
      this.notice = Math.min(this.notice, 0.25);
      rover.swim(sea, dt, post, 1.2, 1.6);
      this.crest += (0 - this.crest) * (1 - Math.exp(-5 * dt));
      rover.stroke(dt, 0.4, 3.2);
      return;
    }

    switch (this.mood) {
      case 'resting':
      case 'watching': {
        this.mood = this.notice > 0.3 ? 'watching' : 'resting';
        if (this.mood === 'watching')
          for (const k of [0, 1, 2] as const) look[k] = visitor.position[k];
        crest = this.mood === 'watching' ? 0.18 : 0;
        if (lure) for (const k of [0, 1, 2] as const) look[k] = lure.position[k];
        const rival = within(p, around.hunters, 2);
        if (rival) {
          // Another hunter gets the same knocks as anybody else.
          for (const k of [0, 1, 2] as const) look[k] = rival.position[k];
          crest = 0.8;
          this.other -= dt;
          if (this.other <= 0) {
            this.other = 1.8;
            this.act = 'knock';
          }
        }
        if (this.oust(sea, dt, rival?.position ?? trespass, home)) {
          crest = 0.7;
          break;
        }
        rover.swim(sea, dt, post, 1.2, 1.6, look);
        // Straight after a charge it only minds somebody right on top of it.
        const ground = this.spent > 0 ? 3.2 : GROUND;
        if (this.notice >= 1 && home < ground) {
          this.mood = 'warning';
          this.clock = 0;
          this.act = 'knock';
        }
        break;
      }
      case 'warning': {
        for (const k of [0, 1, 2] as const) look[k] = visitor.position[k];
        for (const k of [0, 1, 2] as const) goal[k] = post[k];
        goal[1] += 1.5;
        rover.swim(sea, dt, goal, 1.5, 2, look);
        crest = 1;
        // It stops counting for as long as somebody is on their way out, or out of its sight.
        this.eased = !seen || withdrawing(visitor, post);
        if (this.eased) {
          this.clock -= dt;
          crest = 0.6;
        } else
          for (const at of KNOCKS) if (at > this.clock - dt && at <= this.clock) this.act = 'knock';
        // Leaving is enough. It does not have to be fast.
        if (home > GROUND + 1.5 || !visitor.near || this.notice < 0.3) {
          this.mood = 'watching';
          this.notice = Math.min(this.notice, 0.6);
        } else if (this.clock >= WARNING) {
          this.mood = 'charging';
          this.clock = 0;
          this.act = 'rush';
          for (const k of [0, 1, 2] as const) goal[k] = visitor.position[k];
        }
        break;
      }
      case 'charging': {
        crest = 0.55;
        // It has picked its line. Someone who keeps moving can be missed.
        const lead = 1 - Math.exp(-1.1 * dt);
        for (const k of [0, 1, 2] as const) goal[k] += (visitor.position[k] - goal[k]) * lead;
        const dx = goal[0] - p[0];
        const dy = goal[1] - p[1];
        const dz = goal[2] - p[2];
        const length = Math.max(0.3, Math.hypot(dx, dy, dz));
        const past = 6 / length;
        const { beyond } = this;
        beyond[0] = p[0] + dx * past;
        beyond[1] = p[1] + dy * past;
        beyond[2] = p[2] + dz * past;
        rover.swim(sea, dt, beyond, 7.4, 4.5);
        if (far < (visitor.craft ? 3.8 : 2.7) || rams(sea, p, far)) {
          this.act = 'strike';
          this.leave();
        } else if (this.clock > 2.4 || home > GROUND + 7) this.leave();
        break;
      }
      case 'leaving': {
        // Up and over, so that it does not turn in anybody's face.
        for (const k of [0, 1, 2] as const) goal[k] = post[k];
        if (this.clock < 1.6) goal[1] = visitor.position[1] + 4;
        rover.swim(sea, dt, goal, 2.6, 2.4);
        if (apart(p, post) < 0.7 || this.clock > 14) this.mood = 'watching';
        break;
      }
    }
    if (visitor.near) rover.keepOff(visitor.position, visitor.craft ? 3.6 : 2.4);
    this.crest += (crest - this.crest) * (1 - Math.exp(-5 * dt));
    // At rest only the gills move.
    // It puts its whole back into a knock, and stands high for as long as it means to.
    this.jolt = this.act ? 1 : this.jolt * Math.exp(-5.5 * dt);
    rover.rise += 0.3 * this.crest - 0.75 * this.jolt;
    rover.stroke(dt, 0.8, 3.2);
  }

  /**
   * Other animals get the same warning, and then the same rush. It never goes far, and it stays
   * where it is while there is a visitor to think about. True while it is after them.
   */
  private oust(sea: Sea, dt: number, who: Vec3 | null, visitor: number): boolean {
    const { rover, post, goal } = this;
    const free = this.notice < 0.3 && visitor > GROUND + 6 && this.spent <= 0;
    this.drive = Math.max(0, this.drive - dt);
    if (this.drive <= 0 || !free) {
      this.drive = 0;
      const near = !!who && apart(who, post) < GROUND + 1;
      if ((near && free) || this.bears < 0) this.bears += dt;
      else this.bears = Math.max(0, this.bears - dt);
      if (!who || this.bears < BEARS) return false;
      this.bears = -REPEATS;
      this.drive = 1.7;
      this.ousts = true;
      for (const k of [0, 1, 2] as const) goal[k] = who[k];
    }
    if (apart(rover.position, post) > GROUND) {
      this.drive = 0;
      return false;
    }
    if (who) for (const k of [0, 1, 2] as const) goal[k] = who[k];
    rover.swim(sea, dt, goal, 6.4, 4);
    return true;
  }

  private leave(): void {
    this.mood = 'leaving';
    this.clock = 0;
    this.spent = 24;
    this.notice = 0.2;
  }
}

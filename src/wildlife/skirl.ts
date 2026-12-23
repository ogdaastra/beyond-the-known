import type { Vec3 } from '../contracts';
import { chance, flat, OVERHEAD, settle, standable, Walker, type Ground, type Land } from './land';
import { within } from './neighbours';
import type { Point } from './round';

/**
 * `watching` stands up to look. `flat` lies still under a shadow. `asking` is the boldest of them,
 * come to see who has sat down so quietly.
 */
export type SkirlMood =
  'below' | 'peeking' | 'feeding' | 'watching' | 'flat' | 'bolting' | 'asking';

/** How close somebody walking gently can come before they all run. */
export const SHY = 4.2;
/** Seconds of sitting still before one of them comes to look, and how near it comes. */
const PATIENCE = 4;
export const POLITE = 1.7;
const NOTICE = 17;

export interface Mouth {
  readonly at: Vec3;
  readonly turn: number;
}

/** One small runner. */
export class Skirl {
  readonly walker = new Walker();
  mood: SkirlMood = 'below';
  /** 0 is down the burrow, and 1 is out of it. */
  out = 0;
  /** 0 is flat on the ground, and 1 is up on its hind legs. */
  rise = 0.25;
  /** How much of a stride its legs are making. */
  gait = 0;
  wait: number;
  mouth: Mouth;
  private readonly goal: Point = [0, 0, 0];
  private roll: number;
  private stuck = 0;

  constructor(mouth: Mouth, seed: number) {
    this.mouth = mouth;
    this.roll = seed * 17.3;
    this.wait = 1 + 14 * this.next();
    this.walker.place(mouth.at, mouth.turn);
  }

  next(): number {
    return chance((this.roll += 1.37));
  }

  /** Down for a while. Whoever ran in from something stays down longer. */
  hide(seconds: number): void {
    this.mood = 'below';
    this.wait = seconds + 5 * this.next();
  }

  /** Down its burrow, as it was at the start. */
  reset(): void {
    this.mood = 'below';
    this.out = 0;
    this.gait = 0;
    this.wait = 1 + 14 * this.next();
    this.walker.place(this.mouth.at, this.mouth.turn);
  }

  bolt(mouths: readonly Mouth[], after = 0): void {
    if (this.mood === 'bolting' || this.mood === 'below') return;
    if (this.mood === 'peeking') {
      this.hide(7);
      return;
    }
    const { position } = this.walker;
    let least = Infinity;
    for (const mouth of mouths) {
      const far = flat(mouth.at, position);
      if (far >= least) continue;
      least = far;
      this.mouth = mouth;
    }
    this.mood = 'bolting';
    this.wait = after;
    this.stuck = 0;
  }

  update(land: Land, dt: number, middle: Vec3, radius: number, up: boolean): void {
    const { walker, goal } = this;
    const { position: p } = walker;
    this.wait -= dt;
    let rise = 0.25;
    let out = 1;
    switch (this.mood) {
      case 'below':
        out = 0;
        walker.halt(dt);
        if (this.out < 0.02) walker.place(this.mouth.at, this.mouth.turn);
        if (this.wait <= 0 && up) {
          this.mood = 'peeking';
          this.wait = 1.4 + 2.6 * this.next();
        }
        break;
      case 'peeking':
        // Head and shoulders, and a good look round.
        out = 0.55;
        rise = 0.85;
        walker.heading += Math.sin(land.time * 1.1 + this.roll) * 0.9 * dt;
        if (this.wait <= 0) this.wander(land, middle, radius);
        break;
      case 'feeding':
        if (land.pulse > 0.5) {
          // On the beat every one of them stops with its chin on the ground.
          walker.halt(dt);
          rise = 0;
          this.wait = Math.max(this.wait, 0.5);
        } else if (this.wait > 0) {
          walker.halt(dt);
          // Pecks at the crust between runs.
          rise = 0.12 + 0.12 * Math.sin(land.time * 9 + this.roll);
        } else if (flat(p, goal) < 0.12 || this.wait < -1.6 || !walker.walk(land, dt, goal, 1.5))
          this.wander(land, middle, radius);
        break;
      case 'watching':
        walker.halt(dt);
        walker.face(land.visitor.position, dt);
        rise = 1;
        if (this.wait <= 0) this.wander(land, middle, radius);
        break;
      case 'flat':
        walker.halt(dt);
        rise = 0;
        if (this.wait <= 0) {
          this.mood = 'watching';
          this.wait = 1.2 + this.next();
        }
        break;
      case 'asking': {
        const { position: v } = land.visitor;
        const far = flat(p, v);
        const near = POLITE / Math.max(0.01, far);
        goal[0] = v[0] + (p[0] - v[0]) * near;
        goal[2] = v[2] + (p[2] - v[2]) * near;
        // A few steps, a stop to look, and a few more.
        if (far > POLITE + 0.15 && (land.time * 0.55 + this.roll) % 1 < 0.45)
          walker.walk(land, dt, goal, 1.1);
        else {
          walker.halt(dt);
          walker.face(v, dt);
          rise = 1;
        }
        break;
      }
      case 'bolting':
        if (this.wait > 0) {
          rise = 1;
          walker.halt(dt);
          break;
        }
        rise = 0.15;
        this.stuck += dt;
        if (flat(p, this.mouth.at) < 0.3) this.hide(8);
        else if (!walker.walk(land, dt, this.mouth.at, 5.2, 16) || this.stuck > 7) {
          // No way there. It trusts its colour instead.
          this.mood = 'flat';
          this.wait = 4;
        }
        break;
    }
    this.rise = settle(this.rise, rise, rise > this.rise ? 7 : 11, dt);
    this.out = settle(this.out, out, out < this.out ? 12 : 4, dt);
    this.gait = settle(this.gait, Math.min(1, walker.speed / 0.9), 14, dt);
    walker.beat += dt * (3 + 13 * Math.min(2.6, walker.speed));
    walker.lie(land, 0.11, 0.95 * Math.max(0, this.rise - 0.25) * 1.33);
  }

  private wander(land: Land, [mx, , mz]: Vec3, radius: number): void {
    const { goal } = this;
    const { position: p, heading } = this.walker;
    this.mood = 'feeding';
    this.wait = 0.5 + 2.4 * this.next();
    for (let tries = 0; tries < 6; tries++) {
      const turn = heading + (this.next() - 0.5) * 3.4;
      const far = 0.5 + 1.3 * this.next();
      goal[0] = p[0] + Math.sin(turn) * far;
      goal[2] = p[2] + Math.cos(turn) * far;
      if (Math.hypot(goal[0] - mx, goal[2] - mz) > radius) continue;
      if (standable(land, goal[0], goal[2], p[1], far)) return;
    }
    // Back towards the middle.
    goal[0] = p[0] + (mx - p[0]) * 0.3;
    goal[2] = p[2] + (mz - p[2]) * 0.3;
  }
}

/**
 * Small runners that feed together round their burrows by day. Haste, noise or a shadow sends all
 * of them off at once, and so does thunder, somebody else's alarm, or a large animal's feet. Somebody who sits still for long enough is worth a closer look.
 */
export class Colony {
  readonly each: readonly Skirl[];
  readonly mouths: readonly Mouth[];
  readonly middle: Vec3;
  /** Set for one frame, when they give the alarm, or when one has come to look. */
  cry: 'alarm' | 'ask' | null = null;
  private quiet = 0;
  private asked = 0;
  private alarm = 0;

  constructor({ at: [x, high, z], radius, count }: Ground, seed: number, land: Land) {
    this.radius = radius;
    this.middle = [x, land.floor(x, z, high + OVERHEAD) ?? 0, z];
    const mouths: Mouth[] = [];
    const wanted = Math.max(2, Math.ceil(count / 2.5));
    for (let i = 0; i < wanted * 6 && mouths.length < wanted; i++) {
      const turn = i * 2.39996 + seed;
      const far = radius * 0.62 * Math.sqrt((i + 0.4) / (wanted * 1.6));
      const px = x + Math.sin(turn) * far;
      const pz = z + Math.cos(turn) * far;
      const y = land.floor(px, pz, high + OVERHEAD);
      if (y === null) continue;
      const level = [0, 1, 2, 3].every((n) =>
        standable(land, px + Math.sin(n * 1.571) * 0.5, pz + Math.cos(n * 1.571) * 0.5, y, 0.35),
      );
      if (level) mouths.push({ at: [px, y, pz], turn: turn * 3.1 });
    }
    this.mouths = mouths;
    this.each = mouths.length
      ? Array.from({ length: count }, (_, i) => {
          const mouth = mouths[i % mouths.length];
          if (!mouth) throw new Error('No burrow');
          return new Skirl(mouth, i + seed * 31);
        })
      : [];
  }

  private readonly radius: number;

  /** Forget what they were doing. The hour and the weather say what comes next. */
  reset(): void {
    for (const one of this.each) one.reset();
    this.quiet = 0;
    this.alarm = 0;
  }

  update(land: Land, dt: number): void {
    const { visitor } = land;
    this.cry = null;
    this.alarm = Math.max(0, this.alarm - dt);
    const up = land.dark < 0.55 && land.wet < 0.1 && land.gale < 0.8;
    const far = visitor.near ? flat(visitor.position, this.middle) : Infinity;
    const calm = visitor.speed < 0.4 && visitor.noise < 0.1 && !visitor.craft;
    this.quiet = calm && far < this.radius + 9 ? this.quiet + dt : 0;
    const shy =
      (this.quiet > 1.5 ? 1.2 : SHY + 1.7 * Math.min(5, Math.max(0, visitor.speed - 0.6))) +
      (visitor.craft ? 3 : 0) +
      14 * visitor.noise;

    const { alarms, giants, clap } = land.around;
    const large = within(this.middle, giants, this.radius - 1);
    let scared = !up || clap > 0.5 || within(this.middle, alarms) !== null || large !== null;
    let nearest: Skirl | null = null;
    let least = NOTICE;
    if (visitor.near)
      for (const one of this.each) {
        if (one.mood === 'below' || one.mood === 'bolting') continue;
        const off = flat(visitor.position, one.walker.position);
        // The bold one keeps its nerve until somebody moves.
        if (off < (one.mood === 'asking' ? 0.9 + (calm ? 0 : 3) : shy)) scared = true;
        else if (off < shy * 1.7 && !calm && one.mood === 'feeding') {
          one.mood = 'watching';
          one.wait = 1.5 + 2.5 * one.next();
        }
        if (off < least && one.mood !== 'peeking') {
          least = off;
          nearest = one;
        }
      }
    if (scared) {
      let ran = 0;
      for (const one of this.each) {
        const awake = one.mood !== 'below' && one.mood !== 'bolting';
        if (!awake) continue;
        ran++;
        // The word goes round: whoever is nearest runs first.
        const from = large?.position ?? visitor.position;
        const after = up ? Math.min(1.2, flat(from, one.walker.position) * 0.035) : 6 * one.next();
        one.bolt(this.mouths, after);
      }
      if (up && ran > 1 && this.alarm <= 0) {
        this.cry = 'alarm';
        this.alarm = 10;
      }
      this.quiet = 0;
    } else {
      for (const one of this.each)
        if (one.mood === 'feeding' || one.mood === 'watching')
          for (const wing of land.overhead)
            if (flat(wing, one.walker.position) < 9) {
              one.mood = 'flat';
              one.wait = 2 + 1.6 * one.next();
            }
      if (this.quiet > PATIENCE && nearest && !this.each.some(({ mood }) => mood === 'asking')) {
        nearest.mood = 'asking';
        this.asked = 0;
      }
      for (const one of this.each) {
        if (one.mood !== 'asking') continue;
        if (this.quiet <= 0) {
          one.mood = 'watching';
          one.wait = 1;
        } else if (!this.asked && flat(one.walker.position, visitor.position) < POLITE + 0.6) {
          this.asked = 1;
          this.cry = 'ask';
        }
      }
    }
    for (const one of this.each) one.update(land, dt, this.middle, this.radius, up && !scared);
  }
}

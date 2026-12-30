import type { Vec3 } from '../contracts';
import { Ear, IN_AIR } from './ear';
import { chance, flat, OVERHEAD, settle, standable, Walker, type Ground, type Land } from './land';
import { within } from './neighbours';
import type { Point } from './round';
import { uneven } from '../core/uneven';

/**
 * `watching` stands up to look. `flat` lies still under a shadow. `asking` is the boldest of them,
 * come to see who has sat down so quietly. Before a storm some of them are `trekking` to a place
 * with rock overhead, are `huddled` there until it is over, and then `returning`.
 */
export type SkirlMood =
  | 'below'
  | 'peeking'
  | 'feeding'
  | 'watching'
  | 'flat'
  | 'bolting'
  | 'asking'
  | 'trekking'
  | 'huddled'
  | 'returning';

/** How close somebody walking gently can come before they all run. */
export const SHY = 4.2;
/** Seconds of sitting still before one of them comes to look, and how near it comes. */
const PATIENCE = 4;
export const POLITE = 1.7;
const NOTICE = 17;
/** Metres from which they hear a whistle, and seconds that a low one is worth to somebody who sits still. */
const HEARS = 38;
const SOOTHES = 2.5;
/** How many of them would rather sit a storm out under rock, and seconds between one and the next. */
const GOERS = 5;
const FILE = 0.55;
/** Metres a second there, and on the way home again, when there is no hurry. */
const TREK = 2.7;
const STROLL = 1.5;
/** So many seconds in every so many, they stop to see who is coming along. */
const HALTS = 1.1;
const EVERY = 7;
/** Longer than this without being looked at, and they are wherever the weather would have them. */
const UNSEEN = 20;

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
  wait: number;
  mouth: Mouth;
  private readonly goal: Point = [0, 0, 0];
  private roll: number;
  private stuck = 0;
  /** The corner that it makes for on its way to shelter, or back. */
  private leg = 0;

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
    this.wait = 1 + 14 * this.next();
    this.walker.place(this.mouth.at, this.mouth.turn);
  }

  /** It has left home because of a storm. */
  get away(): boolean {
    return this.mood === 'trekking' || this.mood === 'huddled' || this.mood === 'returning';
  }

  /** Off to shelter, `after` so many seconds. */
  trek(after: number): void {
    this.mood = 'trekking';
    this.wait = after;
    this.leg = 1;
    this.stuck = 0;
  }

  /** It has been there for a while. */
  shelter(at: Vec3, turn: number): void {
    this.mood = 'huddled';
    this.out = 1;
    this.wait = 0;
    this.walker.place(at, turn);
  }

  /** Home again, `after` so many seconds. */
  goHome(way: readonly Vec3[], after: number): void {
    // It turns back at the corner it has just passed, or sets out from the far end.
    this.leg = this.mood === 'trekking' ? this.leg - 1 : way.length - 2;
    this.mood = 'returning';
    this.wait = after;
    this.stuck = 0;
  }

  /** One frame of the way. True once it has arrived. */
  private follow(land: Land, dt: number, way: readonly Vec3[], seat: Vec3, pace: number): boolean {
    const { walker, goal } = this;
    const { position: p } = walker;
    const back = this.mood === 'returning';
    const last = back ? this.leg <= 0 : this.leg >= way.length - 1;
    const to = last && !back ? seat : way[this.leg];
    if (!to) return true;
    for (const k of [0, 1, 2] as const) goal[k] = to[k];
    const far = flat(p, goal);
    if (far < (last ? (back ? 3 : 0.25) : 0.8)) {
      this.stuck = 0;
      if (last) return true;
      this.leg += back ? -1 : 1;
      this.wait = 0;
      return false;
    }
    this.stuck = walker.walk(land, dt, goal, pace, 14) && walker.speed > 0.3 ? 0 : this.stuck + dt;
    // The others may be sitting where it cannot get past. Next to them will do.
    if (last && far < 2 && this.wait < -7) return true;
    // Something new is in the way. The next corner may be reached round the other side of it.
    if (this.stuck > 5 && !last) {
      this.stuck = 0;
      this.leg += back ? -1 : 1;
    }
    return this.stuck > 8;
  }

  bolt(mouths: readonly Mouth[], after = 0): void {
    if (this.mood === 'bolting' || this.mood === 'below' || this.away) return;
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

  /** `way` leads to shelter, and `seat` is its own place there. */
  update(
    land: Land,
    dt: number,
    middle: Vec3,
    radius: number,
    up: boolean,
    way: readonly Vec3[] = [],
    seat: Vec3 = middle,
  ): void {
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
        walker.heading += uneven(land.time * 1.1 + this.roll) * 0.9 * dt;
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
      case 'trekking': {
        const beat = (((this.roll + land.time) % EVERY) + EVERY) % EVERY;
        const { visitor } = land;
        const near = visitor.near && flat(p, visitor.position) < 5;
        if (this.wait > 0) {
          rise = 1;
          walker.halt(dt);
        } else if (beat < HALTS && !near && land.omen < 1) {
          // Up on its hind legs. Is everybody coming?
          rise = 1;
          walker.halt(dt);
          if (visitor.near) walker.face(visitor.position, dt);
        } else {
          rise = 0.15;
          if (this.follow(land, dt, way, seat, near ? TREK + 0.8 : TREK)) this.mood = 'huddled';
        }
        break;
      }
      case 'huddled': {
        const { visitor, around } = land;
        const off = visitor.near ? flat(p, visitor.position) : Infinity;
        // There is nowhere to run to, so it makes itself small.
        const small = around.clap > 0.15 || (off < 4 && visitor.speed > 2.5);
        const looks = uneven(land.time * 0.5 + this.roll) > 0.75;
        walker.halt(dt);
        if (off < 7) walker.face(visitor.position, dt, 2);
        rise = small ? 0 : looks ? 0.7 : 0.1 + 0.05 * Math.sin(land.time * 23 + this.roll);
        break;
      }
      case 'returning':
        if (this.wait > 0) {
          rise = 0.9;
          walker.halt(dt);
        } else if (this.follow(land, dt, way, seat, STROLL)) this.wander(land, middle, radius);
        break;
    }
    this.rise = settle(this.rise, rise, rise > this.rise ? 7 : 11, dt);
    this.out = settle(this.out, out, out < this.out ? 12 : 4, dt);
    walker.step(dt, 0.085, 1.5, 0.32);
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
 * of them off at once, and so does thunder, somebody else's alarm, or a large animal's feet. Somebody
 * who sits still for long enough is worth a closer look. They do not mind rain. Before a storm some
 * go down their burrows, and some run in a line to the nearest rock that keeps it off.
 */
export class Colony {
  readonly each: readonly Skirl[];
  readonly mouths: readonly Mouth[];
  readonly middle: Vec3;
  /** Set for one frame, when they give the alarm, or when one has come to look. */
  cry: 'alarm' | 'ask' | null = null;
  private readonly ear = new Ear(0.35, IN_AIR);
  /** Seconds for which they put up with somebody who walks as well. */
  private trust = 0;
  private quiet = 0;
  private asked = 0;
  private alarm = 0;
  /** Where each of those that leave sits out a storm. */
  private readonly seats: Vec3[] = [];
  /** They have been told of the storm. */
  private warned = false;
  private last = -Infinity;

  constructor(
    { at: [x, high, z], radius, count }: Ground,
    seed: number,
    land: Land,
    private readonly way: readonly Vec3[] = [],
  ) {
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

  /** The shelter that they go to, or null if they have none. */
  get haven(): Vec3 | null {
    return this.way.at(-1) ?? null;
  }

  /** Side by side, with room for one more. */
  private seat(land: Land, i: number): Vec3 {
    const known = this.seats[i];
    if (known) return known;
    const { haven, middle } = this;
    if (!haven) return middle;
    const [a, far] = [i * 2.39996, 0.42 * Math.sqrt(i)];
    const [x, z] = [haven[0] + Math.sin(a) * far, haven[2] + Math.cos(a) * far];
    const y = land.floor(x, z, haven[1] + OVERHEAD);
    if (y === null) return haven;
    const seat: Vec3 = standable(land, x, z, haven[1], Math.max(0.3, far)) ? [x, y, z] : haven;
    this.seats[i] = seat;
    return seat;
  }

  /** What a storm has them do, from the lull before it until it is over. */
  private weather(land: Land, up: boolean): void {
    const { each, way } = this;
    const unseen = Math.abs(land.time - this.last) > UNSEEN;
    this.last = land.time;
    const goers = way.length ? each.slice(0, GOERS) : [];
    const storm = land.omen > 0.04;
    if (unseen) {
      // Nobody saw them go, or come back.
      for (const one of each) if (one.away) one.reset();
      this.warned = false;
      if (land.omen > 0.9 && land.dark < 0.55) {
        this.warned = true;
        each.forEach((one, i) => {
          if (i < goers.length) one.shelter(this.seat(land, i), i * 1.9);
          else one.reset();
        });
      }
    }
    if (storm && !this.warned) {
      this.warned = true;
      // The first thunder has sent most of them down by now. By day they come up again for this.
      if (land.dark < 0.55)
        goers.forEach((one, i) => {
          one.trek(1.5 + FILE * i);
        });
      if (up && goers.length) {
        this.cry = 'alarm';
        this.alarm = 10;
      }
    } else if (!storm && this.warned) {
      this.warned = false;
      goers.forEach((one, i) => {
        if (one.away) one.goHome(way, 4 + FILE * i + 5 * one.next());
      });
    }
  }

  /** Forget what they were doing. The hour and the weather say what comes next. */
  reset(): void {
    for (const one of this.each) one.reset();
    this.quiet = 0;
    this.alarm = 0;
    this.last = -Infinity;
  }

  /** Everybody who is up stands up and asks who that was. A low one is as good as sitting still. */
  private heed({ visitor, around }: Land, dt: number, far: number): void {
    this.trust = Math.max(0, this.trust - dt);
    const call = this.ear.hear(around.whistles, dt, this.middle, HEARS);
    if (!call || !visitor.near) return;
    if (call === 'falling') {
      if (far < this.radius + 9) this.quiet += SOOTHES;
      this.trust = 9;
      return;
    }
    // That one is an alarm like any other, and they have it already.
    if (call === 'thrice') return;
    if (call === 'long-short') {
      for (const one of this.each) one.bolt(this.mouths, 1.6 * one.next());
      return;
    }
    if (call === 'short-long' && far < this.radius + 9) {
      // One of them comes to ask, as long as nobody moves.
      this.trust = 9;
      this.quiet = Math.max(this.quiet, PATIENCE + 0.1);
    }
    let up = false;
    for (const one of this.each) {
      if (one.mood === 'below' && one.wait > 0.6) one.wait = 0.2 + 1.5 * one.next();
      if (one.mood !== 'feeding' && one.mood !== 'watching' && one.mood !== 'peeking') continue;
      if (one.mood !== 'peeking') one.mood = 'watching';
      one.wait = 2.4 + 2 * one.next();
      up = true;
    }
    if (up) this.cry = 'ask';
  }

  update(land: Land, dt: number): void {
    const { visitor } = land;
    this.cry = null;
    this.alarm = Math.max(0, this.alarm - dt);
    // Ordinary rain is nothing to them.
    const up = land.dark < 0.55 && land.wet < 0.75 && land.gale < 0.85 && land.omen < 0.25;
    this.weather(land, up);
    const far = visitor.near ? flat(visitor.position, this.middle) : Infinity;
    const calm = visitor.speed < 0.4 && visitor.noise < 0.1 && !visitor.craft;
    this.quiet = calm && far < this.radius + 9 ? this.quiet + dt : 0;
    this.heed(land, dt, far);
    const shy =
      (this.quiet > 1.5 || this.trust
        ? 1.2
        : SHY + 1.7 * Math.min(5, Math.max(0, visitor.speed - 0.6))) +
      (visitor.craft ? 3 : 0) +
      14 * visitor.noise;

    const { alarms, giants, clap } = land.around;
    const large = within(this.middle, giants, this.radius - 1);
    let scared = !up || clap > 0.5 || within(this.middle, alarms) !== null || large !== null;
    let nearest: Skirl | null = null;
    let least = NOTICE;
    if (visitor.near)
      for (const one of this.each) {
        if (one.mood === 'below' || one.mood === 'bolting' || one.away) continue;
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
        const awake = one.mood !== 'below' && one.mood !== 'bolting' && !one.away;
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
    this.each.forEach((one, i) => {
      const seat = one.mood === 'trekking' ? this.seat(land, i) : this.middle;
      one.update(land, dt, this.middle, this.radius, up && !scared, this.way, seat);
    });
  }
}

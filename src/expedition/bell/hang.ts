import type { Vec3 } from '../../contracts';

/**
 * A glass ball on the end of a very long cable. All that whoever sits in it can do is ask the winch
 * for more of it or less, and throw their weight about. This is only how it hangs and swings, and
 * what happens to it when something takes hold of it or the cable goes.
 */

const { abs, exp, hypot, max, min, PI, sign, sin } = Math;
const clamp = (x: number, low = 0, high = 1) => max(low, min(high, x));

/** Metres from the middle of the ball to the outside of its glass. */
export const BALL = 1.34;
/** Metres a second that the winch pays out and hauls in once it is running free. */
const [DOWN, UP] = [6.4, 7.6];
/** The same for the first metres, so that nobody is dropped into the sea. */
const GENTLE = 1.1;
/** Metres of water over which the drum is let run. */
const FREE = 26;
/** Seconds until the drum has got up to speed, and until it stands. */
const [WINDS, STOPS] = [2.8, 1.1];
/** Metres that somebody can swing it by, to any side. */
export const SWAY = 6.2;
/** How hard they can throw themselves to a side, in metres a second each second. */
const LEAN = 1.15;
/** Turns in the pendulum: the more cable, the slower it is, and past this it gets no slower. */
const SLOWEST = 0.42;
const DRAG = 0.34;
/** With the cable gone, and with the lead gone as well. */
const [SINKS, RISES] = [2.6, 8.2];
/** Strands in the cable, and seconds that each of them holds while two pull at it. */
export const STRANDS = 3;
const HOLDS = 6.5;

/** What has hold of it: where it wants it, and how fast it goes there. */
export interface Hold {
  readonly to: Vec3;
  /** Metres a second. */
  readonly pace: number;
}
/** What the ball needs to know about the rock. Metres of room from a point along a way. */
export type Room = (from: Vec3, way: Vec3, metres: number) => number;

export class Hang {
  /** Metres of cable, from the level at which it is climbed into. */
  out = 0;
  /** Metres a second, down above zero. */
  speed = 0;
  /** What the winch has been asked for: -1 hauls, 1 lowers. */
  lever: -1 | 0 | 1 = 0;
  readonly at: [number, number, number];
  private readonly off: [number, number] = [0, 0];
  private readonly drift: [number, number] = [0, 0];
  /** How far it leans, in radians, to +X and to +Z. */
  readonly tilt: [number, number] = [0, 0];
  /** Strands that are left, and how far through the next of them has gone, from 0 to 1. */
  strands = STRANDS;
  fray = 0;
  /** The lead under it has been let go. */
  light = false;
  hold: Hold | null = null;
  /** How hard the cable is pulled at, as tonnes on its gauge. Mostly that is only the ball. */
  pull = 0.4;
  /** Set for one step: it hit rock this hard, came to the end of the cable, or a strand went. */
  bump = 0;
  snapped = false;
  arrived: 'top' | 'end' | 'bed' | null = null;
  private jerk = 0;
  private turn = 0;
  private stood: Hang['arrived'] = 'top';

  constructor(
    /** Where it hangs when it is climbed into, and the metres of cable on the drum. */
    readonly top: Vec3,
    readonly cable: number,
    private readonly room: Room = (_, __, metres) => metres,
  ) {
    this.at = [...top];
  }

  get loose(): boolean {
    return this.strands <= 0;
  }
  /** Back under the float, with nobody's marks on it. */
  reset(): void {
    this.out = this.speed = this.lever = this.fray = this.jerk = 0;
    this.off.fill(0);
    this.drift.fill(0);
    this.tilt.fill(0);
    this.strands = STRANDS;
    this.light = false;
    this.hold = null;
    this.pull = 0.4;
    this.stood = 'top';
    this.at.splice(0, 3, ...this.top);
  }
  /** Something bumps it or lets it go. Metres a second. */
  knock([x, y, z]: Vec3): void {
    this.drift[0] += x;
    this.drift[1] += z;
    this.jerk += y;
  }

  /**
   * `lean` is where whoever sits in it throws their weight, over the ground, and `heave` how far the
   * float has gone up with the sea.
   */
  step(dt: number, lean: readonly [x: number, z: number], heave = 0): void {
    this.bump = 0;
    this.snapped = false;
    this.arrived = null;
    this.turn += dt;
    if (this.loose) this.fall(dt);
    else this.wind(dt);
    this.swing(dt, lean);
    const [x, y, z] = this.top;
    // So much cable gives a little, and takes the edge off the swell.
    const lift = heave * (0.25 + 0.75 * exp(-this.out / 60));
    this.at[0] = x + this.off[0];
    this.at[1] = y - this.out + (this.loose ? 0 : lift);
    this.at[2] = z + this.off[1];
  }

  private wind(dt: number): void {
    const { hold, lever } = this;
    const near = clamp(this.out / FREE);
    const pace = (free: number) => GENTLE + (free - GENTLE) * near;
    let wanted = lever > 0 ? pace(DOWN) : lever < 0 ? -pace(UP) : 0;
    let load = 0.4 + 0.0011 * this.out;
    if (hold) {
      // The brake slips long before the cable goes, unless the winch pulls the other way.
      wanted = max(0, this.carried(hold));
      load += lever < 0 ? 4.1 : 2.3 + 0.35 * sin(this.turn * 2.3);
      if (lever < 0) {
        wanted *= 0.35;
        this.fray += dt / HOLDS;
        if (this.fray >= 1) {
          this.fray = 0;
          this.strands--;
          this.snapped = true;
        }
      }
    }
    // A cable that has lost strands is not to be hurried.
    else if (this.strands < STRANDS && lever < 0) wanted *= 0.55 + 0.15 * this.strands;
    const quick = hold ? 0.9 : wanted === 0 ? STOPS : WINDS;
    this.speed += (wanted - this.speed) * (1 - exp((-dt * 2.2) / quick));
    this.speed += this.jerk;
    this.jerk = 0;
    if (abs(this.speed) < 0.02 && wanted === 0) this.speed = 0;
    const end = hold ? Infinity : this.cable;
    let next = this.out + this.speed * dt;
    if (this.speed > 0) next = min(next, this.floor(next));
    else if (this.speed < 0) next = max(next, this.roof(next));
    // What has been pulled off the drum past its end is out until somebody hauls it in.
    if (next > end && this.speed > 0) next = max(this.out, end);
    if (next < 0) next = 0;
    const now = next <= 0 ? 'top' : !hold && this.speed >= 0 && next >= end - 0.01 ? 'end' : null;
    if (now) {
      if (now !== this.stood) this.arrived = now;
      this.speed = 0;
      if (now === 'top' ? lever < 0 : lever > 0) this.lever = 0;
    }
    if (now) this.stood = now;
    else if (next > 1 && next < end - 1 && this.stood !== 'bed') this.stood = null;
    this.out = next;
    this.pull += (load + 0.06 * abs(this.speed - wanted) - this.pull) * (1 - exp(-5 * dt));
  }

  /** The least of what it was told and what the rock under it leaves. */
  private floor(next: number): number {
    const step = next - this.out;
    const clear = this.room(this.at, [0, -1, 0], BALL + step + 0.3) - BALL;
    if (clear >= step) {
      this.stood = null;
      return next;
    }
    if (this.speed > 0.8) this.bump = max(this.bump, clamp(this.speed / 5));
    this.speed = 0;
    if (this.stood !== 'bed') this.arrived = 'bed';
    this.stood = 'bed';
    if (this.lever > 0) this.lever = 0;
    return this.out + max(0, clear);
  }

  /** Rock over it, for one that has been taken aside to where some of it hangs out. */
  private roof(next: number): number {
    const step = this.out - next;
    if (this.stood === 'bed') this.stood = null;
    if (this.out < 60) return next;
    const clear = this.room(this.at, [0, 1, 0], BALL + step + 0.4) - BALL;
    if (clear >= step) return next;
    if (this.speed < -0.8) this.bump = max(this.bump, clamp(-this.speed / 5));
    this.speed = 0;
    return this.out - max(0, clear);
  }

  /** Metres a second, down, at which whatever has it brings it to where it wants it. */
  private carried({ to, pace }: Hold): number {
    const deeper = this.top[1] - this.out - to[1];
    return abs(deeper) > 0.4 ? sign(deeper) * min(pace, 0.6 + abs(deeper)) : 0;
  }

  private fall(dt: number): void {
    const { hold } = this;
    const wanted = hold ? this.carried(hold) : this.light ? -RISES : SINKS;
    this.speed += (wanted - this.speed) * (1 - exp(-(hold ? 2.4 : 0.8) * dt));
    let next = this.out + this.speed * dt;
    if (this.speed > 0) next = this.floor(next);
    else next = this.roof(next);
    if (next <= 0) {
      next = 0;
      if (this.stood !== 'top') this.arrived = 'top';
      this.stood = 'top';
      this.speed = 0;
    }
    this.out = next;
    this.pull += (0 - this.pull) * (1 - exp(-6 * dt));
  }

  private swing(dt: number, [lx, lz]: readonly [number, number]): void {
    const { off, drift, hold, tilt } = this;
    // On a short cable it hardly moves, and in the well under the float not at all.
    const free = clamp((this.out - 3) / 9);
    const rate = max(SLOWEST, (9.8 / max(1, this.out)) ** 0.5);
    const force = [lx * LEAN, lz * LEAN] as [number, number];
    if (hold) {
      const [x, , z] = this.top;
      force[0] = 1.5 * (hold.to[0] - x - off[0]);
      force[1] = 1.5 * (hold.to[2] - z - off[1]);
    }
    for (const i of [0, 1] as const) {
      // With no cable left, only the water that rises in the middle of the crack brings it back.
      const back = hold ? 0 : (this.loose ? 0.05 : rate * rate) * off[i];
      const slows = hold ? 1.9 : DRAG + (this.loose ? 0.4 : 0);
      const push = (force[i] - back) * free - slows * drift[i];
      drift[i] += push * dt;
      tilt[i] += (clamp(0.05 * (force[i] - back), -0.16, 0.16) - tilt[i]) * (1 - exp(-3 * dt));
    }
    const going = hypot(...drift);
    if (going > 1e-3) {
      const way: Vec3 = [drift[0] / going, 0, drift[1] / going];
      const clear = this.room(this.at, way, BALL + going * dt + 0.25) - BALL;
      if (clear < going * dt) {
        if (going > 0.25) this.bump = max(this.bump, clamp(going / 2.2));
        // Off the wall again, with less than it came with.
        drift[0] *= -0.35;
        drift[1] *= -0.35;
      }
    }
    for (const i of [0, 1] as const)
      off[i] = off[i] * (free < 1 ? exp(-2 * (1 - free) * dt) : 1) + drift[i] * dt;
    const wide = hypot(...off);
    const most = SWAY + (hold ? 4 : 0);
    if (wide > most)
      for (const i of [0, 1] as const) off[i] *= 1 - (1 - most / wide) * min(1, 3 * dt);
  }
}

/** How far a needle that goes three quarters of the way round stands, in radians, from 0 to 1. */
export const needle = (share: number): number => PI * 1.5 * (0.5 - clamp(share));

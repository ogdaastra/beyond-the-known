import type { Vec3 } from '../contracts';
import { chance, flat, settle, veer, type Land } from './land';
import { Manners } from './manners';
import { within } from './neighbours';
import type { Point, Round } from './round';
import { lit, Swing } from './sea';

/** Which way the first of three legs points, in radians from its nose. */
export const HIP = 0.35;

export type StiltMood = 'asleep' | 'walking' | 'probing' | 'wary' | 'hurrying';

export const LEGS = 3;
/** Where its feet want to be, in metres from under its middle. */
const SPLAY = 0.62;
const TALL: Readonly<Record<StiltMood, number>> = {
  asleep: 0.5,
  walking: 1.4,
  probing: 0.86,
  wary: 1.62,
  hurrying: 1.45,
};
const PACE: Readonly<Record<StiltMood, number>> = {
  asleep: 0,
  walking: 0.75,
  probing: 0,
  wary: 0,
  hurrying: 2.1,
};
/** Seen from this far off, and too near at this. */
const WARY = 10;
export const CROWDED = 4.2;

export interface Foot {
  readonly at: Point;
  readonly from: Point;
  readonly to: Point;
  /** 1 once it stands. */
  step: number;
  /** How far it is off the ground, in metres. */
  lift: number;
}

export interface Tread {
  readonly at: Vec3;
  readonly heading: number;
}

/**
 * Stands on three legs. It sleeps folded on the sea bed by day, and walks a round of the shallows
 * and the beach from dusk until dawn. Feet stay where they are put until the next step. It walks
 * out of a beam that is held on it, folds down low for thunder, and hurries home before a storm.
 */
export class Stilt {
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  readonly roll = 0;
  beat = 0;
  mood: StiltMood = 'asleep';
  readonly feet: readonly Foot[] = Array.from({ length: LEGS }, () => ({
    at: [0, 0, 0],
    from: [0, 0, 0],
    to: [0, 0, 0],
    step: 1,
    lift: 0,
  }));
  /** Feet that came down this frame. */
  readonly treads: Tread[] = [];
  /** Set for one frame, when it starts out. */
  call = false;
  /** Set for one frame, when something sends it off in a hurry. */
  fled = false;
  /** 1 while its feelers are down in the sand. */
  probe = 0;
  /** Brightness of the lamps round its rim. */
  glow = 0;
  readonly manners = new Manners(0.8, 70);
  /** Seconds for which it still wonders who has whistled. */
  private asks = 0;
  private along: number;
  private heading = 0;
  private readonly swing = new Swing();
  private height = TALL.asleep;
  private pace = 0;
  private way = 1;
  private wait = 4;
  /** Seconds left of keeping low. */
  private low = 0;
  /** Seconds that a lamp has been held on it. */
  private glare = 0;
  private placed = false;
  /** Metres that its body goes aside, and down, for a foot that is in the air. */
  private readonly weight: [x: number, z: number] = [0, 0];
  private dip = 0;
  private readonly here: Point = [0, 0, 0];
  private readonly ahead: Point = [0, 0, 0];

  constructor(
    private readonly round: Round,
    private readonly index: number,
  ) {
    this.along = this.den;
  }

  /** Forget where it had got to. It belongs wherever the hour says. */
  reset(): void {
    this.placed = false;
    this.mood = 'asleep';
    this.height = TALL.asleep;
    this.along = this.den;
    this.pace = 0;
    this.wait = 4;
    for (const foot of this.feet) {
      foot.step = 1;
      foot.lift = 0;
    }
  }

  /** Metres along the round where it spends the day. */
  private get den(): number {
    return this.index * 5.5;
  }

  /** Where the round is at `s`, a little to one side for each of them. */
  private course(s: number, out: Point): Point {
    this.round.sample(s + 0.6, this.ahead);
    this.round.sample(s, out);
    const dx = this.ahead[0] - out[0];
    const dz = this.ahead[2] - out[2];
    const long = Math.max(1e-3, Math.hypot(dx, dz));
    const side = (this.index - 1) * 0.8 + 0.35 * Math.sin(s * 0.21 + this.index * 2);
    out[0] += (dz / long) * side;
    out[2] -= (dx / long) * side;
    return out;
  }

  update(land: Land, dt: number): void {
    const { here, position: p, round } = this;
    this.treads.length = 0;
    this.call = false;
    this.fled = false;
    this.course(this.along, here);
    const bed = land.floor(here[0], here[2]);
    if (bed === null) return;
    if (!this.placed) {
      this.placed = true;
      // A night that is already under way finds it somewhere on its round.
      if (land.dark > 0.6 && land.omen <= 0) {
        this.height = TALL.walking;
        this.along = this.den + round.length * (0.25 + 0.5 * chance(this.index + 3));
        this.mood = 'walking';
        this.course(this.along, here);
      }
      p[0] = here[0];
      p[2] = here[2];
      p[1] = (land.floor(here[0], here[2]) ?? bed) + this.height;
      this.feet.forEach((foot, i) => {
        this.stand(land, i, 0, foot.at);
      });
    }
    this.decide(land, dt);
    const { mood } = this;
    this.low = land.around.clap > 0.5 ? 3 : Math.max(0, this.low - dt);
    const down = this.low > 0;
    this.pace = settle(this.pace, down ? 0 : PACE[mood] * this.way, down ? 6 : 2.2, dt);
    this.along += this.pace * dt;
    const moving = Math.abs(this.pace);
    if (moving > 0.05) {
      this.course(this.along + 0.5 * Math.sign(this.pace), this.ahead);
      const want = Math.atan2(this.ahead[0] - p[0], this.ahead[2] - p[2]);
      this.heading += this.swing.ease(veer(this.heading, want), 0.9, dt);
    }
    this.course(this.along, here);
    // Before a foot can leave the ground, its weight has to be over the other two.
    p[0] = settle(p[0], here[0] + this.weight[0], 4, dt);
    p[2] = settle(p[2], here[2] + this.weight[1], 4, dt);

    this.beat += dt * (0.8 + 1.4 * moving);
    const tall = down ? Math.min(0.7, TALL[mood]) : TALL[mood];
    this.height = settle(this.height, tall, down ? 5 : mood === 'asleep' ? 0.5 : 1.5, dt);
    this.probe = settle(this.probe, mood === 'probing' ? 1 : 0, 1.8, dt);
    const lamps = mood === 'asleep' ? 0.12 : mood === 'wary' ? 0.15 : 0.8;
    const shows = lamps * (0.25 + 0.75 * land.dark);
    this.glow = settle(this.glow, Math.max(shows, 0.9 * this.manners.answer), 1.6, dt);
    this.tread(land, dt, moving);

    let ground = 0;
    for (const { at } of this.feet) ground += at[1] / LEGS;
    const sway = land.still ? 0 : 0.035 * Math.sin(this.beat * 1.7) - 0.3 * this.dip;
    p[1] = settle(p[1], ground + this.height + sway, 6, dt);
    const lean = 0.1 * Math.min(1, moving);
    this.nose[0] = Math.sin(this.heading) * Math.cos(lean);
    this.nose[1] = -Math.sin(lean);
    this.nose[2] = Math.cos(this.heading) * Math.cos(lean);
  }

  private decide(land: Land, dt: number): void {
    const { visitor } = land;
    const { manners } = this;
    this.wait -= dt;
    this.asks -= dt;
    manners.meets(this.position, visitor);
    const heard = manners.hear(land.around.whistles, dt, this.position);
    // Long legs are no use in storm waves.
    const storm = land.omen > 0.1 + 0.15 * this.index;
    const out = !storm && (land.dark > 0.4 || land.mist > 0.75);
    if (this.mood === 'asleep') {
      // Asleep it only stirs, and the lamps round its rim come on for a moment.
      if (!out) return;
      // One after another, so that they come up in a line.
      this.wait = Math.min(this.wait, 3 + 9 * this.index);
      if (this.wait > 0) return;
      this.mood = 'walking';
      this.way = 1;
      this.wait = 14;
      this.call = true;
      return;
    }
    const far = visitor.near ? flat(visitor.position, this.position) : Infinity;
    const roar = visitor.noise > 0.45 && far < 26;
    this.glare =
      lit(land.lamps, this.position) > 0.22 ? this.glare + dt : Math.max(0, this.glare - dt);
    const told = within(this.position, land.around.alarms) !== null || heard === 'long-short';
    // It calls back, and stands up tall to see who that is.
    if ((heard === 'rising' || heard === 'twice') && this.mood !== 'hurrying') {
      this.call = true;
      this.mood = 'wary';
      this.wait = this.asks = 4;
      return;
    }
    if (heard === 'short-long' && this.mood !== 'hurrying') {
      // Along its round, whichever way brings it nearer.
      const ahead = flat(this.course(this.along + 4, this.ahead), visitor.position);
      const behind = flat(this.course(this.along - 4, this.ahead), visitor.position);
      this.mood = 'walking';
      this.way = ahead <= behind ? 1 : -1;
      this.wait = 9;
      return;
    }
    const wary = WARY * manners.berth;
    if (
      this.mood !== 'hurrying' &&
      (far < CROWDED * manners.berth || roar || this.glare > 2.5 || told)
    ) {
      this.glare = 0;
      this.fled = !told;
      // Whichever way along its round leads away from them.
      const ahead = flat(this.course(this.along + 4, this.ahead), visitor.position);
      const behind = flat(this.course(this.along - 4, this.ahead), visitor.position);
      this.mood = 'hurrying';
      this.way = ahead >= behind ? 1 : -1;
      this.wait = 4.5;
      return;
    }
    const { length } = this.round;
    const left = (((this.den - this.along) % length) + length) % length;
    if (storm && (this.wait <= 0 || this.mood !== 'hurrying')) {
      // Home by the shorter way, and past anybody.
      if (Math.min(left, length - left) < 0.9) {
        this.mood = 'asleep';
        this.wait = 4;
      } else {
        this.mood = 'hurrying';
        this.way = left < length / 2 ? 1 : -1;
      }
      return;
    }
    if (this.mood === 'hurrying') {
      if (this.wait > 0 || far < wary) return;
      this.mood = 'walking';
      this.way = 1;
      this.wait = 8;
      return;
    }
    if (far < wary && this.mood !== 'wary') {
      this.mood = 'wary';
      this.wait = 6;
      return;
    }
    if (this.mood === 'wary') {
      // Somebody who only stands there is part of the shore before long.
      if ((far > wary + 2 && this.asks <= 0) || (this.wait <= 0 && visitor.speed < 0.6)) {
        this.mood = 'probing';
        this.wait = 5;
      }
      return;
    }
    if (!out && left < 0.6) {
      this.mood = 'asleep';
      this.wait = 4;
      return;
    }
    if (this.wait > 0) return;
    // It stops to feel about in the sand, unless the light is already coming.
    this.mood = this.mood === 'walking' && out ? 'probing' : 'walking';
    if (this.mood === 'walking') this.way = 1;
    this.wait = this.mood === 'probing' ? 4 + 3 * chance(this.beat) : 9 + 8 * chance(this.beat);
  }

  /** Where foot `i` would stand, `lead` metres ahead of the middle. */
  private stand(land: Land, i: number, lead: number, out: Point): Point {
    const wide = SPLAY * (this.mood === 'asleep' ? 1.25 : 1);
    const turn = this.heading + (i / LEGS) * Math.PI * 2 + HIP;
    out[0] = this.position[0] + Math.sin(turn) * wide + Math.sin(this.heading) * lead;
    out[2] = this.position[2] + Math.cos(turn) * wide + Math.cos(this.heading) * lead;
    out[1] = land.floor(out[0], out[2]) ?? out[1];
    return out;
  }

  /** One foot at a time, whichever has been left furthest behind. */
  private tread(land: Land, dt: number, moving: number): void {
    let worst: Foot | null = null;
    let most = moving > 0.05 ? 0.34 + 0.1 * moving : 0.24;
    let up = 0;
    this.weight[0] = this.weight[1] = this.dip = 0;
    this.feet.forEach((foot, i) => {
      if (foot.step < 1) {
        foot.step = Math.min(1, foot.step + dt * (1.7 + 1.7 * moving));
        const t = foot.step * foot.step * (3 - 2 * foot.step);
        for (const k of [0, 1, 2] as const)
          foot.at[k] = foot.from[k] + (foot.to[k] - foot.from[k]) * t;
        // Up at once, carried over, and set down with care.
        const high = Math.sin(Math.PI * foot.step ** 0.72);
        foot.lift = high * (0.22 + 0.1 * moving);
        const off = Math.max(0.2, flat(foot.at, this.position));
        this.weight[0] -= ((foot.at[0] - this.position[0]) / off) * 0.17 * high;
        this.weight[1] -= ((foot.at[2] - this.position[2]) / off) * 0.17 * high;
        this.dip += 0.16 * high * (1 - foot.step);
        if (foot.step === 1) {
          foot.lift = 0;
          this.treads.push({ at: [...foot.at], heading: this.heading + (i / LEGS) * Math.PI * 2 });
        } else up++;
        return;
      }
      const lag = flat(foot.at, this.stand(land, i, 0, this.ahead));
      if (lag > most) {
        most = lag;
        worst = foot;
      }
    });
    const foot = worst as Foot | null;
    if (!foot || up >= (moving > 1.2 ? 2 : 1)) return;
    foot.step = 0;
    for (const k of [0, 1, 2] as const) foot.from[k] = foot.at[k];
    this.stand(
      land,
      this.feet.indexOf(foot),
      0.34 * Math.sign(this.pace) * Math.min(1, moving),
      foot.to,
    );
  }
}

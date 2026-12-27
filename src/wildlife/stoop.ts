import type { Vec3 } from '../contracts';
import type { Ball } from './bulk';
import { REACH } from './giant-bodies';
import { settle, type Ground } from './land';
import type { Point } from './round';
import { apart, clamp, Rover, type Sea } from './sea';
import { JOINTS } from './skin';
import { Temper } from './temper';

const { atan2, cos, hypot, max, min, sin } = Math;
/** How far off it goes round somebody: once it has seen them, and at the end of its patience. */
const WIDE = 24;
const CLOSE = 11;
/** Seconds that it falls on something for, and that it takes to come back round afterwards. */
const FALLS = 7;
const PASSES = 3.5;

/**
 * Fifteen metres of hunter, that lives along the walls of the trench. It never comes out of nowhere.
 * First it goes round whoever it has found, and lets the lamps on its flanks run. The circle gets
 * smaller and the lamps run faster for as long as they stay. Then it folds its fins and falls on them,
 * once, and is gone for a minute and a half.
 */
export class Stoop {
  readonly rover = new Rover(3.2, 8, { girth: 1.6, fore: 1.6, aft: 1.6 });
  /** Joints from the nose back. */
  readonly spine: Point[] = Array.from({ length: JOINTS }, (): Point => [0, 0, 0]);
  readonly temper = new Temper({
    ...{ notices: 58, ground: 40, warns: 11, signs: [2.6, 5, 7, 8.6, 9.8], roars: 7 },
    ...{ tries: 3.6, reach: 2.4, rests: 90 },
  });
  far = Infinity;
  /** 1 is laid back along its sides. */
  fold = 0;
  gape = 0;
  anger = 0;
  run = 0;
  readonly balls: readonly Ball[] = [1, 3, 5, 7, 9].map((joint, i) => ({
    at: this.spine[joint] ?? [0, 0, 0],
    girth: [0.8, 0.95, 0.9, 0.7, 0.5][i] ?? 0.6,
  }));
  /** What it is falling on, or null. Somebody who counts for more than that puts an end to it. */
  quarry: (() => Vec3) | null = null;
  /** Metres to it, and whether it has gone through it and is on its way out. */
  gap = Infinity;
  past = false;
  private fell = 0;
  private turn: number;
  private placed = false;
  private readonly goal: Point = [0, 0, 0];

  constructor(
    readonly ground: Ground,
    readonly index: number,
  ) {
    this.turn = index * 2.4;
  }

  get beat(): number {
    return this.rover.beat;
  }
  get push(): number {
    return this.rover.push;
  }

  /** Where its voice comes out. */
  get mouth(): Vec3 {
    return this.spine[0] ?? this.rover.position;
  }

  get home(): Vec3 {
    return this.ground.at;
  }

  reset(): void {
    this.temper.reset();
    this.placed = false;
    this.quarry = null;
    this.fold = this.gape = this.anger = 0;
  }

  /** Whether it has its mind on nothing else. */
  get idle(): boolean {
    const { mood, notice } = this.temper;
    return this.placed && !this.quarry && (mood === 'calm' || (mood === 'wary' && notice < 0.95));
  }

  /** Go after something of its own. */
  fall(on: () => Vec3): void {
    this.quarry = on;
    this.gap = Infinity;
    this.past = false;
    this.fell = 0;
  }

  /** It has seen better of it. */
  sheer(): void {
    if (this.quarry && !this.past) [this.past, this.fell] = [true, 0];
  }

  /** The way there, and on through. */
  private chase(quarry: () => Vec3, dt: number): void {
    const { goal } = this;
    const { position: p, velocity: v, nose } = this.rover;
    this.fell += dt;
    if (!this.past) {
      const at = quarry();
      const gap = max(0.1, apart(at, p));
      const over = gap < 9 && (at[0] - p[0]) * v[0] + (at[2] - p[2]) * v[2] < 0;
      this.gap = gap;
      // It does not slow down for what it is falling on.
      for (const k of [0, 1, 2] as const) goal[k] = at[k] + ((at[k] - p[k]) / gap) * 8;
      if (over || this.fell > FALLS) this.sheer();
      return;
    }
    const level = max(0.1, hypot(nose[0], nose[2]));
    goal[0] = p[0] + (nose[0] / level) * 14;
    goal[1] = p[1] + 2.5;
    goal[2] = p[2] + (nose[2] / level) * 14;
    if (this.fell > PASSES) this.quarry = null;
  }

  update(sea: Sea, dt: number, eye: Vec3): void {
    const { rover, temper, goal, spine, ground } = this;
    const { visitor } = sea;
    const { at: post, radius } = ground;
    const { position: p, nose } = rover;
    if (!this.placed) {
      this.turn = this.index * 2.4 + sea.time * 0.05;
      rover.place([post[0] + sin(this.turn) * radius, post[1], post[2] + cos(this.turn) * radius]);
      nose[0] = cos(this.turn);
      nose[1] = 0;
      nose[2] = -sin(this.turn);
      spine.forEach((joint, i) => {
        for (const k of [0, 1, 2] as const) joint[k] = p[k] - nose[k] * i * REACH;
      });
      this.placed = true;
    }
    temper.update(sea, dt, p, post);
    const { mood, rise, eased } = temper;
    const v = visitor.position;
    let [pace, grip] = [2.2, 0.7];
    if (mood !== 'calm' && mood !== 'wary') this.quarry = null;
    const { quarry } = this;
    if (quarry) {
      this.chase(quarry, dt);
      [pace, grip] = this.past ? [8, 1.1] : [12, 2.6];
    } else if (mood === 'calm' || (mood === 'spent' && temper.clock > 9)) {
      // Along the wall and back, all day.
      this.turn += (dt * 1.9) / max(6, radius);
      goal[0] = post[0] + sin(this.turn) * radius;
      goal[1] = post[1] + 5 * sin(this.turn * 0.7 + this.index) - (mood === 'spent' ? 18 : 0);
      goal[2] = post[2] + cos(this.turn) * radius;
    } else if (mood === 'spent') {
      // Straight on past them, and down.
      const away = max(0.1, hypot(nose[0], nose[2]));
      goal[0] = p[0] + (nose[0] / away) * 14;
      goal[1] = p[1] - 7;
      goal[2] = p[2] + (nose[2] / away) * 14;
      [pace, grip] = [9, 1.2];
    } else if (mood === 'striking') {
      for (const k of [0, 1, 2] as const) goal[k] = v[k] + visitor.velocity[k] * 0.35;
      // It does not slow down for what it is falling on.
      const gap = max(0.1, apart(goal, p));
      for (const k of [0, 1, 2] as const) goal[k] += ((goal[k] - p[k]) / gap) * 8;
      [pace, grip] = [13, 3.4];
    } else {
      const out = mood === 'warning' && !eased ? WIDE + (CLOSE - WIDE) * rise : WIDE;
      this.turn = atan2(p[0] - v[0], p[2] - v[2]) + 0.55;
      goal[0] = v[0] + sin(this.turn) * out;
      goal[1] = v[1] + 3 + 2.5 * rise;
      goal[2] = v[2] + cos(this.turn) * out;
      // It goes by what it hears, and there is nothing to hear through a cold layer.
      if (temper.cold) sea.around.keep?.(p, goal);
      [pace, grip] = [mood === 'warning' ? 5 + 3 * rise : 3.6, 1.3];
    }
    rover.swim(sea, dt, goal, pace, grip);

    // The rest of it goes where the head has been.
    let least = apart(p, eye);
    const [first] = spine;
    if (first) for (const k of [0, 1, 2] as const) first[k] = p[k] + nose[k] * 1.6;
    for (let i = 1; i < JOINTS; i++) {
      const [a, b] = [spine[i - 1], spine[i]];
      if (!a || !b) continue;
      const gap = max(0.01, apart(a, b));
      for (const k of [0, 1, 2] as const) b[k] = a[k] + ((b[k] - a[k]) / gap) * REACH;
      // Round the same corners as its head, and not through them.
      sea.walls.keep(b, null, 1.1, dt);
      least = min(least, apart(b, eye));
    }
    this.far = least;

    const falls = !!quarry && !this.past;
    const strikes = mood === 'striking' || falls;
    const warns = mood === 'warning';
    rover.stroke(dt, 1.1, 0.7);
    this.fold = settle(this.fold, strikes ? 1 : warns ? 0.25 * rise : 0, strikes ? 6 : 1.2, dt);
    // It shows its teeth with each sign.
    const shows =
      warns && temper.nature.signs.some((s) => temper.clock > s && temper.clock < s + 0.7);
    // Only once are they all to be seen, for as long as it roars.
    const roars = warns && temper.roared < 2.6;
    const bites = strikes && (!falls || this.gap < 11);
    const wide = bites || roars ? 1 : shows ? 0.75 : 0.08;
    this.gape = settle(this.gape, wide, bites || roars ? 7 : 5, dt);
    // The lamps along its sides are for somebody who can be warned. Fish get none.
    const lights = falls
      ? 0.12
      : strikes
        ? 1.5
        : warns
          ? eased
            ? 0.35
            : 0.55 + 0.9 * rise
          : mood === 'wary'
            ? 0.35
            : 0.06;
    this.anger = settle(this.anger, mood === 'spent' ? 0 : lights, 2.2, dt);
    this.run = (this.run + dt * (0.35 + 2.2 * clamp(warns ? rise : strikes && !falls ? 1 : 0))) % 1;
  }
}

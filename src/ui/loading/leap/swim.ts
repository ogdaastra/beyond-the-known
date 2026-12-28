/**
 * How Burble swims and leaps in the game on the loading screen. Holding dives, and letting go lets
 * the water push it up again: the deeper it was, the higher it comes out. Held in the air it turns
 * somersaults, and has to come down nose first. Nothing here draws, and nothing can be lost.
 */

/** Lengths are about metres, up is positive, and the water is at 0. Angles go against the clock. */
export interface Thing {
  readonly kind: 'bell' | 'balloon' | 'bubble';
  readonly x: number;
  readonly y: number;
  /** Seconds since it was touched, or null for as long as nothing has. */
  hit: number | null;
}

export interface Leap {
  readonly height: number;
  readonly turns: number;
  readonly landing: 'clean' | 'fair' | 'flop';
  /** Higher than ever before. */
  readonly record: boolean;
}

export type Happening =
  | { readonly kind: 'out' | 'record' }
  | { readonly kind: 'top'; readonly height: number }
  | { readonly kind: 'in'; readonly leap: Leap; readonly speed: number }
  | { readonly kind: Thing['kind']; readonly thing: Thing; readonly row: number };

const GRAVITY = 20;
/** What pushes it down while they hold, up when they let go, and how much the water slows it. */
const [DIVES, RISES, DRAG] = [25, 30, 1.6];
/** How fast it goes along, and how much each good landing adds to that and to the way up. */
const [ALONG, FASTER, STRONGER] = [8.5, 0.7, 2.6];
/** So many good landings in a row count, at most. */
export const MOST = 6;
/** Below this the water pushes back, so that nobody dives out of the picture. */
const FLOOR = -9.5;
/** Radians in a second of a somersault. */
const SPIN = 10.5;
/** How far the nose may be off for a good landing and for a passable one, in radians. */
const [CLEAN, FAIR] = [0.62, 1.15];
/** Further off than this, and it cannot put itself right any more. */
const RIGHTS = 1.3;
/** A hop lower than this is no leap, and nothing is said about it. */
export const HOP = 2.2;
/** A row of good landings is forgotten after so many seconds under water. */
const FORGETS = 3.2;
const TURN = 2 * Math.PI;

/** How near it has to come to each of them. */
const NEAR = { bell: 1.35, balloon: 1.7, bubble: 1.15 } as const;

const approach = (from: number, to: number, share: number) => from + (to - from) * share;

/** The water at a place, at a moment. */
export const waveAt = (x: number, time: number): number =>
  0.2 * Math.sin(0.55 * x + 1.3 * time) + 0.09 * Math.sin(1.27 * x - 1.9 * time);

export class Swim {
  x = 0;
  y = -1.5;
  vx = ALONG;
  vy = 0;
  /** Which way its nose points. It is not wound back, so that whole turns can be counted. */
  angle = 0;
  under = true;
  /** Good landings in a row. Bubbles count for a little of one. */
  row = 0;
  time = 0;
  /** Seconds for which it still sees stars. */
  dazed = 0;
  /** Seconds since it came out of the water or went in. */
  since = 0;
  /** The top of the leap that is going on. */
  peak = 0;
  private spin = 0;
  private topped = true;
  private beaten = false;
  private bubbles = 0;
  private planted = 14;
  private last: Thing['kind'] = 'bubble';
  things: Thing[] = [];

  constructor(
    public best = 0,
    private readonly random: () => number = Math.random,
  ) {}

  /** The way it goes, as an angle. */
  get way(): number {
    return Math.atan2(this.vy, this.vx);
  }

  /** How far its nose is off that way, whole turns and all. */
  get off(): number {
    return this.angle - this.way;
  }

  step(dt: number, hold: boolean, happened: (one: Happening) => void): void {
    this.time += dt;
    this.since += dt;
    this.dazed = Math.max(0, this.dazed - dt);
    for (const thing of this.things) if (thing.hit !== null) thing.hit += dt;
    if (this.under) this.swim(dt, hold && !this.dazed);
    else this.fly(dt, hold, happened);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const surface = waveAt(this.x, this.time);
    if (this.under && this.y > surface && this.vy > 0) this.leave(happened);
    else if (!this.under && this.y < surface && this.vy < 0) this.land(happened);
    this.touch(happened);
    this.plant();
  }

  private swim(dt: number, hold: boolean): void {
    this.vx = approach(this.vx, ALONG + FASTER * this.row, Math.min(1, 1.8 * dt));
    const push = hold ? -DIVES : RISES + STRONGER * this.row;
    this.vy += (push - DRAG * this.vy) * dt;
    if (this.y < FLOOR) this.vy += 26 * (FLOOR - this.y) * dt;
    this.angle += (this.way - this.angle) * Math.min(1, 13 * dt);
    if (this.since > FORGETS) this.row = Math.max(0, this.row - dt);
  }

  private fly(dt: number, hold: boolean, happened: (one: Happening) => void): void {
    this.vy -= GRAVITY * dt;
    if (hold) this.spin = approach(this.spin, -SPIN, Math.min(1, 9 * dt));
    else {
      this.spin = approach(this.spin, 0, Math.min(1, 7 * dt));
      // It finds its way down by itself, but only just, and not once it is far from it.
      const wrong = this.off - TURN * Math.round(this.off / TURN);
      if (Math.abs(wrong) < RIGHTS) this.angle -= wrong * Math.min(1, 3 * dt);
    }
    this.angle += this.spin * dt;
    this.peak = Math.max(this.peak, this.y);
    if (!this.beaten && this.best >= HOP && this.y > this.best) {
      this.beaten = true;
      happened({ kind: 'record' });
    }
    if (!this.topped && this.vy <= 0) {
      this.topped = true;
      if (this.peak > HOP) happened({ kind: 'top', height: this.peak });
    }
  }

  private leave(happened: (one: Happening) => void): void {
    this.under = false;
    this.since = 0;
    this.peak = 0;
    this.spin = 0;
    this.topped = false;
    this.beaten = false;
    this.bubbles = 0;
    this.angle = this.way;
    happened({ kind: 'out' });
  }

  private land(happened: (one: Happening) => void): void {
    const turns = Math.round(this.off / TURN);
    const wrong = Math.abs(this.off - TURN * turns);
    const landing = wrong < CLEAN ? 'clean' : wrong < FAIR ? 'fair' : 'flop';
    const speed = Math.hypot(this.vx, this.vy);
    const high = this.peak > HOP;
    const record = this.peak > this.best && high;
    if (record) this.best = this.peak;
    if (landing === 'clean' && high)
      this.row = Math.min(MOST, this.row + 1 + 0.6 * Math.abs(turns));
    if (landing === 'flop') {
      this.row = 0;
      this.dazed = 0.9;
      this.vx *= 0.45;
      this.vy *= 0.2;
    } else this.vy *= landing === 'clean' ? 0.92 : 0.6;
    this.angle -= TURN * turns;
    this.spin = 0;
    this.under = true;
    this.since = 0;
    happened({
      kind: 'in',
      speed,
      leap: { height: this.peak, turns: Math.abs(turns), landing, record },
    });
  }

  private touch(happened: (one: Happening) => void): void {
    for (const thing of this.things) {
      if (thing.hit !== null) continue;
      if (Math.hypot(thing.x - this.x, thing.y - this.y) > NEAR[thing.kind]) continue;
      thing.hit = 0;
      let row = 0;
      if (thing.kind === 'balloon') {
        // It gives, and throws whatever landed on it up again.
        this.vy = Math.max(0.55 * Math.abs(this.vy), 13 + 0.5 * this.row);
        this.topped = false;
      } else if (thing.kind === 'bubble') {
        row = this.bubbles++;
        this.row = Math.min(MOST, this.row + 0.12);
      }
      happened({ kind: thing.kind, thing, row });
    }
  }

  /** Puts the next thing far enough ahead that nobody sees it come, and forgets those long past. */
  private plant(): void {
    if (this.things[0] && this.things[0].x < this.x - 40) this.things.shift();
    if (this.planted > this.x + 60) return;
    const { random } = this;
    const at = this.planted;
    const kinds = (['bubble', 'bell', 'balloon'] as const).filter((kind) => kind !== this.last);
    const kind = kinds[Math.floor(random() * kinds.length)] ?? 'bell';
    this.last = kind;
    const add = (x: number, y: number) => this.things.push({ kind, x, y, hit: null });
    if (kind === 'bubble') {
      const deep = 2.5 + 4 * random();
      for (let i = 0; i < 7; i++) add(at + 1.5 * i, -1 - deep * (1 - ((i - 3) / 3.4) ** 2));
      this.planted = at + 9 + 5 + 5 * random();
    } else {
      add(at, kind === 'bell' ? 3 + 3.4 * random() : 6 + 5.5 * random());
      this.planted = at + 11 + 7 * random();
    }
  }
}

/** Plays by itself for as long as nobody else does, well enough to show how it goes. */
export class Pilot {
  private goal = -3;
  private down = true;
  constructor(private readonly random: () => number = Math.random) {}

  holds({ under, y, vy, since }: Swim): boolean {
    if (!under) {
      this.down = true;
      return false;
    }
    if (this.down && since > 0.05 && y < this.goal) {
      this.down = false;
      this.goal = -(2.6 + 3.2 * this.random());
    }
    // It has come up without getting out.
    if (!this.down && y > -0.6 && vy <= 0) this.down = true;
    return this.down;
  }
}

import type { Vec3 } from '../contracts';
import type { Room } from '../core/walls';
import { Familiar } from './familiar';
import { settle, veer, Walker, type Footing } from './land';
import { walks, type Point, type Round } from './round';
import { apart, clamp, type Sea } from './sea';

const { atan2, hypot, max, min } = Math;
/** How many of them hold on to each other. */
export const FILE = 14;
/** Metres a second, and metres from one to the next with a tail held out straight. */
export const PACE = 0.46;
export const APART = 1.72;
/** The least room that one of them needs. */
const CLOSE = 1.3;
/** Somebody this near stops the whole line, and so close that even keeping still is no use. */
const HALTS = 12;
const UNDERFOOT = 2.4;
/** Seconds that somebody has to keep still before the first of them sets off again. */
const WAITS = 5;
/** Seconds that the news takes from one to the next. */
const PASSES = 0.16;
const FAR = 95;

/**
 * They walk a round of the open plains in single file, and each holds the lamp on the tail of the one in
 * front. When anybody comes near the line stops, closes up, and every lamp in it is lit, one after the
 * other. It goes on once nothing has moved for a while. Where they are depends on the hour, until somebody
 * holds them up.
 */
export class Trudge {
  readonly walkers: readonly Walker[] = Array.from({ length: FILE }, () => new Walker(-Infinity));
  readonly lamps: number[] = Array.from({ length: FILE }, () => 0);
  far = Infinity;
  /** The nearest one of them. */
  nearest = 0;
  /** Set for one frame. */
  act: 'halt' | 'go' | null = null;
  /** What they make of the explorer. Whoever looks after them may know better. */
  familiar = new Familiar();
  private readonly along: number[] = Array.from({ length: FILE }, () => 0);
  private readonly spot: Point = [0, 0, 0];
  private readonly next: Point = [0, 0, 0];
  private readonly middle: Point = [0, 0, 0];
  private readonly radius: number;
  private room: Room | null = null;
  private placed = false;
  private pace = 1;
  private wait = 0;
  /** Seconds since they stopped, or since they set off. */
  private told = 100;
  private first = 0;

  constructor(
    private readonly round: Round,
    private readonly start: number,
  ) {
    const { middle, spot } = this;
    const many = 48;
    for (let i = 0; i < many; i++) {
      round.sample((i / many) * round.length, spot);
      for (const k of [0, 1, 2] as const) middle[k] += spot[k] / many;
    }
    let wide = 0;
    for (let i = 0; i < many; i++)
      wide = max(wide, apart(middle, round.sample((i / many) * round.length, spot)));
    this.radius = wide;
  }

  get halted(): boolean {
    return this.wait > 0;
  }

  reset(): void {
    this.placed = false;
    this.wait = 0;
    this.far = Infinity;
  }

  update(sea: Sea, bed: Footing, dt: number, hour: number, eye: Vec3): void {
    const { round, walkers, along, lamps, spot, next } = this;
    this.act = null;
    if (apart(this.middle, eye) > this.radius + FAR) {
      this.reset();
      return;
    }
    round.heed(sea.walls, (this.room ??= walks(sea, 1, 1.5)), dt);
    const fresh = !this.placed;
    if (fresh) {
      const s = this.start + hour * PACE;
      for (let i = 0; i < FILE; i++) along[i] = s - i * APART;
      this.told = 100;
      this.pace = 1;
    }
    this.placed = true;
    this.mind(sea, dt);
    this.pace = settle(this.pace, this.wait > 0 ? 0 : 1, 2.2, dt);
    this.far = Infinity;
    walkers.forEach((one, i) => {
      const before = along[i] ?? 0;
      let speed = PACE * this.pace;
      if (i) {
        // Each only knows the one in front. It keeps its arm straight, and never walks into them.
        const gap = (along[i - 1] ?? 0) - before;
        speed = gap < CLOSE ? 0 : clamp(PACE + (gap - APART) * 1.1, 0, 1.7 * PACE);
      }
      const s = before + speed * dt;
      along[i] = s;
      round.sample(s, spot);
      round.sample(s + 0.7, next);
      const heading = atan2(next[0] - spot[0], next[2] - spot[2]);
      if (fresh) {
        const y = bed.floor(spot[0], spot[2], spot[1] + 5) ?? spot[1];
        one.place([spot[0], y, spot[2]], heading);
      }
      one.heading += veer(one.heading, heading) * (1 - Math.exp(-5 * dt));
      one.position[0] = spot[0];
      one.position[2] = spot[2];
      one.speed = speed;
      one.step(dt, 0.19, PACE * 1.4, 0.56);
      one.lie(bed, 0.42);
      const off = apart(one.position, eye);
      if (off < this.far) [this.far, this.nearest] = [off, i];
      const late = Math.abs(i - this.first) * PASSES;
      const on = this.told > late === this.wait > 0;
      lamps[i] = settle(lamps[i] ?? 0, on ? 1 : 0, on ? 7 : 1.4, dt);
    });
  }

  private mind({ visitor }: Sea, dt: number): void {
    this.told += dt;
    if (!visitor.near) {
      this.wait = max(0, this.wait - dt);
      return;
    }
    let [least, first] = [Infinity, 0];
    this.walkers.forEach(({ position }, i) => {
      const off = apart(position, visitor.position);
      if (off < least) [least, first] = [off, i];
    });
    const pace = hypot(...visitor.velocity);
    const { known } = this.familiar;
    this.familiar.meets(least);
    // For somebody who has often stood by, they do not stop unless they would walk into them.
    const halts = HALTS * (1 - 0.7 * known);
    const minds =
      least < UNDERFOOT * (1 - 0.35 * known) ||
      (least < halts && (pace > 0.5 + 1.5 * known || visitor.noise > 0.3));
    if (minds) {
      if (this.wait <= 0) {
        this.act = 'halt';
        this.told = 0;
        this.first = first;
      }
      this.wait = WAITS;
    } else if (this.wait > 0) {
      this.wait = min(this.wait, WAITS) - dt;
      if (this.wait > 0) return;
      this.wait = 0;
      this.told = 0;
      this.first = 0;
      this.act = 'go';
    }
  }
}

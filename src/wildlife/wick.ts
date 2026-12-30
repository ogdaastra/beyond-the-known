import { Ear } from './ear';
import { Familiar } from './familiar';
import { apart, clamp, Rover, type Lamp, type Sea } from './sea';
import { away, within } from './neighbours';
import type { Point } from './round';
import { uneven } from '../core/uneven';

export type WickMood = 'away' | 'roaming' | 'drawn' | 'startled' | 'hushed';

/** Metres from which a light is worth a look. */
const NOTICE = 26;
/** Metres from which one of them hears a whistle, and seconds for which that is as good as a light. */
const HEARS = 34;
const LED = 14;
/** How well one has to know somebody to come to them in the dark, and how long they keep still. */
const KNOWS = 0.45;
const STILL = 6;
/** Out of sight at any depth. */
const UNSEEN = 30;

/**
 * Comes up from the deep at night, and gathers round any light it finds. It keeps an arm's length
 * and follows if the light moves off. Motors and sudden movement send it back into the dark. When
 * something larger goes by it puts its own lights out and sinks, and says nothing at all.
 */
export class Wick {
  readonly rover = new Rover(1, 0.9, { girth: 0.25, fore: 0.35, aft: 0.85 });
  mood: WickMood = 'away';
  /** Seconds that it hangs where it is, while somebody is drawing a little light from it. */
  still = 0;
  /** Brightness of its own lights, 0 to 1. */
  glow = 0;
  /** Set for one frame, when it has just been drawn or startled. */
  cry: 'trill' | 'answer' | 'flash' | null = null;
  /** What it makes of the explorer. Whoever looks after it may know better. */
  familiar = new Familiar();
  private readonly ear = new Ear(0.4);
  /** Whoever has whistled is as good as a lamp to it, for so many seconds. */
  private led = 0;
  /** Seconds for which it stays away from every light, and for which it shows its own. */
  private sent = 0;
  private shows = 0;
  private readonly whom: Point = [0, 0, 0];
  private readonly call: Lamp = { position: this.whom, metres: 1 };
  private startle = 0;
  private flash = 0;
  private bored = 0;
  private hush = 0;
  private readonly from: Point = [0, 0, 0];
  private readonly goal: Point = [0, 0, 0];

  constructor(private readonly seed: number) {}

  update(sea: Sea, dt: number): void {
    const { rover, seed, goal } = this;
    const { visitor } = sea;
    this.cry = null;
    const far = apart(rover.position, visitor.position);
    const up = sea.dark > 0.55;
    if (this.mood === 'away') {
      this.glow = 0;
      // It arrives from beyond what can be seen, never out of nothing.
      if (!up || !visitor.under) return;
      const angle = seed * 2.4 + Math.floor(sea.time / 20) * 1.1;
      goal[0] = visitor.position[0] + Math.sin(angle) * UNSEEN;
      goal[2] = visitor.position[2] + Math.cos(angle) * UNSEEN;
      const bed = sea.floor(goal[0], goal[2]);
      if (bed === null || bed > -4) return;
      goal[1] = clamp(visitor.position[1] - 3, bed + 1, -2);
      rover.place(goal);
      this.mood = 'roaming';
    }
    if (far > UNSEEN * 1.5 || (!up && far > UNSEEN * 0.8)) {
      this.mood = 'away';
      return;
    }

    this.startle = Math.max(0, this.startle - dt);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    const { known } = this.familiar;
    if (visitor.near) this.familiar.meets(far);
    const rush = visitor.near && far < 4 - known && visitor.speed > 3.4 + 1.4 * known;
    const roar = visitor.near && far < 11 - 4 * known && visitor.noise > 0.55 + 0.2 * known;
    if ((rush || roar) && this.mood !== 'startled') {
      this.mood = 'startled';
      this.startle = 7 + (seed % 3);
      this.flash = 1;
      this.cry = 'flash';
    }
    const { position: p } = rover;
    const { hunters, giants, guards } = sea.around;
    const large = within(p, hunters, 1) ?? within(p, giants, 5) ?? within(p, guards, -3);
    this.hush = Math.max(0, this.hush - dt);
    if (large) {
      for (const k of [0, 1, 2] as const) this.from[k] = large.position[k];
      this.hush = 4;
      if (this.mood !== 'startled') this.mood = 'hushed';
    }
    this.led = Math.max(0, this.led - dt);
    const call = this.ear.hear(sea.around.whistles, dt, p, HEARS);
    this.sent = Math.max(0, this.sent - dt);
    this.shows = Math.max(0, this.shows - dt);
    if ((call === 'falling' || call === 'short-long') && this.mood === 'startled') this.startle = 0;
    if (call === 'thrice' && this.mood !== 'startled') {
      for (const k of [0, 1, 2] as const) this.from[k] = visitor.position[k];
      this.hush = 5;
      this.mood = 'hushed';
    }
    if (call === 'long-short') {
      this.sent = 20;
      this.led = 0;
    }
    if (call === 'twice' && (this.mood === 'roaming' || this.mood === 'drawn')) {
      this.shows = 2.4;
      this.cry = 'answer';
    }
    const comes = call === 'rising' || call === 'short-long';
    if (comes && (this.mood === 'roaming' || this.mood === 'drawn')) {
      this.led = call === 'short-long' ? 2.5 * LED : LED;
      this.sent = 0;
      this.cry = 'answer';
      this.mood = 'drawn';
    }
    if (this.mood === 'hushed') {
      away(goal, p, this.from, 9);
      goal[1] = p[1] - 2.5;
      if (this.hush <= 0) this.mood = 'roaming';
      rover.swim(sea, dt, goal, 2.4, 1.8);
    } else if (this.mood === 'startled') {
      const k = 14 / Math.max(0.5, far);
      goal[0] = p[0] + (p[0] - visitor.position[0]) * k;
      goal[1] = p[1] - 3;
      goal[2] = p[2] + (p[2] - visitor.position[2]) * k;
      if (this.startle <= 0) this.mood = 'roaming';
      rover.swim(sea, dt, goal, 5.2 * clamp(this.startle / 4, 0.2), 3.4);
    } else {
      for (const k of [0, 1, 2] as const) this.whom[k] = visitor.position[k];
      const friend = known > KNOWS && !visitor.craft && (visitor.rest ?? 0) > STILL;
      const lamp =
        up && !this.sent
          ? (this.nearest(sea.lamps) ?? (visitor.near && (this.led || friend) ? this.call : null))
          : null;
      if (lamp) {
        if (this.mood !== 'drawn') {
          this.mood = 'drawn';
          this.cry = 'trill';
        }
        this.bored = 0;
        const [x, y, z] = lamp.position;
        const d = lamp.direction;
        // In front of the lamp and a little to one side, where it can look into it.
        const angle = seed * 1.7 + sea.time * (0.13 + 0.02 * (seed % 3));
        const reach =
          (lamp.size ?? 0) * 1.2 +
          2.7 -
          0.9 * known +
          0.35 * (seed % 4) +
          0.4 * uneven(sea.time * 0.4 + seed);
        const ahead = d ? reach * 0.9 : 0;
        goal[0] = x + (d?.[0] ?? 0) * ahead + Math.sin(angle) * reach * 0.8;
        goal[1] = y + (d?.[1] ?? 0) * ahead + 0.6 * uneven(sea.time * 0.5 + seed * 2) - 0.1;
        goal[2] = z + (d?.[2] ?? 0) * ahead + Math.cos(angle) * reach * 0.8;
        this.still = Math.max(0, this.still - dt);
        if (this.still > 0) for (const k of [0, 1, 2] as const) goal[k] = p[k];
        rover.swim(sea, dt, goal, 3.1, 1.5, lamp.position);
      } else {
        // The light has gone. It waits about for a little, then goes on its way.
        this.bored += dt;
        this.mood = 'roaming';
        const angle = seed * 2.4 + sea.time * 0.07;
        const wide = 9 + (seed % 4) * 2 + Math.min(20, this.bored * 0.3);
        const leave = up ? (this.sent ? 9 : 0) : 40;
        goal[0] = visitor.position[0] + Math.sin(angle) * (wide + leave);
        goal[1] = visitor.position[1] - 1.5 - (seed % 3);
        goal[2] = visitor.position[2] + Math.cos(angle) * (wide + leave);
        rover.swim(sea, dt, goal, 1.5, 0.8);
      }
    }
    if (visitor.near) rover.keepOff(visitor.position, visitor.craft ? 2.6 : 1.2);
    const calm = this.mood === 'drawn' ? 0.95 : 0.55 + 0.25 * uneven(sea.time * 0.9 + seed);
    const want =
      this.mood === 'startled'
        ? this.flash > 0.5
          ? 1.8
          : 0.05
        : this.mood === 'hushed'
          ? 0.03
          : this.shows
            ? 0.9 + 0.9 * Math.sin(this.shows * 8)
            : calm;
    this.glow += (want - this.glow) * (1 - Math.exp(-(this.shows ? 12 : 4) * dt));
    rover.stroke(dt, 2.8, 3.4);
  }

  private nearest(lamps: readonly Lamp[]): Lamp | null {
    let best: Lamp | null = null;
    let least = NOTICE;
    for (const lamp of lamps) {
      const far = apart(this.rover.position, lamp.position);
      if (far >= least || lamp.metres <= 0) continue;
      least = far;
      best = lamp;
    }
    return best;
  }
}

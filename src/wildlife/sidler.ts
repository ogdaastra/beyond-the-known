import type { Vec3 } from '../contracts';
import { Familiar } from './familiar';
import { away, felt, within, type Hull } from './neighbours';
import type { Point } from './round';
import { apart, clamp, Rover, type Lamp, type Sea } from './sea';
import { uneven } from '../core/uneven';

export type SidlerMood = 'idling' | 'coming' | 'beside' | 'sheltering' | 'startled';

/** Metres from which a hull is worth the swim, and a lamp is worth a look. */
const HULL = 36;
const LAMP = 17;
/** How long one hull stays interesting, and how long until it is interesting again. */
const PATIENCE = 75;
const BORED = 35;
/** Faster than this and it cannot keep up, and does not want to. */
const FAST = 6.2;
/** How well it has to know somebody to do all this for them without a hull, and from how far off. */
const KNOWS = 0.35;
const SPOTS = 16;

/**
 * Comes to look at anything with a hull. It swims in beside it, keeps pace, and puts its three eyes
 * to the glass one after another. A hull is also the best place it knows of to be behind, when
 * something is hunting or the sea is rough. Loud motors and sudden light put it off.
 */
export class Sidler {
  readonly rover = new Rover(0.8, 0.9, { girth: 0.45, fore: 0.6, aft: 0.65 });
  mood: SidlerMood = 'idling';
  glow = 0;
  /** How far its side fins are spread, from 0 to 1. */
  spread = 0.4;
  /** Set for one frame, as it arrives and as it bolts. */
  cry: 'ask' | 'bolt' | null = null;
  /** Another one that it dances with for now, and which of the two it is. */
  partner: { readonly with: Sidler; readonly first: boolean } | null = null;
  /** The ground under its home has loaded. */
  seated = false;
  /** What it makes of the explorer. Whoever looks after it may know better. */
  familiar = new Familiar();
  /** Somebody that it knows is as good as a hull. */
  private readonly friend: { -readonly [K in keyof Hull]: Hull[K] } = {
    ...{ id: -1, position: [0, 0, 0], velocity: [0, 0, 0], reach: 1, speed: 0, noise: 0 },
  };
  private startle = 0;
  private interest = PATIENCE;
  /** How far round a hull it has got. */
  private stroll = 0;
  private readonly goal: Point = [0, 0, 0];
  private readonly from: Point = [0, 0, 0];

  constructor(
    readonly home: Vec3,
    private readonly range: number,
    private readonly seed: number,
  ) {}

  reset(): void {
    this.seated = false;
    this.mood = 'idling';
    this.interest = PATIENCE;
    this.startle = 0;
  }

  /** Its own corner of the home ground, at `sea.time`. */
  private haunt(sea: Sea, out: Point): Point {
    const { home, range, seed } = this;
    const turn = seed * 2.4 + sea.time * 0.05;
    out[0] = home[0] + Math.sin(turn) * range * (0.5 + 0.3 * Math.sin(turn * 0.7));
    out[2] = home[2] + Math.cos(turn * 0.9 + seed) * range * 0.7;
    // Rough water sends it down among the rocks.
    const bed = sea.floor(out[0], out[2]) ?? home[1] - 3;
    const high = home[1] + 0.8 * uneven(sea.time * 0.3 + seed);
    out[1] = clamp(high - 5 * sea.around.storm * felt(home[1]), bed + 1.1, -1.6);
    return out;
  }

  private bolt(from: Vec3, seconds: number): void {
    if (this.mood !== 'startled') this.cry = 'bolt';
    this.mood = 'startled';
    this.startle = seconds;
    for (const k of [0, 1, 2] as const) this.from[k] = from[k];
  }

  update(sea: Sea, dt: number): void {
    const { rover, goal, seed } = this;
    const { position: p } = rover;
    const { visitor, around } = sea;
    this.cry = null;
    if (!this.seated) {
      this.haunt(sea, goal);
      if (sea.floor(goal[0], goal[2]) === null) return;
      rover.place(goal);
      this.seated = true;
    }
    this.startle = Math.max(0, this.startle - dt);
    const { known } = this.familiar;
    if (visitor.near) this.familiar.meets(apart(p, visitor.position));
    const hull = this.nearest(around.hulls, p) ?? this.somebody(sea, p);
    const hunter = within(p, around.hunters, 2) ?? within(p, around.giants, 3);

    if (
      hull &&
      (hull.noise > 0.75 + 0.2 * known || hull.speed > FAST) &&
      apart(p, hull.position) < hull.reach + 5
    )
      this.bolt(hull.position, 6 + (seed % 3));
    else if (
      visitor.near &&
      !visitor.craft &&
      visitor.speed > 3.4 + 1.4 * known &&
      apart(p, visitor.position) < 4
    )
      this.bolt(visitor.position, 5);
    else if (
      around.clap * felt(p[1]) > 0.8 &&
      this.mood !== 'startled' &&
      this.mood !== 'sheltering'
    )
      this.bolt([p[0] + Math.sin(seed), p[1] + 2, p[2] + Math.cos(seed)], 2.5);

    let glow = 0.35 + 0.35 * sea.dark;
    let spread = 0.4;
    if (this.startle > 0) {
      away(goal, p, this.from, 12);
      goal[1] = p[1] - 1.5;
      rover.swim(sea, dt, goal, 5.4 * clamp(this.startle / 3, 0.3), 3.2);
      glow = 0.05;
      spread = 0;
    } else if (hull && (hunter ?? (around.storm * felt(p[1]) > 0.55 ? hull : null))) {
      // Round to the far side of it, close in, and quiet.
      this.mood = 'sheltering';
      const threat = hunter?.position ?? [
        hull.position[0] - Math.sin(seed * 2.1),
        hull.position[1] + 1,
        hull.position[2] - Math.cos(seed * 2.1),
      ];
      away(goal, hull.position, threat, hull.reach + 0.7 + 0.35 * (seed % 3));
      goal[1] = hull.position[1] - 0.7;
      rover.swim(sea, dt, goal, 3.6, 2.6, hunter?.position ?? hull.position);
      glow = 0.08;
      spread = 0.15;
    } else if (hunter) {
      this.mood = 'sheltering';
      away(goal, p, hunter.position, 10);
      goal[1] = p[1] - 3;
      rover.swim(sea, dt, goal, 3.4, 2.4);
      glow = 0.05;
      spread = 0;
    } else if (hull && this.interest > 0) {
      const far = apart(p, hull.position);
      const close = far < hull.reach + 2.6;
      if (close && this.mood !== 'beside') {
        this.mood = 'beside';
        this.cry = 'ask';
      } else if (!close) this.mood = 'coming';
      if (close) this.interest -= dt * (1 - 0.5 * known);
      if (this.interest <= 0) this.interest = -BORED;
      // A slow walk round it, stopping at whatever it finds. Each keeps to its own side.
      const pause = uneven(sea.time * 0.23 + seed * 1.9) > 0.2 ? 0 : 1;
      this.stroll += dt * 0.35 * pause;
      const turn = seed * 2.1 + this.stroll;
      const wide = hull.reach + 1.1 + 0.4 * uneven(sea.time * 0.4 + seed);
      goal[0] = hull.position[0] + Math.sin(turn) * wide + hull.velocity[0] * 0.9;
      goal[1] = hull.position[1] + 0.35 * uneven(sea.time * 0.5 + seed * 2) + 0.2;
      goal[2] = hull.position[2] + Math.cos(turn) * wide + hull.velocity[2] * 0.9;
      rover.swim(sea, dt, goal, Math.max(3, hull.speed + 1.6), 2.2, hull.position);
      glow = 0.75;
      spread = close ? 1 : 0.6;
    } else {
      if (this.interest < 0) this.interest = Math.min(0, this.interest + dt);
      if (this.interest === 0) this.interest = PATIENCE;
      this.mood = 'idling';
      const lamp = this.lamp(sea.lamps, p);
      if (lamp) {
        // A light with nobody behind it will do, from a little further off.
        const turn = seed * 1.7 + sea.time * 0.11;
        const wide = (lamp.size ?? 0) + 3.8;
        goal[0] = lamp.position[0] + (lamp.direction?.[0] ?? 0) * 5 + Math.sin(turn) * wide;
        goal[1] = lamp.position[1] + (lamp.direction?.[1] ?? 0) * 5 + 0.3 * Math.sin(turn * 3);
        goal[2] = lamp.position[2] + (lamp.direction?.[2] ?? 0) * 5 + Math.cos(turn) * wide;
        rover.swim(sea, dt, goal, 2.4, 1.4, lamp.position);
        glow = 0.6;
        spread = 0.8;
      } else if (this.partner?.with.mood === 'idling') {
        const { first, with: other } = this.partner;
        // Round one another with a body's length between them, and a little closer every time.
        const [a, b] = first ? [this, other] : [other, this];
        a.haunt(sea, goal);
        const mid = apart(a.rover.position, b.rover.position) > 6 ? 0.4 : 1;
        const turn = sea.time * 0.75 + (first ? 0 : Math.PI);
        const wide = 1.5 + 0.35 * uneven(sea.time * 0.31);
        goal[0] += Math.sin(turn) * wide * mid;
        goal[1] += 0.45 * Math.sin(turn * 0.5 + (first ? 0 : 1));
        goal[2] += Math.cos(turn) * wide * mid;
        rover.swim(sea, dt, goal, 2.2, 2, other.rover.position);
        // First one shows all it has, and then the other.
        const shows = Math.sin(sea.time * 0.9 + (first ? 0 : Math.PI)) > 0;
        glow = shows ? 1.3 : 0.25;
        spread = shows ? 1 : 0.1;
      } else rover.swim(sea, dt, this.haunt(sea, goal), 1.1, 0.9);
    }
    for (const one of around.hulls) rover.keepOff(one.position, one.reach + 0.55);
    if (visitor.near && !visitor.craft) rover.keepOff(visitor.position, 1.5);
    const ease = 1 - Math.exp(-3 * dt);
    this.glow += (glow - this.glow) * ease;
    this.spread += (spread - this.spread) * ease;
    rover.stroke(dt, 2.6, 3);
  }

  /** The explorer themselves, for one that knows them, or null. */
  private somebody({ visitor }: Sea, p: Vec3): Hull | null {
    if (!visitor.near || visitor.craft || this.familiar.known < KNOWS) return null;
    if (visitor.speed > 3 || apart(p, visitor.position) > SPOTS) return null;
    const { friend } = this;
    friend.position = visitor.position;
    friend.velocity = visitor.velocity;
    friend.speed = visitor.speed;
    friend.noise = visitor.noise;
    return friend;
  }

  private nearest(hulls: readonly Hull[], p: Vec3): Hull | null {
    let best: Hull | null = null;
    let least = HULL;
    for (const hull of hulls) {
      const far = apart(hull.position, p);
      if (far >= least) continue;
      least = far;
      best = hull;
    }
    return best;
  }

  private lamp(lamps: readonly Lamp[], p: Vec3): Lamp | null {
    let best: Lamp | null = null;
    let least = LAMP;
    for (const lamp of lamps) {
      const far = apart(lamp.position, p);
      if (far >= least || lamp.metres <= 0) continue;
      least = far;
      best = lamp;
    }
    return best;
  }
}

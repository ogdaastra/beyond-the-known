import type { Vec3, Whistle } from '../contracts';
import type { Point } from './round';
import { ease } from './sea';

/** Something that matters to an animal, and how far off it starts to. */
export interface Presence {
  readonly position: Vec3;
  readonly reach: number;
}

/** A vehicle in the water, whether or not anybody is in it. */
export interface Hull extends Presence {
  readonly id: number;
  readonly velocity: Vec3;
  readonly speed: number;
  /** Motors, from 0 to 1. Nothing at all from one that is parked. */
  readonly noise: number;
}

/** Somebody has whistled, and from where. */
export interface Whistled {
  readonly call: Whistle;
  readonly position: Vec3;
}

/** Something left in place to be noticed instead of whoever left it. */
export interface Lure extends Presence {
  readonly kind: 'light' | 'hum';
}

/** What an animal knows about the weather, and about everything that is not the explorer. */
export interface Around {
  /** Fast animals that eat smaller ones. */
  readonly hunters: readonly Presence[];
  /** Points along anything too large to share the water with. */
  readonly giants: readonly Presence[];
  /** Places that somebody is keeping, and how far they reach. */
  readonly guards: readonly Presence[];
  readonly hulls: readonly Hull[];
  readonly lures: readonly Lure[];
  /** Alarms that other animals gave a moment ago. */
  readonly alarms: readonly Presence[];
  /** Whistles that were let out a moment ago. Each says so in one frame only (ear.ts). */
  readonly whistles: readonly Whistled[];
  /** How rough it is up above, from 0 to 1. */
  readonly storm: number;
  /** 1 as thunder arrives, and nothing a second or two later. */
  readonly clap: number;
  /** From 0 to 1 in the lull before a storm, and 1 until it is over. */
  readonly omen: number;
  /** How much food a storm has left in the water, once it is over. */
  readonly stirred: number;
  /** Is there nothing solid between here and the explorer? */
  sees(at: Vec3): boolean;
  /** How much of a cold layer there is between here and the explorer, from 0 to 1. */
  veil?(at: Vec3): number;
  /** Moves a goal back to the side of a cold layer that somebody is on already. */
  keep?(at: Vec3, goal: Point): void;
}

export const nobody: Around = {
  hunters: [],
  giants: [],
  guards: [],
  hulls: [],
  lures: [],
  alarms: [],
  whistles: [],
  storm: 0,
  clap: 0,
  omen: 0,
  stirred: 0,
  sees: () => true,
};

/** Metres down to which a storm is as bad as it is on top, and at which nobody knows of it. */
const ROUGH = 14;
const UNMOVED = 42;
/** How much of the weather there is at this height, from 0 to 1. The deep never hears of any. */
export const felt = (y: number): number => 1 - ease(-y, ROUGH, UNMOVED);

/** Some know of a storm a little sooner than others. `nerve` is from 0 to 1. */
export const dread = ({ omen }: Around, y: number, nerve: number): number =>
  omen > 0 ? ease(omen, 0.05 + 0.4 * nerve, 0.3 + 0.4 * nerve) * felt(y) : 0;

/** The nearest of them that reaches this point. `more` widens every reach, or narrows it. */
export function within<T extends Presence>(
  [x, y, z]: Vec3,
  list: readonly T[],
  more = 0,
  pick?: (one: T) => boolean,
): T | null {
  let best: T | null = null;
  let least = Infinity;
  for (const one of list) {
    if (pick && !pick(one)) continue;
    const [px, py, pz] = one.position;
    const far = Math.hypot(px - x, py - y, pz - z);
    if (far >= least || far >= one.reach + more) continue;
    least = far;
    best = one;
  }
  return best;
}

/** Only what hums. */
export const humming = ({ kind }: Lure): boolean => kind === 'hum';
/** Metres at which something left in place is worth more attention than whoever left it. */
const DIVERTS = 13;
export function diversion(p: Vec3, lures: readonly Lure[]): Lure | null {
  const near = within(p, lures);
  if (!near) return null;
  const [x, y, z] = near.position;
  return Math.hypot(x - p[0], y - p[1], z - p[2]) < DIVERTS ? near : null;
}

/** Put `out` `metres` beyond `p`, straight away from `from`. */
export function away(out: Point, p: Vec3, from: Vec3, metres: number): Point {
  const dx = p[0] - from[0];
  const dz = p[2] - from[2];
  const far = Math.hypot(dx, dz);
  const k = metres / Math.max(0.05, far);
  // Straight overhead there is no way that is away. Any will do.
  out[0] = p[0] + (far > 0.05 ? dx * k : metres);
  out[1] = p[1];
  out[2] = p[2] + (far > 0.05 ? dz * k : 0);
  return out;
}

/** Alarms arrive in the middle of a frame. Everybody hears them in the next one. */
export class Alarms {
  readonly now: Presence[] = [];
  private readonly next: Presence[] = [];

  hear(position: Vec3, reach: number): void {
    if (this.next.length < 8) this.next.push({ position, reach });
  }

  turn(): void {
    this.now.length = 0;
    this.now.push(...this.next);
    this.next.length = 0;
  }

  clear(): void {
    this.now.length = this.next.length = 0;
  }
}

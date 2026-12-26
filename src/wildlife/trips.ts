import type { Vec3 } from '../contracts';
import { chance } from './land';
import type { Point } from './round';
import { clamp } from './sea';

const { floor, hypot, sin } = Math;
/** Seconds that a shoal spends in each place, the way there included. */
export const SPELL = 130;
/** Metres a second on the way. */
const PACE = 1.5;
/** How often they go somewhere when they could, by turns. */
const GOES = 0.8;

/**
 * Somewhere worth going: a herd to pick clean, a cloud of small life to feed in, open water with
 * nothing special about it, a dead animal, or a spot that has something hungry or cross beside it.
 */
export interface Stop {
  readonly kind: 'herd' | 'bloom' | 'water' | 'remains' | 'hole' | 'post';
  /** Where to be. It may move, and null is a place that is not to be had just now. */
  at(): Vec3 | null;
  /** How far they stray from it. */
  readonly range: number;
  /** Only by day, or only in the dark. */
  readonly when?: 'day' | 'night';
}

/** Where a shoal is on its rounds. */
export interface Leg {
  /** What it is at, or on its way to or from, or null at home. */
  readonly stop: Stop | null;
  /** It is there, and not under way. */
  readonly there: boolean;
}

/**
 * The rounds of one shoal: home, somewhere, and home again. They depend on the planet's hour and on
 * nothing else, so a shoal is out whether or not anybody sees it leave. The same hour is never
 * asked about twice in a real game, so nothing about it is saved.
 */
export class Trip {
  constructor(
    readonly home: Vec3,
    readonly stops: readonly Stop[],
    private readonly seed: number,
    /** Whether there is open water all the way from home. */
    private readonly open: (stop: Stop, at: Vec3) => boolean = () => true,
  ) {}

  /** Where they go in one spell. Every other one is spent at home. */
  private pick(n: number, dark: boolean): { stop: Stop; at: Vec3 } | null {
    if (n % 2 === 0) return null;
    const { stops, seed, open } = this;
    if (chance(n * 1.37 + seed * 7.1) > GOES) return null;
    const first = floor(chance(n * 2.93 + seed * 3.3) * stops.length);
    for (let i = 0; i < stops.length; i++) {
      const stop = stops[(first + i) % stops.length];
      if (!stop || (stop.when && (stop.when === 'night') !== dark)) continue;
      const at = stop.at();
      if (at && open(stop, at)) return { stop, at };
    }
    return null;
  }

  where(hour: number, dark: boolean, out: Point): Leg {
    const { home, seed } = this;
    // No two shoals set out together.
    const spells = hour / SPELL + chance(seed * 5.7) * 2 + 2;
    const n = floor(spells);
    const goes = n % 2 === 1;
    const pick = this.pick(goes ? n : n - 1, dark);
    for (const k of [0, 1, 2] as const) out[k] = home[k];
    if (!pick) return { stop: null, there: true };
    const { stop, at } = pick;
    const far = hypot(at[0] - home[0], at[1] - home[1], at[2] - home[2]);
    const t = clamp(((spells - n) * SPELL * PACE) / Math.max(1, far));
    const gone = goes ? t : 1 - t;
    for (const k of [0, 1, 2] as const) out[k] += (at[k] - home[k]) * gone;
    // Not as straight as a string.
    const bow = 0.12 * far * sin(gone * Math.PI) * (chance(n + seed) - 0.5);
    const flat = Math.max(1, hypot(at[0] - home[0], at[2] - home[2]));
    out[0] += ((at[2] - home[2]) / flat) * bow;
    out[2] -= ((at[0] - home[0]) / flat) * bow;
    return gone > 0 ? { stop, there: goes && t >= 1 } : { stop: null, there: true };
  }
}

/** Metres between two looks at the bed along a way. */
const LOOKS = 5;
/** The bed has to be this far down all along, or there is no room for a shoal over it. */
const ROOM = -4.4;

/** Whether a shoal can swim from one place to another. Null while some of the bed is not there yet. */
export function passable(
  floorAt: (x: number, z: number) => number | null,
  a: Vec3,
  b: Vec3,
): boolean | null {
  const far = hypot(b[0] - a[0], b[2] - a[2]);
  const count = Math.max(1, Math.ceil(far / LOOKS));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const bed = floorAt(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t);
    if (bed === null) return null;
    if (bed > ROOM) return false;
  }
  return true;
}

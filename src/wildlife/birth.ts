import type { Drawn } from './herd';
import { ALL_OFF, TALL, WIDE } from './brood-egg';
import type { Point } from './round';
import { ease } from './sea';

const { exp, hypot, sin } = Math;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Seconds after it was picked up at which it knocks, each time a little harder than before. */
const KNOCKS = [1.7, 2.9, 3.8, 4.6, 5.3, 5.9, 6.5, 7, 7.4, 7.7] as const;
/** When the first piece comes off, and when the rest of the shell drops away. */
export const OPENS = 8;
const DROPS = 17;
/** It puts its head out, opens its eyes, and pricks up its ears. */
const [RISES, SEES, HEARS] = [10.4, 13, 14.6] as const;
/** It comes closer to look at who that is, and then it knows where it wants to be. */
const NUZZLES = 19;
export const BORN = 24.6;
/** The same for one that was only picked up out of its bed. */
export const HELD = 7;

type Said = 'knock' | 'crack' | 'shards' | 'chirp' | 'purr' | 'glad' | 'ask' | 'munch';
/** What is heard, and when. */
const says: readonly (readonly [at: number, what: Said])[] = [
  ...KNOCKS.map((at) => [at, 'knock'] as const),
  ...KNOCKS.slice(2).map((at) => [at + 0.04, 'crack'] as const),
  [OPENS, 'crack'],
  ...([OPENS + 0.5, OPENS + 1.4, OPENS + 2.4] as const).map((at) => [at, 'shards'] as const),
  [11.6, 'ask'],
  [HEARS + 0.4, 'chirp'],
  [DROPS + 0.35, 'shards'],
  [DROPS + 0.9, 'chirp'],
  [NUZZLES + 0.6, 'purr'],
  [22.9, 'glad'],
];
const cuddles: readonly (readonly [at: number, what: Said])[] = [
  [0.8, 'chirp'],
  [2.2, 'purr'],
  [6.2, 'glad'],
];

/** How the shell is, `t` seconds after somebody picked it up. */
export function shellAt(t: number): { crack: number; off: number; jolt: number } {
  let [crack, jolt] = [0, 0];
  for (const [i, at] of KNOCKS.entries()) {
    if (t < at) break;
    crack += ease(t, at, at + 0.14) / KNOCKS.length;
    jolt += (0.03 + 0.006 * i) * exp(-(t - at) * 8) * sin((t - at) * 44);
  }
  const off = t < OPENS ? -1 : t < DROPS ? t - OPENS : ALL_OFF + (t - DROPS);
  return { crack, off, jolt };
}

/** How whoever was in it holds itself. */
export interface Small {
  /** Metres from the middle of the shell: up, and towards whoever holds it. */
  up: number;
  near: number;
  /** How far it has turned round to them, and how steeply it looks up. */
  faces: number;
  climbs: number;
  shut: number;
  ears: number;
  tilt: number;
  tuck: number;
  watches: boolean;
  glow: number;
}

/** The same for the small one, which nobody sees until it opens. */
export function smallAt(t: number): Small {
  const up = ease(t, RISES, RISES + 1.8);
  const free = ease(t, DROPS + 0.1, DROPS + 1);
  const near = ease(t, NUZZLES, NUZZLES + 1.6) * (1 - ease(t, 22.4, 23.6));
  // Two goes at it. The light is a surprise.
  const sees = 0.55 * ease(t, SEES - 1.1, SEES - 0.8) * (1 - ease(t, SEES - 0.6, SEES - 0.35));
  const open = Math.max(sees, ease(t, SEES, SEES + 0.7));
  return {
    up: mix(mix(-0.05, 0.07, up), 0.005, free) + 0.012 * near * sin(t * 2.6),
    near: 0.12 * near,
    faces: up,
    climbs: mix(mix(0.1, 0.62, up), 0.2, free),
    shut: 1 - open * (1 - 0.9 * near * (0.5 + 0.5 * sin(t * 1.7 - 1))),
    ears: mix(-0.9, 0.85, ease(t, HEARS, HEARS + 0.35)) - 0.8 * near,
    tilt: 0.3 * ease(t, 15.2, 15.7) * (1 - ease(t, 16.6, 17)) + 0.26 * near * sin(t * 2.1),
    tuck: mix(1, 0.45, free),
    watches: t > SEES + 0.4,
    glow: 0.35 + 0.35 * open + 0.3 * near,
  };
}

/** One that is already out, and has been picked up out of its bed. */
export function cuddledAt(t: number): Small {
  const near = ease(t, 1.9, 2.9) * (1 - ease(t, 5.4, 6.2));
  return {
    up: 0.005 + 0.01 * near * sin(t * 2.6),
    near: 0.1 * near,
    faces: ease(t, 0.3, 1.2),
    climbs: 0.2,
    shut: Math.max(1 - ease(t, 0.5, 1), 0.92 * near),
    ears: mix(-0.3, 0.9, ease(t, 0.8, 1.2)) - 0.9 * near,
    tilt: 0.3 * near * sin(t * 1.9),
    tuck: 0.45,
    watches: t > 0.8,
    glow: 0.5 + 0.3 * near,
  };
}

/** Everything that is heard between two moments of it. */
export function saidIn(from: number, to: number, born: boolean): Said[] {
  return (born ? cuddles : says).filter(([at]) => at > from && at <= to).map(([, what]) => what);
}

/** Half of what is held at that moment, across and upright. */
export function girthAt(t: number, born: boolean): readonly [number, number] {
  return born || t > DROPS + 0.15 ? [0.066, 0.062] : [WIDE, TALL];
}

/** Which way it lies, seen from somebody who faces along `front`. */
export function lies({ faces, climbs }: Small, front: Drawn['nose'], out: Point): Point {
  // Curled up it lies across, and then it comes round to them.
  const [ax, az] = [front[2], -front[0]];
  const x = mix(ax, -front[0], faces);
  const z = mix(az, -front[2], faces);
  const flat = hypot(x, z) || 1;
  const long = hypot(1, climbs);
  out[0] = x / flat / long;
  out[1] = climbs / long;
  out[2] = z / flat / long;
  return out;
}

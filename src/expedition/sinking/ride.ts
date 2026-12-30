import type { Glow } from '../habitat-view';

/** How a home hangs in the water: metres from where it stands, and radians about each axis. */
export interface Pose {
  x: number;
  y: number;
  z: number;
  pitch: number;
  yaw: number;
  roll: number;
}

/** Something that happens at one moment on the way. */
export interface Moment {
  readonly at: number;
  /** What is heard, how loud, and from which side of the home, in radians. */
  readonly cue?: string;
  readonly volume?: number;
  readonly side?: number;
  /** How hard it goes through the floor, from 0 to 1. */
  readonly jolt?: number;
  /** Sand comes out of the ceiling, from 0 to 1. */
  readonly sand?: number;
}

/** One part of the way, from 0 to `seconds`. */
export interface Leg {
  readonly seconds: number;
  readonly moments: readonly Moment[];
  pose(time: number, into: Pose): Pose;
  /** Null for the lamps as they are. */
  glow(time: number): Glow | null;
  /** How much of the light of the sea is shut out, from 0 to 1. */
  murk(time: number): number;
}

const { abs, cos, exp, max, min, PI, sin, sqrt } = Math;
const clamp = (x: number, low = 0, high = 1) => max(low, min(high, x));
export const ramp = (x: number, from: number, to: number): number => {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const DEGREE = PI / 180;

export const level = (): Pose => ({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 });

/** The same numbers every time for the same journey. */
function dice(seed: number): (from: number, to: number) => number {
  let state = (seed * 7919 + 17) >>> 0;
  return (from, to) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return from + ((to - from) * (state >>> 8)) / 0x1000000;
  };
}

/** What each jolt still does to the floor a while later. It never adds up to more than one. */
function shaken(moments: readonly Moment[], time: number): number {
  let sum = 0;
  for (const { at, jolt = 0 } of moments) {
    const since = time - at;
    if (jolt && since >= 0 && since < 2.4) sum += jolt * exp(-since / 0.42);
  }
  return min(1, sum);
}

/** Moments at which the cables part, and how far the home leans over after each. */
const CABLES = [3.4, 5.3, 6.6] as const;
const FREE = 7.1;
/** How long it takes to come loose, and from when on the sea is black. */
export const CAST = 17;
const [DARKENS, BLACK] = [10.8, 15.2];
/** From when on nothing holds it, and from when on it is far from the plants round its feet. */
export const [LOOSE, CLEAR] = [CABLES[2] + 0.08, BLACK] as const;

/** The cables part one by one, the home comes off the bottom and goes over the edge into the dark. */
export function casting(seed: number, rises: boolean): Leg {
  const roll = dice(seed);
  const way = roll(0, 2 * PI);
  const lean = roll(0, 1) < 0.5 ? -1 : 1;
  const moments: Moment[] = [
    { at: 0.15, cue: 'plug_out', volume: 1 },
    { at: 1.7, cue: 'home_groan', volume: 0.6, side: way },
    ...CABLES.map((at, i): Moment => ({
      at,
      cue: 'cable_parts',
      volume: 0.8 + 0.1 * i,
      side: way + i * 2.1,
      jolt: 0.45 + 0.2 * i,
      sand: 0.35 + 0.2 * i,
    })),
    { at: FREE + 0.2, cue: 'home_lifts', volume: 1 },
    { at: 8.9, cue: 'home_groan', volume: 1, side: way + 1 },
    { at: 11.4, cue: 'home_creak', volume: 0.8, side: way + 3 },
    { at: 13.2, cue: 'power_low', volume: 1 },
    { at: 14.1, cue: 'home_groan', volume: 1, side: way + 4 },
    { at: 15.6, cue: 'power_out', volume: 1 },
  ];
  return {
    seconds: CAST,
    moments,
    pose(time, into) {
      const free = max(0, time - FREE);
      const loose = ramp(time, FREE, FREE + 4);
      // It rocks as each cable lets go of its own corner, and settles again.
      const tugs = CABLES.reduce((sum, at, i) => {
        const since = time - at;
        if (since < 0) return sum;
        const over = (0.9 + 0.5 * i) * (i % 2 ? -1 : 1);
        return (
          sum + over * (1 - exp(-since / 0.18)) * (1 + 0.5 * exp(-since / 0.7) * cos(since * 7))
        );
      }, 0);
      const shake = shaken(moments, time);
      into.y = rises
        ? 0.16 * free ** 2.2
        : 1.7 * ramp(time, FREE, FREE + 3.2) - 0.07 * max(0, free - 3.4) ** 2;
      // The weed outside must not come through the walls while there is light to see it by.
      const drift = 0.7 * ramp(time, FREE + 1, 14) + 0.9 * max(0, time - BLACK) ** 2;
      into.x = cos(way) * drift;
      into.z = sin(way) * drift;
      into.roll =
        DEGREE *
        (tugs * lean * (1 - 0.5 * loose) +
          loose * (6.5 * sin(free * 0.52 - 0.3) + 1.2 * sin(free * 1.3)) * lean +
          0.7 * shake * sin(time * 34));
      into.pitch =
        DEGREE *
        (0.55 * tugs * (1 - loose) +
          loose * 5.4 * sin(free * 0.41 + 0.2) +
          0.6 * shake * sin(time * 29 + 1));
      into.yaw = lean * DEGREE * (5 * ramp(time, FREE, 15) + 7 * max(0, time - BLACK) ** 2);
      into.y += 0.018 * shake * sin(time * 41);
      return into;
    },
    glow(time) {
      if (time > 15.6) return 'dead';
      if (time > 13.2) return 'low';
      // They flicker each time that a cable goes.
      for (const at of CABLES) {
        const since = time - at;
        if (since > 0.05 && since < 0.16) return 'out';
        if (since > 0.24 && since < 0.31) return 'out';
      }
      return null;
    },
    murk: (time) => ramp(time, DARKENS, BLACK),
  };
}

/** Metres in a second that a home goes down, and the fewest and most seconds that it does. */
const SINKS = 4.4;
export const LONGEST = 40;
const SHORTEST = 13;
/** The highest that it can be over the place where it lands when it comes into view. */
export const HIGHEST = SINKS * LONGEST;
/** Metres in a second at which it meets the bottom, and at which it settles on it coming home. */
const [LANDS, SETTLES] = [2.1, 0.5];
/** Seconds of utter dark, and how far along the way they begin. */
const DEAD = 2.6;
const DIES = 0.58;

/** Down the last of the water, `metres` of it, as far as the bottom. `gently` on the way home. */
export function falling(seed: number, metres: number, gently: boolean): Leg {
  const roll = dice(seed + 77);
  const seconds = gently ? 15 : clamp(metres / SINKS, SHORTEST, LONGEST);
  const lean = roll(0, 1) < 0.5 ? -1 : 1;
  const ends = gently ? SETTLES : LANDS;
  const dies = seconds * DIES;
  const scrape = seconds * 0.8;
  const moments: Moment[] = [];
  if (!gently) {
    moments.push(
      { at: dies, cue: 'home_struck', volume: 0.9, side: roll(0, 6), jolt: 0.75, sand: 0.8 },
      { at: dies + 0.1, cue: 'power_out', volume: 1 },
      { at: dies + DEAD, cue: 'lamp_click', volume: 1 },
    );
    if (seconds > 18)
      moments.push({
        ...{ at: scrape, cue: 'home_scrapes', volume: 0.8, side: roll(0, 6) },
        ...{ jolt: 0.35, sand: 0.4 },
      });
  }
  const last = gently ? 0.3 : 1;
  moments.push({ at: seconds, cue: 'home_lands', volume: last, jolt: last, sand: last });
  // It complains all the way, and never twice at the same distance.
  for (let at = roll(1, 2.2), i = 0; at < seconds - 2; at += roll(3, 5.4), i++)
    if (!moments.some((other) => abs(other.at - at) < 1.4))
      moments.push({
        ...{ at, cue: i % 3 === 1 ? 'home_creak' : 'home_groan' },
        ...{ volume: roll(0.55, 1) * (gently ? 0.5 : 1), side: roll(0, 6) },
      });
  moments.sort((a, b) => a.at - b.at);
  const calm = gently ? 0.35 : 1;
  const [first, second] = [roll(0, 6), roll(0, 6)];
  return {
    seconds,
    moments,
    pose(time, into) {
      const left = clamp(1 - time / seconds);
      const shake = shaken(moments, time);
      // Straight on for nearly all of the way. It still moves as it meets the bottom.
      const slow = (ends * seconds) / max(metres, 1);
      into.y =
        metres * (gently ? left * left * (1 - slow) + left * slow : left ** (1 + 0.12 * left));
      const free = sqrt(left);
      into.x =
        calm * free * 1.6 * (sin(time * 0.31 + first) - sin(seconds * 0.31 + first) * (1 - left));
      into.z =
        calm * free * 1.4 * (sin(time * 0.27 + second) - sin(seconds * 0.27 + second) * (1 - left));
      const loose = min(1, left * 6);
      into.roll =
        DEGREE *
        (calm * loose * (5.5 * sin(time * 0.47 + first) + 2.4 * sin(time * 0.21) * lean) +
          0.9 * shake * sin(time * 34));
      into.pitch =
        DEGREE *
        (calm * loose * (4.6 * sin(time * 0.36 + second) + 1.2 * sin(time * 0.9)) +
          0.8 * shake * sin(time * 29 + 1));
      into.yaw = lean * calm * left * left * 38 * DEGREE;
      into.y += 0.02 * shake * sin(time * 41);
      return into;
    },
    glow(time) {
      if (gently) return time < 1.5 ? 'low' : null;
      if (time >= seconds) return 'dead';
      const since = time - dies;
      if (since > 0 && since < DEAD) return 'dead';
      if (since > DEAD && since < DEAD + 0.5) return since % 0.2 < 0.1 ? 'out' : 'dead';
      return time < 1.4 ? 'dead' : 'out';
    },
    murk: (time) => 1 - ramp(time, 0.4, 5),
  };
}

/** Seconds that nobody sees anything at all after it has hit the bottom. */
export const OUT_COLD = 3.4;
/** Until its lamps are back, and until what it stirred up lies on the bottom again. */
export const [LAMPS, CLEARS] = [9.5, 17] as const;

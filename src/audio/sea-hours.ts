import type { Vec3 } from '../contracts';
import { Drops, type Fall } from './drops';
import { lays } from './field';
import type { Library } from './library';
import { Strand } from './strand';

/** What the hour is to whatever lives in the sea: how much of each there is, from 0 to 1. */
export interface SeaHours {
  readonly dusk: number;
  readonly night: number;
  readonly dawn: number;
}

const { cos, exp, max, min, PI, random, sin, sqrt } = Math;
const ease = (value: number, from: number, to: number) => {
  const t = max(0, min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * On Earth a reef is loudest just after the sun has gone and just before it comes, and louder all
 * night than by day. `height` is the sine of the sun's height, and `rising` is from midnight to noon.
 * It goes by the sun and not by the light, so a storm at noon does not wake anybody.
 */
export function seaHours(height: number, rising: boolean): SeaHours {
  const night = 1 - ease(height, -0.26, 0);
  return rising
    ? { dusk: 0, night, dawn: ease(height, -0.24, -0.02) * (1 - ease(height, 0.1, 0.32)) }
    : { dusk: (1 - ease(height, -0.02, 0.2)) * ease(height, -0.36, -0.12), night, dawn: 0 };
}

/** How much lives in each of the seas. Reefs are full of it. Nobody under the land knows an hour. */
const crowds: Readonly<Record<string, number>> = {
  arrival_basin: 1,
  submerged_ruins: 0.85,
  drowned_expanse: 0.6,
  the_fracture: 0.55,
  silent_city: 0.5,
};
export const crowdOf = (region: string) => crowds[region] ?? 0;

/** Metres down to which all of them live, and in which most of the rest is gone. */
const HIGH = 12;
const FEWER = 34;
export const livesAt = (depth: number) => exp(-max(0, depth - HIGH) / FEWER);

const LOUD = { dusk: 1.05, night: 0.12, call: 1.6, chirp: 1 } as const;
/** Calls in a second. At night one here and one there, and in the morning everybody at once. */
const CALLS = { dusk: 1, night: 0.8 } as const;
const CHIRPS = 5;
/** Metres. None of them is ever right beside somebody, because then there would have to be a fish. */
const NEAREST = 5;
const FARTHEST = 34;

/** Somewhere round them, more often further off, and not much above or below. */
function about(pace: number): Fall {
  const [turn, lift] = [2 * PI * random(), 0.7 * random() - 0.42];
  const far = NEAREST + (FARTHEST - NEAREST) * sqrt(random());
  const flat = far * sqrt(1 - lift * lift);
  const way: Vec3 = [sin(turn) * flat, lift * far, -cos(turn) * flat];
  return { way, near: NEAREST, pace };
}

/** Everybody who can be heard in the sea and never seen, and who keeps hours. */
export class SeaHoursVoice {
  private readonly dusk: Strand;
  private readonly night: Strand;
  private readonly calls: Drops;
  private readonly chirps: Drops;

  constructor(context: BaseAudioContext, library: Library, output: AudioNode) {
    const lay = lays.sea;
    this.dusk = new Strand(context, library, 'world/sea-dusk-1', output, { lay });
    this.night = new Strand(context, library, 'world/sea-night-1', output, { lay, pace: 0.86 });
    const calls = [1, 2, 3, 4, 5, 6].map((n) => `world/sea-calls-${String(n)}`);
    this.calls = new Drops(context, library, calls, output, 1.2);
    this.chirps = new Drops(context, library, 'world/sea-chirps-1', output, 0.5);
  }

  /** Call a few times a second. `alive` is how many of them there are here, from 0 to 1. */
  set({ dusk, night, dawn }: SeaHours, alive: number): void {
    this.dusk.set(LOUD.dusk * alive * dusk, 2);
    // In the morning they stop one after the other, as the others begin.
    const left = night * (1 - 0.7 * dawn);
    this.night.set(LOUD.night * alive * left, 2);
    this.calls.fall(max(CALLS.dusk * dusk, CALLS.night * left), LOUD.call * sqrt(alive), () =>
      about(0.92),
    );
    this.chirps.fall(CHIRPS * dawn, LOUD.chirp * alive * sqrt(dawn), () => about(1.55));
  }
}

import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, noise, type FieldSound } from './field-sounds';

const { sin } = Math;

/** Seconds before a hum begins again from the start. */
const LONG = 10;

/**
 * Air or water moving over something hollow. It is a crowd of near notes that drift in and out of
 * step, so it swells and thins with no pattern to it. Every note goes round a whole number of times,
 * so the end runs into the start.
 */
const hollow = (note: number, seed: number, gain: number, caption?: string): FieldSound => ({
  seconds: LONG,
  gain,
  rate: 8000,
  loops: true,
  ...(caption && { caption }),
  voice: () => {
    const random = noise(seed);
    for (let i = 0; i < 4; i++) random();
    const crowd = [
      [1, 0.055, 9, 1],
      [2, 0.05, 5, 0.34],
      [3.01, 0.06, 4, 0.16],
      [4.6, 0.09, 3, 0.07],
    ].flatMap(([times = 1, spread = 0, count = 0, level = 0]) =>
      Array.from({ length: count }, () => {
        const off = random();
        const turns = Math.round(note * times * (1 + spread * off) * LONG);
        return [(TAU * turns) / LONG, random() * TAU, level * (1 - 0.6 * off * off)] as const;
      }),
    );
    return (t) => {
      let sum = 0;
      for (const [pace, start, level] of crowd) sum += level * sin(pace * t + start);
      return sum;
    };
  },
});

/** What the open air and the open water say, where there used to be a bare tone. */
export const signalSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map(
  Object.entries({
    high_wind: hollow(123, 3491, 0.02),
    red_wind: hollow(92.5, 3499, 0.019),
    under_hill: hollow(61.7, 3511, 0.018),
    trench_water: hollow(51.75, 3517, 0.032),
    shelf_water: hollow(69, 3527, 0.024),
    water_current: hollow(92, 3529, 0.034, 'A low current hums.'),
    basin_air: hollow(82, 3533, 0.018),
    range_hum: hollow(110, 3539, 0.05),
  } satisfies Record<string, FieldSound>).map(([cue, sound]) => [audioCueId(cue), sound]),
);

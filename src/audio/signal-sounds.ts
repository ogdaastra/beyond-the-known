import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, hit, noise, partials, ring, type FieldSound } from './field-sounds';

const { max, min, sin } = Math;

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

/** Breath in a wide pipe: the note, the air that makes it, and two pipes that do not quite agree. */
const pipe =
  (note: number, seconds: number, attack: number, seed: number): FieldSound['voice'] =>
  () => {
    const random = noise(seed);
    const air = ring(note * 3, note * 0.7);
    const mouth = ring(note * 6.1, note * 3);
    return (t, dt) => {
      const work = random();
      const swell =
        min(1, t / attack) ** 1.6 * max(0, 1 - max(0, t - attack) / (seconds - attack)) ** 1.5;
      let sum = 0;
      for (const [times, level] of [
        [1, 1],
        [2, 0.55],
        [3, 0.32],
        [4, 0.12],
        [5, 0.1],
      ] as const)
        sum +=
          level *
          (sin(TAU * note * times * t) + 0.7 * sin(TAU * (note * times * 1.0024 + 0.21) * t));
      return swell * (sum + air(work, dt) * 3 + mouth(work, dt) * 0.8 * min(1, t / 0.4));
    };
  };

/** The bracelet's own voice: a small reed, a little out of breath, from one note to another. */
const reed =
  (from: number, to: number, seconds: number, seed: number): FieldSound['voice'] =>
  () => {
    const random = noise(seed);
    const air = ring(2300, 1500);
    let phase = 0;
    let shake = 0;
    return (t, dt) => {
      const work = random();
      shake += (work - shake) * dt * 30;
      const along = t / seconds;
      phase +=
        TAU * from * (to / from) ** (along * along * (3 - 2 * along)) * (1 + 0.5 * shake) * dt;
      const press = min(1, t / 0.05) * max(0, 1 - along) ** 0.7;
      const tone =
        sin(phase) + 0.45 * sin(2 * phase) + 0.38 * sin(3 * phase) + 0.12 * sin(5 * phase);
      return press * (tone * (0.86 + 0.14 * sin(TAU * 13 * t)) + 0.5 * air(work, dt));
    };
  };

/** A small bar of metal under a felt hammer. Its upper notes are not in tune, as those of a bar are not. */
const bar =
  (note: number, long: number, seed: number): FieldSound['voice'] =>
  () => {
    const random = noise(seed);
    const felt = ring(900, 700);
    const metal = partials([
      [note, 0.6, long],
      [note * 1.003, 0.35, long * 0.8],
      [note * 2.756, 0.22, long * 0.32],
      [note * 5.404, 0.08, long * 0.12],
    ]);
    return (t, dt) => metal(t) * min(1, t / 0.002) + felt(random() * hit(t, 0, 0.006), dt) * 2.4;
  };

/** What the suit, the old machines and the open air say, where there used to be a bare tone. */
export const signalSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map(
  Object.entries({
    journal_entry: {
      ...{ seconds: 0.7, gain: 0.13, vary: 0.012, caption: 'A clear chime.' },
      voice: bar(523.25, 0.16, 3401),
    },
    breath_full: {
      ...{ seconds: 0.6, gain: 0.1, caption: 'Breath restored · clear chime.' },
      voice: bar(587.33, 0.13, 3407),
    },
    range_pulse: {
      ...{ seconds: 0.9, gain: 0.22, vary: 0.02, caption: 'A pulse sounds.' },
      voice: () => {
        const random = noise(3413);
        const stone = ring(330, 14);
        const knock = ring(690, 90);
        const after = partials([
          [330, 0.5, 0.2],
          [334, 0.36, 0.24],
          [741, 0.16, 0.09],
        ]);
        return (t, dt) => {
          const work = random();
          return (
            after(t) * min(1, t / 0.004) +
            stone(work * hit(t, 0, 0.012), dt) * 12 +
            knock(work * hit(t, 0, 0.005), dt) * 5
          );
        };
      },
    },
    water_depth: {
      ...{ seconds: 1.5, gain: 0.15, vary: 0.05, caption: 'Deep water · low pulse.' },
      // The weight of the water comes onto the suit: a push, and the seams that take it up.
      voice: () => {
        const random = noise(3433);
        const push = ring(74, 34);
        const chest = ring(210, 80);
        const seam = ring(560, 60);
        return (t, dt) => {
          const work = random();
          const press = min(1, t / 0.18) * hit(t, 0.18, 0.34);
          const creak = Math.abs(sin(TAU * 17 * t * (1 - 0.2 * t))) ** 12 * hit(t, 0.24, 0.22);
          return (
            push(work * press, dt) * 9 +
            chest(work * press, dt) * 9 +
            (t > 0.24 ? seam(work * creak, dt) * 9 : 0)
          );
        };
      },
    },
    breath_low: {
      ...{ seconds: 0.6, gain: 0.09, caption: 'Breath low · falling tone.' },
      voice: reed(392, 220, 0.6, 3449),
    },
    breath_ascent: {
      ...{ seconds: 0.95, gain: 0.08, caption: 'Assisted ascent · rising tone.' },
      voice: reed(196, 587, 0.95, 3457),
    },
    shelf_root: {
      ...{ seconds: 6.5, gain: 0.13, rate: 16000, caption: 'A low chord swells and fades.' },
      voice: pipe(69, 6.5, 0.9, 3461),
    },
    shelf_fifth: { seconds: 5.4, gain: 0.1, rate: 16000, voice: pipe(103.5, 5.4, 1.3, 3463) },
    shelf_octave: { seconds: 4.8, gain: 0.07, rate: 16000, voice: pipe(138, 4.8, 1.9, 3467) },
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

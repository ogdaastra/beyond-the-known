import { audioCueId, type AudioCueId } from '../contracts';
import { hit, noise, ring, TAU, type FieldSound } from './field-sounds';

/** `[seconds from the start, frequency, level, decay]` for each note, in order. */
type Tune = readonly (readonly [number, number, number, number])[];

/** A small tune on something plucked, as a tape remembers it: a little slow, a little unsteady. */
function tape(tune: Tune, seed: number, bright: number) {
  return () => {
    const random = noise(seed);
    const hiss = ring(2600, 1800);
    return (t: number, dt: number) => {
      let sum = 0;
      const drift = 1 + 0.0016 * Math.sin(TAU * 0.7 * t) + 0.0008 * Math.sin(TAU * 4.3 * t);
      for (const [at, frequency, level, decay] of tune) {
        if (at > t) break;
        const age = t - at;
        if (age > decay * 6) continue;
        const turn = TAU * frequency * drift * age;
        const soft = Math.min(1, age / 0.012) * Math.exp(-age / decay) * level;
        sum +=
          soft *
          (Math.sin(turn) +
            bright * Math.sin(turn * 2) * Math.exp(-age / (decay * 0.5)) +
            bright * 0.4 * Math.sin(turn * 3) * Math.exp(-age / (decay * 0.25)));
      }
      return sum + hiss(random(), dt) * 0.05 * Math.min(1, t / 0.4);
    };
  };
}

const note = (step: number) => 220 * 2 ** (step / 12);
/** Steps above low A, a beat at a time. A gap is a rest. */
function line(
  steps: readonly (number | null)[],
  beat: number,
  level: number,
  decay: number,
  from = 0,
): Tune {
  return steps.flatMap((step, i) =>
    step === null ? [] : [[from + i * beat, note(step), level, decay] as const],
  );
}
const together = (...parts: Tune[]): Tune => parts.flat().sort(([a], [b]) => a - b);

/** A walk home in the evening. */
const evening = together(
  line([12, 15, 19, 17, 15, 12, 10, null, 12, 15, 17, 19, 22, 19, 17, null], 0.42, 0.5, 0.7),
  line([10, 12, 15, 14, 12, 10, 7, null, 12, 10, 7, 3, 0], 0.42, 0.46, 0.8, 6.72),
  line([-12, -5, -9, -2, -12, -5, -4, -12], 1.68, 0.42, 1.5),
);
/** Something to dance to, badly, with nobody there to see. */
const kitchen = together(
  line([7, 11, 14, 11, 16, 14, 11, 7, 9, 12, 16, 12, 18, 16, 12, 9], 0.25, 0.42, 0.24),
  line([7, 11, 14, 19, 18, 14, 11, 14, 16, 12, 9, 12, 14, 11, 7, null], 0.25, 0.42, 0.26, 4),
  line([7, 11, 14, 11, 16, 14, 11, 7, 9, 12, 16, 21, 19, 18, 14, 18, 19], 0.25, 0.42, 0.3, 8),
  line(
    [-5, 2, -5, 2, -3, 4, 2, -5, -5, 2, 0, 4, 2, -3, -5, 2, -5, 2, -3, 4, 2, 2, -5],
    0.5,
    0.4,
    0.3,
  ),
);
/** Slow chords, for watching weather. */
const rain = together(
  ...[
    [0, 7, 12, 16],
    [-4, 3, 12, 15],
    [-7, 5, 9, 16],
    [-5, 2, 11, 14],
  ].flatMap((chord, i) => chord.map((step, j) => line([step], 1, 0.36, 2.2, i * 3.4 + j * 0.09))),
  line([null, 24, 23, 19, null, 24, 27, 23, null, 21, 24, 28, 26, 23, 19, null], 0.85, 0.24, 0.9),
);

/** Homes that call from far away, the walk back to them, and the work done inside. */
export const homeSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<AudioCueId, FieldSound>([
  [
    // Steps that settle into a pace and fade, over one warm low note.
    audioCueId('way_home'),
    {
      seconds: 3,
      gain: 0.26,
      caption: 'Steady steps.',
      voice: () => {
        const random = noise(611);
        const ground = ring(120, 80);
        const grit = ring(900, 700);
        const steps = [0.1, 0.62, 1.12, 1.62, 2.12];
        return (t, dt) => {
          let blow = 0;
          for (const at of steps)
            if (t >= at && t < at + 0.2) blow = hit(t, at, 0.03) * (1 - at / 3.2);
          const step = random() * blow;
          const warm = Math.sin(TAU * 98 * t) * 0.16 + Math.sin(TAU * 147 * t) * 0.09;
          return (
            ground(step, dt) * 9 +
            grit(step, dt) * 2.4 +
            warm * Math.min(1, t / 0.8) * Math.max(0, Math.min(1, (2.95 - t) / 1.2))
          );
        };
      },
    },
  ],
  [
    audioCueId('tape_1'),
    {
      seconds: 14.5,
      gain: 0.3,
      carry: 3,
      rate: 16000,
      caption: 'A slow tune.',
      voice: tape(evening, 621, 0.3),
    },
  ],
  [
    audioCueId('tape_2'),
    {
      seconds: 13.5,
      gain: 0.28,
      carry: 3,
      rate: 16000,
      caption: 'A quick tune.',
      voice: tape(kitchen, 631, 0.45),
    },
  ],
  [
    audioCueId('tape_3'),
    {
      seconds: 14.8,
      gain: 0.3,
      carry: 3,
      rate: 16000,
      caption: 'Quiet chords.',
      voice: tape(rain, 641, 0.18),
    },
  ],
]);

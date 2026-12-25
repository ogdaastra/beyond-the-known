import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, hit, noise, partials, ring, type FieldSound } from './field-sounds';
import { CALL_NOTES } from './sounding-life-sounds';
import { arch, valley, type Voice } from './wildlife-sounds';

/** The low E that is called down there. Everything that answers it is a whole number of times as high. */
const CALL = 82.41;

/** A bar as long as a person, hung by its end and struck in the middle, under water. */
const bar = (times: number, caption: string): FieldSound => ({
  seconds: 5.5,
  gain: 0.34,
  carry: 24,
  rate: 16000,
  caption,
  voice: () => {
    const random = noise(4100 + times);
    const root = CALL * times;
    const blow = ring(190 + 40 * times, 130);
    // The upper notes of a bar are not whole numbers, and they are gone at once. What stays is the note.
    const metal = partials([
      [root, 0.62, 1.7],
      [root * 1.003, 0.3, 1.9],
      [root * 2, 0.16, 0.9],
      [root * 2.756, 0.2, 0.26],
      [root * 5.404, 0.1, 0.09],
    ]);
    return (t, dt) =>
      blow(random() * hit(t, 0, 0.011), dt) * 1.6 + metal(t) * arch(t, 0, 0.006, 5.5, 1.2);
  },
});

/** Four notes, each of them held for about a second, with a little breath in it. */
const four =
  (seed: number, breath: number): FieldSound['voice'] =>
  () => {
    const random = noise(seed);
    const air = ring(260, 190);
    const phase = [0, 0, 0, 0];
    return (t, dt) => {
      let sum = 0;
      for (const [i, from] of CALL_NOTES.entries()) {
        const s = t - from;
        if (s < 0 || s > 1.5) continue;
        // It leans up into the note, and lets it fall a little at the end.
        const lean = 1 - 0.035 * Math.exp(-s / 0.09) - 0.02 * Math.max(0, s - 1) ** 2;
        phase[i] = (phase[i] ?? 0) + CALL * (i + 1) * lean * dt;
        const p = TAU * (phase[i] ?? 0);
        const body = Math.sin(p) + 0.34 * Math.sin(2 * p) + 0.15 * Math.sin(3 * p + 0.4);
        const level = arch(s, 0, 0.16, 1.5, 0.75) * (i ? 0.42 : 0.55);
        sum += (body + air(random(), dt) * breath) * level;
      }
      return sum;
    };
  };

/** The call as it comes up a long way through rock, into a metal horn. */
const horn: FieldSound = {
  seconds: 6.4,
  gain: 0.3,
  carry: 5,
  rate: 16000,
  caption: 'Four notes rise through the horn. Then nothing.',
  voice: () => {
    const call = valley(four(4201, 0.3)(), 0.7, 0.42);
    const bell = [310, 640, 1130].map((hertz, i) => ring(hertz, 70 + 60 * i));
    return (t, dt) => {
      const dry = call(t, dt);
      let sum = dry * 0.8;
      for (const [i, part] of bell.entries()) sum += (part(dry, dt) * 1.6) / (i + 1);
      return sum * arch(t, 0, 0.02, 6.4, 1.2);
    };
  },
};

/** The same, in the bell on the last floor. Nothing is between it and whoever listens. */
const ear: FieldSound = {
  seconds: 6.4,
  gain: 0.34,
  carry: 5,
  rate: 16000,
  caption: 'The call, very clear. Then the quiet.',
  voice: () => {
    const call = valley(four(4211, 0.1)(), 0.42, 0.5);
    return (t, dt) => call(t, dt) * 0.9 * arch(t, 0, 0.02, 6.4, 1.2);
  },
};

/** All four bars together, and far down the first note of the call, by itself. */
const answer: FieldSound = {
  seconds: 11,
  gain: 0.35,
  carry: 80,
  rate: 12000,
  caption: 'All four notes ring on together. Far below, one low note comes back.',
  voice: () => {
    const far: Voice = (t) => {
      const s = t - 5.2;
      if (s < 0) return 0;
      const p = TAU * CALL * s;
      return (
        (Math.sin(p) + 0.4 * Math.sin(2 * p) + 0.16 * Math.sin(3 * p)) * arch(s, 0, 0.7, 4.2, 2.2)
      );
    };
    const back = valley(far, 0.65, 0.5);
    return (t, dt) => {
      let sum = 0;
      for (const n of [1, 2, 3, 4])
        sum += (Math.sin(TAU * CALL * n * t) * 0.3 * arch(t, 0.1, 0.8, 6.2, 4.6)) / Math.sqrt(n);
      return sum + back(t, dt) * 0.8 * arch(t, 5, 0.1, 11, 1.4);
    };
  },
};

/** What can be worked, and what can be heard, in the rooms under the trench. */
export const soundingWorksSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<
  AudioCueId,
  FieldSound
>([
  [audioCueId('sounding_bar_1'), bar(1, 'The longest bar gives one deep note.')],
  [audioCueId('sounding_bar_2'), bar(2, 'The same note, twice as high.')],
  [audioCueId('sounding_bar_3'), bar(3, 'A note three times as high as the lowest.')],
  [audioCueId('sounding_bar_4'), bar(4, 'A note four times as high as the lowest.')],
  [audioCueId('sounding_bars'), answer],
  [audioCueId('sounding_horn'), horn],
  [audioCueId('sounding_ear'), ear],
]);

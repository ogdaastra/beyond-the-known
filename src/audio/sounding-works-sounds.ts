import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, noise, ring, type FieldSound } from './field-sounds';
import { CALL_NOTES } from '../core/call-notes';
import { arch, valley, type Voice } from './wildlife-sounds';

/** The low E that is called down there. Everything that answers it is a whole number of times as high. */
const CALL = 82.41;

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

/** Far down, the first note of the call by itself, after the four bars have rung together. */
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
    return (t, dt) => back(t, dt) * arch(t, 5, 0.1, 11, 1.4);
  },
};

/** What can be worked, and what can be heard, in the rooms under the trench. */
export const soundingWorksSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<
  AudioCueId,
  FieldSound
>([
  [audioCueId('sounding_bars'), answer],
  [audioCueId('sounding_horn'), horn],
  [audioCueId('sounding_ear'), ear],
]);

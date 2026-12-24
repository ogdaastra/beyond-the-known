import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, crumbs, hit, noise, partials, ring, type FieldSound } from './field-sounds';
import { arch, valley, type Voice } from './wildlife-sounds';

/** The low E that is called down there. Everything that answers it is a whole number of times as high. */
const CALL = 82.41;
/** Seconds into the call at which each of its four notes begins. The stand on the shelf keeps the same time. */
const notes = [0, 1.15, 2.3, 3.45] as const;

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
      for (const [i, from] of notes.entries()) {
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

/** A bank of sand lets go somewhere, and runs until it finds a slope that it can lie on. */
const slide =
  (seed: number): FieldSound['voice'] =>
  () => {
    const random = noise(seed);
    const grit = ring(1500, 1100);
    const mass = ring(170, 120);
    const fall = crumbs(seed + 1, 0.3, 90, 0.9);
    return (t, dt) => {
      const run =
        arch(t, 0, 0.6, 3.2, 2) * (0.85 + 0.15 * Math.sin(TAU * 0.9 * t + 1.6 * Math.sin(2.3 * t)));
      const work = random() * run;
      return grit(work, dt) * 0.7 + mass(work, dt) * 3 + fall(t, dt) * 0.12;
    };
  };

/** Something thicker than a mast leans over, a long way up. */
const creak =
  (seed: number, low: number): FieldSound['voice'] =>
  () => {
    const random = noise(seed);
    const wood = [low, low * 2.3, low * 4.1].map((hertz, i) => ring(hertz, 16 + 22 * i));
    let [phase, pull] = [0, 0];
    return (t, dt) => {
      // It sticks and slips, faster in the middle than at either end.
      const lean = arch(t, 0.1, 1.1, 2.9, 1.2);
      phase += dt * (9 + 34 * lean + 5 * random());
      if (phase > 1) {
        phase %= 1;
        pull = 0.6 + 0.4 * Math.abs(random());
      }
      pull *= Math.exp(-dt / 0.0025);
      let sum = 0;
      for (const [i, part] of wood.entries()) sum += (part(pull * lean, dt) * 9) / (1 + i * 0.8);
      return sum;
    };
  };

/** Bladders of gas, one after another. */
const pops =
  (seed: number, count: number): FieldSound['voice'] =>
  () => {
    const random = noise(seed);
    const all = Array.from({ length: count }, (_, i) => ({
      at: 0.05 + i * 0.13 + 0.1 * Math.abs(random()),
      hertz: 240 + 330 * Math.abs(random()),
    }));
    return (t) => {
      let sum = 0;
      for (const { at, hertz } of all) {
        const s = t - at;
        if (s < 0 || s > 0.3) continue;
        // A bubble rings higher as it shrinks.
        sum += Math.sin(TAU * hertz * s * (1 + 2.4 * s)) * Math.exp(-s / 0.035) * 0.5;
      }
      return sum;
    };
  };

/** Rock that has got too hot on one side. */
const crack =
  (seed: number): FieldSound['voice'] =>
  () => {
    const random = noise(seed);
    const [snap, body] = [ring(1250, 420), ring(118, 34)];
    const after = crumbs(seed + 1, 0.12, 40, 0.5);
    return (t, dt) =>
      snap(random() * (hit(t, 0.01, 0.004) + 0.5 * hit(t, 0.19, 0.004)), dt) * 5 +
      body(random() * hit(t, 0.01, 0.03), dt) * 9 +
      after(t, dt) * 0.35;
  };

/** On the last floor something moves once, a long way off, and then does not move again. */
const settle: FieldSound['voice'] = () => {
  const random = noise(4801);
  const body = ring(44, 9);
  const dust = ring(210, 160);
  return valley(
    (t, dt) =>
      body(random() * hit(t, 0.05, 0.12), dt) * 26 +
      dust(random() * arch(t, 0.1, 0.5, 2.4, 1.8), dt) * 0.7,
    0.5,
    0.55,
  );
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
  [audioCueId('sounding_answer'), answer],
  [audioCueId('sounding_horn'), horn],
  [audioCueId('sounding_ear'), ear],
  [
    audioCueId('sounding_slide'),
    {
      seconds: 3.4,
      gain: 0.2,
      vary: 0.1,
      carry: 14,
      rate: 16000,
      voice: slide(4301),
      takes: [slide(4311)],
    },
  ],
  [
    audioCueId('sounding_creak'),
    {
      seconds: 3.1,
      gain: 0.24,
      vary: 0.14,
      carry: 18,
      rate: 16000,
      voice: creak(4401, 96),
      takes: [creak(4411, 72), creak(4421, 131)],
    },
  ],
  [
    audioCueId('sounding_pops'),
    {
      seconds: 1.6,
      gain: 0.16,
      vary: 0.16,
      carry: 9,
      voice: pops(4501, 5),
      takes: [pops(4511, 8), pops(4521, 3)],
    },
  ],
  [
    audioCueId('sounding_crack'),
    { seconds: 1.5, gain: 0.26, vary: 0.16, carry: 16, voice: crack(4601), takes: [crack(4611)] },
  ],
  [
    audioCueId('sounding_settle'),
    { seconds: 4.6, gain: 0.26, carry: 30, rate: 8000, voice: settle },
  ],
]);

import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, crumbs, hit, noise, partials, ring, type FieldSound } from './field-sounds';
import { arch, callsOf, throat, valley } from './wildlife-sounds';

const nth = ['first', 'second', 'third', 'fourth', 'last'];
/** Semitones above a note. */
const up = (hertz: number, semitones: number) => hertz * 2 ** (semitones / 12);

/** A bell on the sea floor, taking one more measure of water. The fuller it is, the lower it rings. */
const valve = (stop: number): FieldSound => ({
  seconds: 2.6,
  gain: 0.3,
  carry: 14,
  rate: 16000,
  caption: `Water rushes in, and the bell rings ${['empty', 'a little lower', 'lower again', 'full and low'][stop - 1] ?? ''}.`,
  voice: () => {
    const random = noise(3001 + stop);
    const pipe = ring(340 - 40 * stop, 160);
    const root = up(207.7, -5 * (stop - 1));
    const bell = partials([
      [root, 0.8, 0.8, 1.05],
      [root * 2.76, 0.24, 0.42, 1.05],
      [root * 5.4, 0.08, 0.16, 1.05],
      [root / 2, 0.5, 0.6, 1.05],
    ]);
    return (t, dt) =>
      pipe(random() * arch(t, 0.02, 0.2, 1.2, 0.5), dt) * 4 + bell(t) * arch(t, 1, 0.01, 2.58, 0.5);
  },
});

/** A ring as wide as a house, turning in a rock face. Each mark has its own note. */
const wheel = (stop: number): FieldSound => ({
  seconds: 2.8,
  gain: 0.32,
  carry: 16,
  rate: 16000,
  caption: `A great ring grinds round to its ${nth[stop - 1] ?? 'next'} mark, and sings.`,
  voice: () => {
    const random = noise(3101 + stop);
    const bed = [46, 88, 151].map((f, i) => ring(f, 14 + i * 12));
    const root = up(103.8, [0, 1, 6, 12][stop - 1] ?? 0);
    const note = partials([
      [root, 0.8, 0.9, 1.3],
      [root * 2, 0.36, 0.7, 1.3],
      [root * 3.01, 0.14, 0.4, 1.3],
    ]);
    return (t, dt) => {
      const work = random() * arch(t, 0.02, 0.35, 1.45, 0.25) * (0.7 + 0.3 * Math.sin(TAU * 5 * t));
      let sum = 0;
      for (const part of bed) sum += part(work, dt) * 7;
      return sum * 0.55 + note(t) * arch(t, 1.28, 0.02, 2.78, 0.5);
    };
  },
});

/** A thin blade the height of a person, let round into another part of the wind. */
const vane = (stop: number): FieldSound => ({
  seconds: 2.2,
  gain: 0.24,
  carry: 13,
  caption: `The vane swings, and hums ${['very low', 'low', 'higher', 'high', 'very high'][stop - 1] ?? ''}.`,
  voice: () => {
    const random = noise(3203 + stop);
    const root = up(92.5, [0, 7, 13, 19, 25][stop - 1] ?? 0);
    const blade = [root, root * 2, root * 3].map((f, i) => ring(f, 3 + i * 3));
    const pin = ring(1900, 500);
    return (t, dt) => {
      const wind = random() * arch(t, 0.25, 0.7, 2.15, 1);
      let sum = 0;
      for (const [i, part] of blade.entries()) sum += (part(wind, dt) * 16) / (i + 1);
      // It clicks past a tooth or two on the way.
      const tick = hit(t, 0.03, 0.006) + 0.7 * hit(t, 0.17, 0.006);
      return sum * 0.7 + pin(random() * tick, dt) * 5;
    };
  },
});

/** A block of stone as long as a bus, let down on its bed or lifted off it. */
const damper = (driven: boolean): FieldSound => ({
  seconds: 2.4,
  gain: 0.33,
  carry: 15,
  rate: 16000,
  caption: driven
    ? 'Something heavy lifts, and the shaking starts again.'
    : 'Something heavy comes down, and part of the shaking stops.',
  voice: () => {
    const random = noise(driven ? 3301 : 3307);
    const stone = [39, 71, 128].map((f, i) => ring(f, 10 + i * 12));
    const thud = partials([
      [36, 1, 0.34, 1],
      [58, 0.7, 0.24, 1],
      [97, 0.4, 0.12, 1],
    ]);
    const dust = crumbs(3313, 1.04, 190, 0.3);
    return (t, dt) => {
      // Shaking that dies away once the weight is on it, or that comes up once it is off.
      const shake = 0.5 + 0.5 * Math.sin(TAU * 9.5 * t);
      const live = driven ? arch(t, 0.7, 1, 2.35, 0.4) : arch(t, 0.02, 0.1, 1.1, 0.12);
      const work = random() * (live * shake + 0.5 * arch(t, 0.02, 0.2, 0.95, 0.2));
      let sum = 0;
      for (const part of stone) sum += part(work, dt) * 8;
      return sum * 0.6 + (driven ? 0 : thud(t) + dust(t, dt) * 0.3);
    };
  },
});

/** A tuning post under the hill, moved to another place in the chord. */
const coupler = (stop: number): FieldSound => ({
  seconds: 3.2,
  gain: 0.24,
  carry: 12,
  caption: `A clear note, ${['the lowest', 'the second', 'the third', 'the highest'][stop - 1] ?? 'one'} of four.`,
  voice: () => {
    const random = noise(3407 + stop);
    const root = up(164.8, [0, 7, 12, 16][stop - 1] ?? 0);
    const body = [root, root * 2.002, root * 3.01].map((f, i) => ring(f, 1.6 + i * 1.7));
    const tap = partials([
      [root * 4.2, 0.12, 0.09],
      [root * 6.8, 0.06, 0.05],
    ]);
    return (t, dt) => {
      const bow = random() * arch(t, 0.02, 0.5, 2.6, 1.7);
      let sum = 0;
      for (const [i, part] of body.entries()) sum += (part(bow, dt) * 20) / (i + 1.2);
      return (sum * 0.6 + tap(t)) * arch(t, 0, 0.004, 3.18, 0.4);
    };
  },
});

const fixed: Readonly<Record<string, FieldSound>> = {
  // A tower as tall as the sea is deep starts to work, from the bottom up.
  expanse_pylon: {
    seconds: 7,
    gain: 0.35,
    carry: 60,
    rate: 12000,
    caption: 'A deep hum climbs the whole height of the pylon.',
    voice: () => {
      const random = noise(3511);
      const rungs = [51.9, 77.8, 103.8, 155.6, 207.7].map((f, i) => ({
        sound: ring(f, 3 + i),
        at: 0.2 + i * 0.85,
      }));
      return valley(
        (t, dt) => {
          const breath = random();
          let sum = 0;
          for (const { sound, at } of rungs)
            sum += sound(breath * arch(t, at, 1.2, 6.2, 1.8), dt) * 12;
          return sum;
        },
        0.4,
        0.55,
      );
    },
  },
  expanse_gate: {
    seconds: 6.5,
    gain: 0.35,
    carry: 50,
    rate: 16000,
    caption: 'Three notes at once. Then rock slides over rock, a long way in.',
    voice: () => {
      const random = noise(3533);
      const chord = partials([
        [110, 0.6, 1.5, 0.05],
        [146.8, 0.5, 1.5, 0.4],
        [207.7, 0.45, 1.5, 0.75],
      ]);
      const slabs = [41, 74, 122].map((f) => ring(f, 12));
      return valley(
        (t, dt) => {
          const work = random() * arch(t, 1.6, 1, 5.4, 1.1) * (0.7 + 0.3 * Math.sin(TAU * 3.1 * t));
          let sum = 0;
          for (const part of slabs) sum += part(work, dt) * 8;
          return chord(t) * arch(t, 0, 0.02, 4.6, 1.6) + sum;
        },
        0.42,
        0.5,
      );
    },
  },
  // Stones that were swinging against each other find the same time.
  fracture_stones: {
    seconds: 5.5,
    gain: 0.34,
    carry: 34,
    rate: 16000,
    caption: 'Hanging stones knock together, slower and slower, and then hold still.',
    voice: () => {
      const random = noise(3607);
      const bodies = [84, 131, 176, 262].map((f) => ring(f, 24));
      const hum = partials([
        [92.5, 0.3, 1.6, 3],
        [138.6, 0.24, 1.6, 3.1],
        [185, 0.16, 1.4, 3.2],
      ]);
      const blows = [0.05, 0.32, 0.51, 0.93, 1.16, 1.72, 2.2, 2.95];
      return (t, dt) => {
        let sum = 0;
        for (const [i, part] of bodies.entries()) {
          let work = 0;
          for (const [n, at] of blows.entries()) if (n % 4 === i) work += hit(t, at, 0.012);
          sum += part(random() * work, dt) * 17;
        }
        return sum + hum(t) * arch(t, 3, 0.5, 5.45, 1.4);
      };
    },
  },
  fracture_door: {
    seconds: 5,
    gain: 0.34,
    carry: 26,
    rate: 16000,
    caption: 'It is quiet. Then a thick door rolls aside by its own weight.',
    voice: () => {
      const random = noise(3631);
      const roll = [44, 79, 143, 236].map((f, i) => ring(f, 12 + i * 10));
      const stop = partials([
        [41, 1, 0.4, 4],
        [66, 0.6, 0.26, 4],
      ]);
      const grit = crumbs(3637, 1, 60, 2.4);
      return (t, dt) => {
        const bump = 0.6 + 0.4 * Math.sin(TAU * (1.1 * t + 0.2 * t * t));
        const work = random() * arch(t, 0.7, 0.9, 4.1, 0.16) * bump;
        let sum = 0;
        for (const part of roll) sum += part(work, dt) * 7;
        return sum * 0.7 + stop(t) * arch(t, 3.98, 0.004, 4.96, 0.4) + grit(t, dt) * 0.12;
      };
    },
  },
  // Everything that was a little out comes into tune, one part after another.
  hollow_held: {
    seconds: 9,
    gain: 0.35,
    carry: 140,
    rate: 16000,
    caption: 'Every note in the hill slides into place, and they become one.',
    voice: () => {
      const goals = [82.4, 123.5, 164.8, 207.7, 247, 329.6];
      const phases = goals.map(() => 0);
      return (t, dt) => {
        const settled = Math.min(1, t / 4.5) ** 0.6;
        let sum = 0;
        for (const [i, goal] of goals.entries()) {
          const out = (i % 2 ? 1 : -1) * 0.055 * (1 - settled);
          const phase = ((phases[i] ?? 0) + goal * (1 + out) * dt) % 1;
          phases[i] = phase;
          sum += (Math.sin(TAU * phase) + 0.2 * Math.sin(2 * TAU * phase)) / (1 + 0.35 * i);
        }
        return sum * arch(t, 0, 1.6, 8.95, 3.2) * 0.4;
      };
    },
  },
  // The same chord let down from the top, until only the water is left.
  hollow_freed: {
    seconds: 10,
    gain: 0.34,
    carry: 140,
    rate: 16000,
    caption: 'Water pours. The great note goes down, and down, and stops.',
    voice: () => {
      const random = noise(3701);
      const water = ring(310, 260);
      const goals = [82.4, 123.5, 164.8, 247];
      const phases = goals.map(() => 0);
      return (t, dt) => {
        const fall = 2 ** (-1.1 * Math.max(0, t - 1) * 0.14 * (1 + t * 0.04));
        let sum = 0;
        for (const [i, goal] of goals.entries()) {
          const phase = ((phases[i] ?? 0) + goal * fall * dt) % 1;
          phases[i] = phase;
          sum += (Math.sin(TAU * phase) * arch(t, 0, 0.8, 8.6 - i * 1.5, 3)) / (1 + 0.4 * i);
        }
        return sum * 0.4 + water(random() * arch(t, 0.3, 1.6, 9.9, 4), dt) * 1.1;
      };
    },
  },
};

/** Three hundred long threads drawn up through the water at once, and a body turning after them. */
const loomFold: FieldSound = {
  seconds: 6,
  gain: 0.33,
  vary: 0.05,
  carry: 48,
  rate: 12000,
  voice: () => {
    const random = noise(3803);
    const silk = [410, 690, 1130].map((f, i) => ring(f, 90 + i * 60));
    const sing = throat(
      (t) => 58 + 17 * Math.sin(Math.min(1, t / 4.8) * 3) + 1.2 * Math.sin(t * 13),
      [
        [88, 40, 6],
        [176, 60, 14],
        [350, 110, 16],
      ],
      0.06,
      3811,
    );
    return valley(
      (t, dt) => {
        const draw =
          random() * arch(t, 0.05, 1.1, 2.6, 1.2) * (0.6 + 0.4 * Math.sin(TAU * 6.4 * t));
        let sum = 0;
        for (const part of silk) sum += part(draw, dt) * 1.6;
        return sum + sing(t, dt) * arch(t, 0.9, 1.4, 5.2, 2);
      },
      0.5,
      0.58,
    );
  },
};

/** A bag of warm gas filled in half a second, by an animal that would rather be somewhere else. */
const lofterPuff: FieldSound = {
  seconds: 1.3,
  gain: 0.28,
  vary: 0.12,
  carry: 9,
  voice: () => {
    const random = noise(3907);
    const skin = [150, 236, 390].map((f, i) => ring(f, 40 + i * 30));
    const squeak = throat(
      (t) => 240 + 330 * Math.min(1, t / 0.4),
      [
        [520, 120, 12],
        [980, 200, 10],
      ],
      0.08,
      3911,
    );
    return (t, dt) => {
      const flap = 0.5 + 0.5 * Math.sin(TAU * (19 + 14 * t) * t);
      const work = random() * arch(t, 0.01, 0.12, 0.62, 0.3) * flap + random() * hit(t, 0.6, 0.02);
      let sum = 0;
      for (const part of skin) sum += part(work, dt) * 6;
      return sum + 0.5 * squeak(t, dt) * arch(t, 0.08, 0.1, 0.5, 0.18);
    };
  },
};

/** Wings no longer than a finger, quite close to one ear. */
const vesperVisit: FieldSound = {
  seconds: 2.4,
  gain: 0.13,
  vary: 0.08,
  carry: 2.4,
  voice: () => {
    const random = noise(4003);
    const paper = ring(1500, 700);
    const chirps = partials(
      [0.35, 0.52, 0.95, 1.5, 1.62].flatMap((at, i): [number, number, number, number][] => [
        [up(1318, [0, 4, 7, 4, 12][i] ?? 0), 0.4, 0.09, at],
        [up(2636, [0, 4, 7, 4, 12][i] ?? 0), 0.1, 0.05, at],
      ]),
    );
    return (t, dt) => {
      const beat = Math.max(0, Math.sin(TAU * 23 * t)) ** 3;
      return paper(random() * beat * arch(t, 0, 0.5, 2.35, 0.9), dt) * 2.2 + chirps(t);
    };
  },
};

const stops = (name: string, values: readonly number[], sound: (stop: number) => FieldSound) =>
  values.map((stop): [AudioCueId, FieldSound] => [
    audioCueId(`${name}_${String(stop)}`),
    sound(stop),
  ]);

/** What can be worked, and who lives, in the deep water, on the red ground and under the hill. */
export const farSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<AudioCueId, FieldSound>([
  ...stops('expanse_valve', [1, 2, 3, 4], valve),
  ...stops('expanse_ring', [1, 2, 3, 4], wheel),
  ...stops('fracture_vane', [1, 2, 3, 4, 5], vane),
  ...stops('fracture_damper', [0, 1], (value) => damper(value === 1)),
  ...stops('hollow_coupler', [1, 2, 3, 4], coupler),
  ...Object.entries(fixed).map(([name, sound]): [AudioCueId, FieldSound] => [
    audioCueId(name),
    sound,
  ]),
  ...callsOf([
    ['loom_fold', 'Hundreds of long threads draw up through the water.', loomFold],
    ['lofter_puff', 'Something soft fills with air, all at once.', lofterPuff],
    ['vesper_visit', 'Small wings, very close.', vesperVisit],
  ]),
]);

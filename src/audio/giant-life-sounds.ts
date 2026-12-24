import { TAU, crumbs, hit, noise, partials, ring, type FieldSound } from './field-sounds';
import { carried, drowned, gullet } from './gullet';
import { stalking } from './roars';
import { arch, callsOf } from './wildlife-sounds';

/** Something heavy is set down on the bed, a long way off. The sand settles after it. */
const step: FieldSound = {
  seconds: 2.6,
  gain: 0.4,
  vary: 0.12,
  carry: 45,
  rate: 12000,
  voice: () => {
    const random = noise(7103);
    const [low, knee] = [ring(150, 60), ring(312, 40)];
    const sand = ring(900, 900);
    let phase = 0;
    return drowned(
      (t, dt) => {
        phase = (phase + (58 + 74 * Math.exp(-t * 16)) * dt) % 1;
        const work = random() * hit(t, 0.02, 0.045);
        return (
          Math.sin(TAU * phase) * hit(t, 0.01, 0.2) * 0.5 +
          low(work, dt) * 6 +
          knee(work, dt) * 16 +
          sand(random() * arch(t, 0.05, 0.2, 1.5, 1.3), dt) * 0.12
        );
      },
      { seconds: 2.6, wet: 0.3, dull: 800, wall: 0.08 },
    );
  },
};

/** One hollow note through a long body, and the same again a little lower. */
const hoop: FieldSound = {
  seconds: 9,
  gain: 0.27,
  vary: 0.03,
  carry: 60,
  rate: 12000,
  voice: () => {
    const pipe = gullet({
      seed: 7211,
      pitch: (t) => (t < 3 ? 98 : 82) * (1 - 0.06 * Math.exp(-3 * (t % 3))),
      push: (t) => 0.6 * (arch(t, 0.05, 0.5, 2.6, 0.9) + 0.85 * arch(t, 3.1, 0.5, 5.6, 1.3)),
      rough: () => 0.08,
      hollows: [
        [196, 36, 1],
        [392, 60, 1.2],
        [588, 90, 0.7],
      ],
    });
    return carried(drowned(pipe, { seconds: 6, wet: 0.6, dull: 800, wall: 0.14 }), 180, 0.5, 1.5);
  },
};

/** Long and clean, going up by a third and staying there. */
const flier: FieldSound = {
  seconds: 10,
  gain: 0.24,
  vary: 0.03,
  carry: 55,
  rate: 12000,
  voice: () => {
    let [a, b] = [0, 0];
    return drowned(
      (t, dt) => {
        const bend = 1 + 0.25 * Math.min(1, Math.max(0, (t - 1.6) / 1.4)) ** 2;
        a = (a + 164 * bend * dt) % 1;
        b = (b + 246.4 * bend * (1 + 0.006 * Math.sin(TAU * 4.3 * t)) * dt) % 1;
        const loud = arch(t, 0.05, 1.1, 5.6, 2.2);
        return (Math.sin(TAU * a) + 0.5 * Math.sin(TAU * b)) * loud * 0.5;
      },
      { seconds: 7, wet: 0.6, dull: 1000, wall: 0.15 },
    );
  },
};

/** A great deal of water, pushed aside by something very wide. */
const shade: FieldSound = {
  seconds: 5,
  gain: 0.26,
  vary: 0.05,
  carry: 26,
  voice: () => {
    const random = noise(7307);
    const [deep, soft] = [ring(170, 120), ring(420, 420)];
    return (t, dt) => {
      const work = random() * arch(t, 0, 1.7, 4.9, 2.4);
      return deep(work, dt) * 1.1 + soft(work, dt) * 0.8;
    };
  },
};

/** Water torn open. It gets louder until it is here. */
const rush: FieldSound = {
  seconds: 1.7,
  gain: 0.46,
  vary: 0.05,
  carry: 30,
  voice: () => {
    const random = noise(7603);
    const [low, high] = [ring(210, 220), ring(1100, 1200)];
    return (t, dt) => {
      const work = random() * (arch(t, 0, 0.75, 1.1, 0.22) + 0.35 * arch(t, 0.9, 0.05, 1.65, 0.6));
      return low(work, dt) * 1.3 + high(work, dt) * 1.1 * Math.min(1, t / 0.8);
    };
  },
};

/** One blow against the suit, and the water ringing after it. */
const blow = (seed: number, pitch: number): FieldSound => ({
  seconds: 1.6,
  gain: 0.5,
  vary: 0.05,
  carry: 14,
  rate: 24000,
  voice: () => {
    const random = noise(seed);
    const [body, plate, shell] = [ring(pitch, 40), ring(pitch * 2.7, 70), ring(pitch * 9.2, 500)];
    return carried(
      drowned(
        (t, dt) => {
          const work = hit(t, 0.004, 0.012) * (0.6 + 0.4 * random());
          return (
            body(work, dt) * 5 +
            plate(work, dt) * 16 +
            shell(random() * hit(t, 0.004, 0.03), dt) * 3 +
            random() * 0.1 * arch(t, 0.01, 0.03, 0.8, 0.7)
          );
        },
        { seconds: 1.3, wet: 0.2, dull: 1500 },
      ),
      ...([200, 0.6, 1.6] as const),
    );
  },
});

/** A wide mouth opens and shuts, and its throat rattles. */
const gape: FieldSound = {
  seconds: 1.4,
  gain: 0.32,
  vary: 0.1,
  carry: 15,
  rate: 24000,
  voice: () => {
    const throat = gullet({
      seed: 7703,
      pitch: (t) => 31 + 14 * t,
      push: (t) => arch(t, 0, 0.12, 1.15, 0.35) * 0.7,
      rough: () => 1,
      breath: 0.5,
      hollows: [
        [430, 120, 1],
        [990, 200, 1],
        [2290, 500, 0.7],
      ],
      mouth: (t) => 0.7 + 0.5 * arch(t, 0, 0.5, 1.2, 0.5),
      drive: 1.6,
    });
    const teeth = ring(1900, 420);
    const random = noise(7707);
    return drowned((t, dt) => throat(t, dt) + teeth(random() * hit(t, 1.12, 0.006), dt) * 8, {
      seconds: 0.9,
      wet: 0.15,
      dull: 1800,
    });
  },
};

/** Jaws, empty or not. */
const snap: FieldSound = {
  seconds: 0.5,
  gain: 0.3,
  vary: 0.12,
  carry: 12,
  voice: () => {
    const clap = partials([
      [620, 1, 0.026, 0.09],
      [1480, 0.6, 0.019, 0.09],
      [2510, 0.3, 0.014, 0.09],
    ]);
    const random = noise(7801);
    const water = ring(700, 700);
    return (t, dt) => clap(t) * 0.8 + water(random() * hit(t, 0.03, 0.055), dt) * 0.7;
  },
};

/** Out all at once, through a mouth as wide as a door, and then a long quiet way in. */
const breath: FieldSound = {
  seconds: 9,
  gain: 0.34,
  vary: 0.03,
  carry: 42,
  rate: 12000,
  voice: () => {
    const lungs = gullet({
      seed: 7907,
      pitch: (t) => 44 - 11 * Math.min(1, t / 2.5),
      push: (t) => 0.75 * arch(t, 0, 0.35, 3.1, 2.1) + 0.2 * arch(t, 4.2, 1.7, 7.9, 1.6),
      rough: () => 0.7,
      breath: 0.9,
      hollows: [
        [140, 70, 1],
        [290, 160, 1.4],
        [610, 380, 1],
        [1300, 700, 0.35],
      ],
    });
    return carried(drowned(lungs, { seconds: 4.5, wet: 0.36, dull: 900 }), 200, 0.4, 1.5);
  },
};

/** The whole bed lets go of something that has lain on it for a long time. */
const rise: FieldSound = {
  seconds: 8,
  gain: 0.42,
  vary: 0.03,
  carry: 55,
  rate: 12000,
  voice: () => {
    const random = noise(8009);
    const grit = crumbs(8011, 0.2, 60, 3);
    const [deep, stones] = [ring(150, 90), ring(640, 300)];
    const wakes = gullet({
      seed: 8017,
      pitch: (t) => 34 + 13 * arch(t, 1, 1.6, 5.4, 2.4),
      push: (t) => 0.7 * arch(t, 1, 1.4, 5.8, 2.4),
      rough: () => 0.85,
      breath: 0.2,
      hollows: [
        [210, 80, 1],
        [420, 130, 1.2],
        [900, 260, 0.6],
      ],
    });
    return carried(
      drowned(
        (t, dt) =>
          deep(random() * arch(t, 0, 1.4, 5.8, 3), dt) * 0.45 +
          stones(grit(t, dt) * arch(t, 0.2, 0.6, 4.6, 2.6), dt) * 1.2 +
          wakes(t, dt) * 0.7,
        { seconds: 5, wet: 0.35, dull: 900, wall: 0.12 },
      ),
      ...([180, 0.5, 1.6] as const),
    );
  },
};

/** Whatever is large or dangerous in the open sea of the older regions. */
export const giantLifeSounds = callsOf([
  ['hoop_step', 'Something very heavy takes one step.', step],
  ['hoop_call', 'One hollow note through the water, and then a lower one.', hoop],
  ['over_call', 'A long clean note from overhead. It rises, and stays there.', flier],
  ['over_shade', 'It gets dark. Something wide is passing over.', shade],
  ['stoop_far', 'A long trill slides down out of the dark.', stalking.stoopFar],
  [
    'stoop_warn',
    'Wet clicks, closer and closer together. It is going round you.',
    stalking.stoopClicks,
  ],
  ['stoop_rush', 'The water tears open.', rush],
  ['stoop_strike', 'A blow, and it is gone.', blow(7613, 96)],
  ['cleft_warn', 'A wide mouth rattles.', gape],
  ['cleft_rush', 'Stones scatter.', { ...rush, seconds: 1, gain: 0.3, carry: 14 }],
  ['cleft_strike', 'Jaws close on the suit, and let go.', blow(7621, 150)],
  ['cleft_snap', 'Jaws snap shut on something small.', snap],
  ['under_breath', 'Something enormous breathes out.', breath],
  ['under_rise', 'The bed of the lake is moving.', rise],
]);

import { TAU, crumbs, hit, noise, partials, ring, type FieldSound } from './field-sounds';
import { arch, callsOf, throat, valley } from './wildlife-sounds';

/** Something heavy is set down on the bed, a long way off. The sand settles after it. */
const step: FieldSound = {
  seconds: 2.2,
  gain: 0.36,
  vary: 0.12,
  carry: 45,
  rate: 12000,
  voice: () => {
    const random = noise(7103);
    const low = ring(150, 90);
    const sand = ring(900, 900);
    let phase = 0;
    return (t, dt) => {
      phase = (phase + (62 + 46 * Math.exp(-t * 16)) * dt) % 1;
      const thud =
        Math.sin(TAU * phase) * hit(t, 0.02, 7) + 0.4 * low(random() * hit(t, 0.02, 14), dt);
      return thud + sand(random() * arch(t, 0.05, 0.2, 2.1, 1.7), dt) * 0.1;
    };
  },
};

/** One hollow note through a long body, and the same again a little lower. */
const hoop: FieldSound = {
  seconds: 7,
  gain: 0.3,
  vary: 0.03,
  carry: 60,
  rate: 12000,
  voice: () => {
    const pipe = throat(
      (t) => (t < 3 ? 74 : 62) * (1 - 0.05 * Math.exp(-3 * (t % 3))),
      [
        [148, 40, 10],
        [296, 60, 5],
        [445, 90, 2.4],
      ],
      ...([0.16, 7211] as const),
    );
    return valley(
      (t, dt) =>
        pipe(t, dt) * (arch(t, 0.05, 0.5, 2.6, 0.9) + 0.8 * arch(t, 3.1, 0.5, 5.6, 1.2)) * 0.5,
      ...([0.42, 0.55] as const),
    );
  },
};

/** Long and clean, going up by a third and staying there. */
const flier: FieldSound = {
  seconds: 7.5,
  gain: 0.24,
  vary: 0.03,
  carry: 55,
  rate: 12000,
  voice: () => {
    let [a, b] = [0, 0];
    return valley(
      (t, dt) => {
        const bend = 1 + 0.25 * Math.min(1, Math.max(0, (t - 1.6) / 1.4)) ** 2;
        a = (a + 164 * bend * dt) % 1;
        b = (b + 246.4 * bend * (1 + 0.002 * Math.sin(TAU * 4.3 * t)) * dt) % 1;
        const loud = arch(t, 0.05, 1.1, 5.6, 2.2);
        return (Math.sin(TAU * a) + 0.5 * Math.sin(TAU * b)) * loud * 0.5;
      },
      ...([0.45, 0.6] as const),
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
    const [deep, soft] = [ring(130, 120), ring(420, 420)];
    return (t, dt) => {
      const work = random() * arch(t, 0, 1.7, 4.9, 2.4);
      return deep(work, dt) * 1.6 + soft(work, dt) * 0.35;
    };
  },
};

/** Slow double beats out of the dark, too low to say from where. */
const far: FieldSound = {
  seconds: 5,
  gain: 0.3,
  vary: 0.04,
  carry: 60,
  rate: 12000,
  voice: () => {
    const body = [104, 157].map((f) => ring(f, 26));
    const random = noise(7411);
    return valley(
      (t, dt) => {
        let work = 0;
        for (const at of [0.1, 0.42, 2, 2.32]) work += hit(t, at, 22);
        work *= 0.6 + 0.4 * random();
        return body.reduce((sum, one) => sum + one(work, dt) * 5, 0);
      },
      ...([0.4, 0.5] as const),
    );
  },
};

/** The same beats, close, with an edge on them. Teeth come together at the end. */
const warn: FieldSound = {
  seconds: 2.2,
  gain: 0.42,
  vary: 0.06,
  carry: 34,
  rate: 16000,
  voice: () => {
    const growl = throat(
      (t) => 52 + 30 * Math.min(1, t / 1.1),
      [
        [170, 60, 9],
        [390, 110, 7],
        [1150, 260, 3],
      ],
      ...([0.35, 7507] as const),
    );
    const teeth = ring(1900, 500);
    const random = noise(7511);
    return (t, dt) =>
      growl(t, dt) * arch(t, 0, 0.12, 1.35, 0.3) * (0.6 + 0.4 * Math.sin(TAU * 13 * t)) * 0.7 +
      teeth(random() * hit(t, 1.45, 60), dt) * 2.4;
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
      return low(work, dt) * 1.3 + high(work, dt) * 0.55 * Math.min(1, t / 0.8);
    };
  },
};

/** One blow against the suit. */
const blow = (seed: number, pitch: number): FieldSound => ({
  seconds: 1.3,
  gain: 0.5,
  vary: 0.05,
  carry: 14,
  voice: () => {
    const random = noise(seed);
    const [body, shell] = [ring(pitch, 70), ring(pitch * 6.2, 500)];
    return (t, dt) =>
      body(random() * hit(t, 0.01, 16) * 3 + hit(t, 0.01, 40) * 2, dt) * 1.6 +
      shell(random() * hit(t, 0.02, 34), dt) * 1.1;
  },
});

/** A wide mouth opens and shuts, and its throat rattles. */
const gape: FieldSound = {
  seconds: 1.3,
  gain: 0.32,
  vary: 0.1,
  carry: 15,
  voice: () => {
    const grit = crumbs(7703, 0.05, 46, 70);
    const hollow = [430, 790, 1290].map((f) => ring(f, 120));
    const random = noise(7707);
    return (t, dt) => {
      const work = grit(t, dt) * arch(t, 0, 0.1, 0.95, 0.3) + random() * 0.12 * hit(t, 1, 40);
      return hollow.reduce((sum, one) => sum + one(work, dt) * 1.6, 0);
    };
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
      [620, 1, 38],
      [1480, 0.6, 52],
      [2510, 0.3, 70],
    ]);
    const random = noise(7801);
    const water = ring(700, 700);
    return (t, dt) =>
      clap(Math.max(0, t - 0.09)) * (t > 0.09 ? 0.8 : 0) +
      water(random() * hit(t, 0.03, 18), dt) * 0.7;
  },
};

/** Out all at once, through a mouth as wide as a door, and then a long quiet way in. */
const breath: FieldSound = {
  seconds: 8,
  gain: 0.34,
  vary: 0.03,
  carry: 42,
  rate: 12000,
  voice: () => {
    const random = noise(7907);
    const [chest, lips, air] = [ring(88, 40), ring(210, 160), ring(520, 380)];
    let phase = 0;
    return valley(
      (t, dt) => {
        phase = (phase + (47 - 9 * Math.min(1, t / 2.5)) * dt) % 1;
        const out = arch(t, 0, 0.35, 3.1, 2.1);
        const into = arch(t, 4.2, 1.7, 7.9, 1.6);
        const work = random() * (out + 0.22 * into);
        const hum = Math.max(0, Math.sin(TAU * phase)) ** 3 * out;
        return chest(work * 1.2 + hum, dt) * 2.6 + lips(work, dt) * 0.9 + air(work, dt) * 0.3;
      },
      ...([0.36, 0.55] as const),
    );
  },
};

/** The whole bed lets go of something that has lain on it for a long time. */
const rise: FieldSound = {
  seconds: 6,
  gain: 0.4,
  vary: 0.03,
  carry: 55,
  rate: 12000,
  voice: () => {
    const random = noise(8009);
    const grit = crumbs(8011, 0.2, 60, 14);
    const [deep, stones] = [ring(95, 70), ring(640, 300)];
    return valley(
      (t, dt) =>
        deep(random() * arch(t, 0, 1.4, 5.8, 3), dt) * 2.6 +
        stones(grit(t, dt) * arch(t, 0.2, 0.6, 4.6, 2.6), dt) * 1.1,
      ...([0.35, 0.5] as const),
    );
  },
};

/** Whatever is large or dangerous in the open sea of the older regions. */
export const giantLifeSounds = callsOf([
  ['hoop_step', 'Something very heavy takes one step.', step],
  ['hoop_call', 'One hollow note through the water, and then a lower one.', hoop],
  ['over_call', 'A long clean note from overhead. It rises, and stays there.', flier],
  ['over_shade', 'It gets dark. Something wide is passing over.', shade],
  ['stoop_far', 'Slow double beats, out of the dark.', far],
  ['stoop_warn', 'A growl, and teeth coming together. It is going round you.', warn],
  ['stoop_rush', 'The water tears open.', rush],
  ['stoop_strike', 'A blow, and it is gone.', blow(7613, 96)],
  ['cleft_warn', 'A wide mouth rattles.', gape],
  ['cleft_rush', 'Stones scatter.', { ...rush, seconds: 1, gain: 0.3, carry: 14 }],
  ['cleft_strike', 'Jaws close on the suit, and let go.', blow(7621, 150)],
  ['cleft_snap', 'Jaws snap shut on something small.', snap],
  ['under_breath', 'Something enormous breathes out.', breath],
  ['under_rise', 'The bed of the lake is moving.', rise],
]);

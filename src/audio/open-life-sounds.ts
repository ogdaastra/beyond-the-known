import { TAU, crumbs, hit, noise, partials, ring, type FieldSound } from './field-sounds';
import { arch, callsOf, throat, valley } from './wildlife-sounds';

/** Weed coming off the bed, a mouthful at a time, and the chewing after it. */
const crop: FieldSound = {
  seconds: 1.5,
  gain: 0.2,
  vary: 0.14,
  carry: 7,
  voice: () => {
    const random = noise(6101);
    const stems = [410, 760, 1320].map((f, i) => ring(f, 120 + i * 90));
    return (t, dt) => {
      const tear = arch(t, 0, 0.16, 0.42, 0.12) * (0.4 + 0.6 * Math.max(0, Math.sin(TAU * 21 * t)));
      const chew = Math.max(0, Math.sin(TAU * 3.1 * t - 1.4)) ** 5 * arch(t, 0.55, 0.05, 1.48, 0.3);
      const work = random() * (tear + 0.45 * chew);
      let sum = 0;
      for (const part of stems) sum += part(work, dt) * 3.2;
      return sum;
    };
  },
};

/** A whole herd says the same thing at once, and it isn't a question. */
const close: FieldSound = {
  seconds: 2.4,
  gain: 0.3,
  vary: 0.06,
  carry: 16,
  rate: 12000,
  voice: () => {
    const throats = [
      [96, 0],
      [78, 0.16],
      [121, 0.3],
    ].map(([note = 90, late = 0], i) => {
      const sing = throat(
        (t) => note * (1 - 0.16 * Math.min(1, Math.max(0, t - late) / 1.4)),
        [
          [190, 70, 9],
          [420, 110, 8],
          [780, 160, 3],
        ],
        ...([0.1, 6203 + i] as const),
      );
      return (t: number, dt: number) => sing(t, dt) * arch(t, late, 0.09, late + 1.7, 0.8);
    });
    return valley(
      (t, dt) => {
        let sum = 0;
        for (const one of throats) sum += one(t, dt) * 0.5;
        return sum;
      },
      ...([0.24, 0.4] as const),
    );
  },
};

/** Clicks, each from another mouth, faster and faster. */
const drive: FieldSound = {
  seconds: 1.9,
  gain: 0.22,
  vary: 0.05,
  carry: 14,
  voice: () => {
    const random = noise(6301);
    const notes = [1480, 1910, 1660, 2240].map((f) => ring(f, 130));
    let next = 0.02;
    let turn = 0;
    let last = -1;
    return (t, dt) => {
      if (t >= next) {
        last = next;
        next += Math.max(0.045, 0.19 - 0.085 * t);
        turn = (turn + 1) % 4;
      }
      const work = random() * hit(t, last, 0.004) * arch(t, 0, 0.01, 1.85, 0.25);
      let sum = 0;
      notes.forEach((part, i) => {
        sum += part(i === turn ? work : 0, dt) * 8;
      });
      return sum;
    };
  },
};

/** Two metres of muscle through the middle of a shoal, and jaws at the end of it. */
const take: FieldSound = {
  seconds: 1,
  gain: 0.27,
  vary: 0.1,
  carry: 10,
  voice: () => {
    const random = noise(6409);
    const water = ring(340, 420);
    const fins = ring(1900, 1500);
    const jaws = ring(880, 150);
    return (t, dt) => {
      const breath = random();
      const rush = arch(t, 0, 0.3, 0.62, 0.3) ** 2;
      return (
        water(breath * rush, dt) * 3 +
        fins(breath * arch(t, 0.3, 0.05, 0.95, 0.5) * 0.6, dt) +
        jaws(breath * hit(t, 0.36, 0.012), dt) * 9
      );
    };
  },
};

/** Hard little feet on stone, from several ways at once. */
const patter: FieldSound = {
  seconds: 1.3,
  gain: 0.13,
  vary: 0.12,
  carry: 5,
  voice: () => {
    const grit = crumbs(6503, 0, 46, 2);
    const shell = [2100, 2900, 3700].map((f) => ring(f, 420));
    return (t, dt) => {
      const work = grit(t, dt) * arch(t, 0, 0.25, 1.28, 0.5);
      let sum = 0;
      for (const part of shell) sum += part(work, dt) * 2.6;
      return sum;
    };
  },
};

/** Up at the end, like a question. */
const hello: FieldSound = {
  seconds: 0.85,
  gain: 0.17,
  vary: 0.1,
  carry: 6,
  voice: () => {
    let phase = 0;
    return (t, dt) => {
      const second = t > 0.36;
      const since = second ? t - 0.36 : t;
      const note = second ? 420 + 620 * since ** 1.3 : 390 + 60 * Math.sin(since * 9);
      phase = (phase + note * (1 + 0.03 * Math.sin(TAU * 27 * t)) * dt) % 1;
      const loud = arch(t, 0, 0.03, 0.26, 0.12) * 0.7 + arch(t, 0.36, 0.04, 0.82, 0.24);
      return loud * (Math.sin(TAU * phase) + 0.25 * Math.sin(2 * TAU * phase));
    };
  },
};

/** A soft thump, and a cloud where something was. */
const ink: FieldSound = {
  seconds: 0.9,
  gain: 0.24,
  vary: 0.08,
  carry: 7,
  voice: () => {
    const random = noise(6701);
    const puff = ring(260, 240);
    const jet = ring(900, 700);
    return (t, dt) => {
      const breath = random();
      return (
        puff(breath * hit(t, 0.01, 0.07), dt) * 5 +
        jet(breath * arch(t, 0.02, 0.04, 0.88, 0.7) ** 2, dt) * 1.6
      );
    };
  },
};

/** Two hundred fins, and then none. */
const stop: FieldSound = {
  seconds: 0.7,
  gain: 0.14,
  vary: 0.06,
  carry: 7,
  voice: () => {
    const random = noise(6803);
    const fins = ring(2400, 1700);
    const flat = partials([
      [1240, 0.5, 0.05],
      [1870, 0.3, 0.035],
    ]);
    return (t, dt) =>
      fins(random() * arch(t, 0, 0.2, 0.3, 0.012) ** 2, dt) * 1.4 +
      (t > 0.3 ? flat(t - 0.3) * 0.4 : 0);
  },
};

/** Thousands of them on the way up, a long way down still. */
const rise: FieldSound = {
  seconds: 4.5,
  gain: 0.12,
  vary: 0.05,
  carry: 26,
  voice: () => {
    const random = noise(6907);
    const grit = crumbs(6911, 0, 90, 9);
    const fizz = ring(3100, 1800);
    const swell = ring(520, 380);
    return (t, dt) => {
      const loud = arch(t, 0, 1.9, 4.45, 2.2);
      return (fizz(grit(t, dt), dt) * 2.2 + swell(random() * 0.35, dt)) * loud;
    };
  },
};

/** All of them stop what they were humming in the same breath. */
const hush: FieldSound = {
  seconds: 1.6,
  gain: 0.16,
  vary: 0.05,
  carry: 12,
  rate: 12000,
  voice: () => {
    const hum = [311, 370, 466, 554].map((f, i) => ({ f, phase: 0, late: i * 0.03 }));
    return valley(
      (t, dt) => {
        let sum = 0;
        for (const one of hum) {
          const bend = 1 - 0.35 * Math.max(0, t - 0.28 - one.late) ** 0.6;
          one.phase = (one.phase + one.f * bend * dt) % 1;
          sum += Math.sin(TAU * one.phase) * arch(t, 0, 0.07, 0.5 + one.late, 0.2);
        }
        return sum * 0.35;
      },
      ...([0.31, 0.5] as const),
    );
  },
};

/** Animals of the open sea, in all the older regions. */
export const openLifeSounds = callsOf([
  ['thatch_crop', 'Weed is being torn up, and chewed for a long time.', crop],
  ['thatch_close', 'Low voices, all at once. The herd closes up.', close],
  ['drover_call', 'Quick clicks, handed round from one to the next.', drive],
  ['drover_take', 'Something fast goes through the shoal.', take],
  ['picker_patter', 'Many small feet, in a hurry.', patter],
  ['tagalong_hello', 'A small voice, with a question in it.', hello],
  ['tagalong_ink', 'A soft burst, and it is gone.', ink],
  ['fold_stop', 'Every fin stops at once.', stop],
  ['rise_murmur', 'A soft fizz from below, coming closer.', rise],
  ['hush_dark', 'A hum breaks off. The lights are out.', hush],
]);

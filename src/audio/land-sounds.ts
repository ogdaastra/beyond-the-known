import { TAU, crumbs, hit, noise, partials, ring, type FieldSound } from './field-sounds';
import { arch, callsOf, throat } from './wildlife-sounds';

/** Four hard clicks, each a little higher than the last. It means: now. */
const skirlAlarm: FieldSound = {
  seconds: 0.62,
  gain: 0.24,
  vary: 0.09,
  carry: 9,
  voice: () => {
    const random = noise(907);
    const beaks = [1480, 1660, 1850, 2080].map((f) => ring(f, 190));
    const husk = ring(3400, 1300);
    return (t, dt) => {
      let sum = 0;
      let all = 0;
      beaks.forEach((beak, i) => {
        const blow = hit(t, 0.012 + i * 0.105, 0.0035);
        all += blow;
        sum += beak(blow * (0.75 + 0.25 * random()), dt);
      });
      return sum * 26 + husk(random() * all, dt) * 3.4;
    };
  },
};

/** One small rising question, asked twice. */
const skirlAsk: FieldSound = {
  seconds: 0.9,
  gain: 0.13,
  vary: 0.12,
  carry: 4,
  voice: () => {
    const random = noise(911);
    const breath = ring(2200, 900);
    let phase = 0;
    return (t, dt) => {
      const second = t > 0.44;
      const s = second ? t - 0.44 : t;
      const level = arch(s, 0.01, 0.05, second ? 0.3 : 0.2, 0.12);
      phase += (780 + (second ? 1500 : 950) * s + 18 * Math.sin(TAU * 31 * s)) * dt;
      const sung = Math.sin(TAU * phase) + 0.32 * Math.sin(TAU * phase * 2) ** 3;
      return (sung * 0.7 + breath(random(), dt) * 0.9) * level;
    };
  },
};

/** A long thin cry that falls and opens out, with cliffs behind it. */
const kiteCall: FieldSound = {
  seconds: 3.4,
  gain: 0.2,
  vary: 0.07,
  carry: 34,
  rate: 24000,
  voice: () => {
    const random = noise(919);
    const throatOf = ring(1250, 260);
    const air = ring(1900, 1500);
    const paths = [0.31, 0.47, 0.72];
    const lines = paths.map(() => ({ line: new Float32Array(0), at: 0, dull: 0 }));
    let phase = 0;
    return (t, dt) => {
      const glide = 1180 * Math.exp(-0.42 * Math.max(0, t - 0.16)) + 160 * Math.min(1, t / 0.16);
      phase += (glide + 26 * Math.sin(TAU * 7.5 * t) * Math.min(1, t)) * dt;
      const reed = Math.sin(TAU * phase + 1.1 * Math.sin(TAU * phase * 0.5));
      const level = arch(t, 0, 0.07, 1.25, 0.8);
      const dry = (throatOf(reed, dt) * 2.4 + reed * 0.24 + air(random(), dt) * 0.35) * level;
      let back = 0;
      lines.forEach((path, i) => {
        if (!path.line.length)
          path.line = new Float32Array(Math.max(1, Math.round((paths[i] ?? 0.3) / dt)));
        path.dull += ((path.line[path.at] ?? 0) - path.dull) * (1 - Math.exp(-TAU * 900 * dt));
        path.line[path.at] = dry + path.dull * 0.42;
        path.at = (path.at + 1) % path.line.length;
        back += path.dull;
      });
      return dry + back * 0.3 * Math.min(1, (3.4 - t) / 0.5);
    };
  },
};

/** Hollow and low, like breath across the neck of something large. Three notes, for three legs. */
const stiltCall: FieldSound = {
  seconds: 4.6,
  gain: 0.27,
  vary: 0.05,
  carry: 26,
  rate: 16000,
  voice: () => {
    const sing = throat(
      (t) => (t < 1.25 ? 131 : t < 2.4 ? 156 : 117) + 2.2 * Math.sin(TAU * 4.1 * t),
      [
        [146, 60, 5],
        [292, 70, 16],
        [438, 110, 14],
        [880, 240, 9],
      ],
      0.16,
      929,
    );
    return (t, dt) =>
      sing(t, dt) *
      (arch(t, 0.02, 0.22, 1.15, 0.4) +
        0.9 * arch(t, 1.25, 0.2, 2.3, 0.4) +
        arch(t, 2.42, 0.3, 4.55, 1.7));
  },
};

/** A broad foot pressed into wet sand, and drawn out again. */
const stiltStep: FieldSound = {
  seconds: 0.75,
  gain: 0.2,
  vary: 0.16,
  carry: 4,
  voice: () => {
    const random = noise(937);
    const sole = ring(128, 90);
    const wet = ring(620, 520);
    const grit = crumbs(941, 0.05, 240, 0.12);
    return (t, dt) => {
      const work = random();
      return (
        sole(work * hit(t, 0, 0.03), dt) * 15 +
        wet(work, dt) *
          (0.9 * arch(t, 0.01, 0.03, 0.2, 0.15) + 0.75 * arch(t, 0.42, 0.12, 0.66, 0.1)) +
        grit(t, dt) * 0.4
      );
    };
  },
};

/** A seal giving way: one wet click, and a little air. */
const shellOpen: FieldSound = {
  seconds: 0.6,
  gain: 0.17,
  vary: 0.2,
  carry: 3,
  voice: () => {
    const random = noise(947);
    const lip = ring(860, 150);
    const stone = ring(2300, 480);
    const hiss = ring(3600, 2200);
    return (t, dt) =>
      lip(hit(t, 0.01, 0.004), dt) * 34 +
      stone(random() * hit(t, 0.01, 0.003), dt) * 7 +
      hiss(random(), dt) * 0.5 * arch(t, 0.03, 0.06, 0.55, 0.4);
  },
};

/** A lid coming down hard on rock. */
const shellShut: FieldSound = {
  seconds: 0.4,
  gain: 0.22,
  vary: 0.14,
  carry: 4,
  voice: () => {
    const random = noise(953);
    const slab = ring(410, 70);
    const chip = ring(1700, 500);
    return (t, dt) => {
      const blow = hit(t, 0.004, 0.002);
      return slab(blow, dt) * 58 + chip(random() * blow, dt) * 9;
    };
  },
};

/** Thin and clear, and it takes its time to stop. Its notes are not quite in tune. */
const bellTouch: FieldSound = {
  seconds: 3.6,
  gain: 0.17,
  vary: 0.16,
  carry: 6,
  voice: () => {
    const body = partials([
      [523, 0.42, 0.95],
      [526.4, 0.36, 1.05],
      [1259, 0.2, 0.62],
      [1811, 0.12, 0.42],
      [2790, 0.07, 0.24],
      [262, 0.14, 0.7],
    ]);
    // Skin, not metal: it swells before it rings.
    return (t) => body(t) * Math.min(1, t / 0.045) * (1 + 0.12 * Math.sin(TAU * 4.6 * t));
  },
};

/** Animals of the land and the air. */
export const landSounds = callsOf([
  ['skirl_alarm', 'Sharp clicks. Small feet run for cover.', skirlAlarm],
  ['skirl_ask', 'A small rising note, close by. It sounds like a question.', skirlAsk],
  ['kite_call', 'A long thin cry, high overhead.', kiteCall],
  ['stilt_call', 'Three low hollow notes, from the edge of the water.', stiltCall],
  ['stilt_step', 'Something heavy steps slowly through wet sand.', stiltStep],
  ['rainback_open', 'A wet click. A stone has opened.', shellOpen],
  ['rainback_shut', 'A shell claps down on rock.', shellShut],
  ['bell_touch', 'A clear, soft note.', bellTouch],
]);

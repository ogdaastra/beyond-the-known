import type { FieldSound } from './field-sounds';
import { crumbs, hit, noise, ring, TAU } from './field-sounds';
import {
  carried,
  drowned,
  dulled,
  gullet,
  hollow,
  line,
  shriek,
  shut,
  together,
  under,
} from './gullet';
import { arch, callsOf } from './wildlife-sounds';

const { abs, max, min, sin } = Math;

/** Enough for the torn edge of a scream, and no more than a roar has in it. */
const EDGE = 24000;

/**
 * A short breath in, and then everything at once. It breaks upwards, holds, and falls apart on the way
 * down, and the trench gives it back for a long time.
 */
const stoopRoar: FieldSound = {
  seconds: 6.4,
  gain: 0.62,
  carry: 26,
  rate: EDGE,
  voice: () => {
    const from = 0.34;
    const chest = gullet({
      seed: 9011,
      pitch: line([from, 74], [0.62, 148], [1.5, 132], [2.5, 88], [3.4, 52]),
      push: (t) => arch(t, from, 0.07, 3.45, 1.7) ** 0.8,
      rough: line([from, 0.15], [1.2, 0.4], [3, 1]),
      growl: line([from, 31], [1.2, 43], [3, 24]),
      breath: 0.12,
      hollows: [
        [210, 110, 1],
        [470, 150, 1.25],
        [930, 220, 0.9],
        [1720, 380, 0.55],
        [2900, 700, 0.3],
      ],
      mouth: line([from, 0.72], [0.8, 1.22], [2.2, 1.02], [3.4, 0.7]),
      drive: 2.6,
    });
    const scream = shriek(
      9013,
      line([from, 620], [0.66, 1380], [1.3, 1210], [2.2, 860], [2.9, 430]),
      (t) => 0.85 * arch(t, from + 0.04, 0.14, 2.9, 1.5) ** 1.3,
      line([from, 58], [1.1, 88], [2.6, 47]),
    );
    const weight = under(line([from, 71], [1, 58], [3.4, 36]), (t) => arch(t, from, 0.05, 3.7, 2));
    const random = noise(9017);
    const gulp = hollow(420);
    const inward = (t: number, dt: number) =>
      gulp(random() * arch(t, 0, 0.27, 0.33, 0.045) ** 2, 420 + 1900 * t, dt) * 0.8;
    return carried(
      drowned(together([chest, 0.85], [scream, 0.34], [weight, 0.4], [inward, 0.6]), {
        ...{ seconds: 4.2, wet: 0.3, dull: 1500, wall: 0.09 },
      }),
      330,
      0.34,
      2.6,
    );
  },
};

/** Slow wet clicks, right behind the ear, that crowd together. Something is being measured. */
const stoopClicks: FieldSound = {
  seconds: 2.6,
  gain: 0.3,
  vary: 0.05,
  carry: 20,
  rate: EDGE,
  voice: () => {
    const random = noise(9101);
    const [cheek, tooth, hole] = [ring(690, 130), ring(2350, 420), ring(262, 90)];
    let [next, last, count] = [0.05, -9, 0];
    const throat = gullet({
      seed: 9103,
      pitch: line([0, 26], [2.2, 38]),
      push: (t) => 0.5 * arch(t, 0.3, 1.2, 2.5, 0.4),
      rough: () => 1,
      breath: 0.3,
      hollows: [
        [330, 90, 1],
        [880, 200, 0.8],
        [2100, 500, 0.3],
      ],
    });
    return drowned(
      (t, dt) => {
        if (t >= next && t < 2.35) {
          last = next;
          count++;
          next += max(0.034, 0.3 * 0.83 ** count) * (1 + 0.12 * random());
        }
        const blow = hit(t, last, 0.0016) * (0.7 + 0.3 * random()) * min(1, 0.45 + 0.05 * count);
        return (
          cheek(blow, dt) * 46 +
          tooth(blow * random(), dt) * 20 +
          hole(blow, dt) * 14 +
          throat(t, dt) * 0.045
        );
      },
      { seconds: 1.8, wet: 0.2, dull: 1300 },
    );
  },
};

/** A long way off, a trill that slides down and down, shaking wider as it goes. */
const stoopFar: FieldSound = {
  seconds: 9,
  gain: 0.27,
  vary: 0.05,
  carry: 45,
  rate: 12000,
  voice: () => {
    let [a, b, shake] = [0, 0, 0];
    const slide = line([0.1, 910], [1.4, 720], [4.6, 268]);
    return drowned(
      (t, dt) => {
        shake = (shake + (9.5 - 0.95 * t) * dt) % 1;
        const wide = 0.02 + 0.027 * min(5, t);
        const now = slide(t) * (1 + wide * sin(TAU * shake));
        a = (a + now * dt) % 1;
        b = (b + now * 1.505 * dt) % 1;
        const loud = arch(t, 0.05, 1.3, 5.2, 1.6) * (0.72 + 0.28 * sin(TAU * shake + 1));
        return (sin(TAU * a) + 0.3 * sin(TAU * b) + 0.22 * sin(2 * TAU * a)) * loud * 0.6;
      },
      { seconds: 5.5, wet: 0.72, dull: 900, wall: 0.16 },
    );
  },
};

/** Six metres of legs over you, and a horn as long as a house. It isn't angry. It is only that big. */
const hoopRoar: FieldSound = {
  seconds: 8.5,
  gain: 0.55,
  vary: 0.03,
  carry: 26,
  rate: 16000,
  voice: () => {
    const horn = (seed: number, by: number, at: number) =>
      gullet({
        seed,
        pitch: (t) => by * line([at, 58], [at + 0.6, 82], [3.4, 78], [5.2, 49])(t),
        push: (t) => arch(t, at, 0.5, 5.4, 2.1) * 0.85,
        rough: line([0, 0.12], [3, 0.2], [5, 0.75]),
        breath: 0.05,
        hollows: [
          [165, 50, 1],
          [330, 70, 1.3],
          [495, 90, 1.1],
          [840, 160, 0.7],
          [1480, 320, 0.35],
        ],
        mouth: line([at, 0.8], [1.8, 1.1], [5, 0.84]),
        drive: 1.8,
      });
    return carried(
      drowned(
        together(
          [horn(9201, 1, 0.05), 0.7],
          [horn(9203, 1.507, 0.32), 0.5],
          [under(line([0, 41], [1, 41], [5.4, 26]), (t) => arch(t, 0.05, 0.4, 5.6, 2.2)), 0.4],
        ),
        { seconds: 5, wet: 0.36, dull: 1100, wall: 0.11 },
      ),
      230,
      0.32,
      2.2,
    );
  },
};

/** From straight overhead. It opens like a door in the sky, and goes on opening. */
const overRoar: FieldSound = {
  seconds: 8.5,
  gain: 0.5,
  vary: 0.03,
  carry: 28,
  rate: 16000,
  voice: () => {
    const song = gullet({
      seed: 9301,
      pitch: line([0.1, 96], [1.7, 128], [2.5, 247], [3.3, 232], [5.1, 104]),
      push: (t) => arch(t, 0.05, 1.5, 5.3, 1.8) * (0.7 + 0.3 * sin(TAU * (5 + t) * t * 0.2)),
      rough: line([0, 0.1], [2.4, 0.15], [2.6, 0.7], [3.4, 0.25], [5, 0.8]),
      breath: 0.09,
      hollows: [
        [250, 80, 1],
        [520, 120, 1.2],
        [1080, 240, 0.7],
        [2100, 500, 0.3],
      ],
      mouth: line([0, 0.7], [2.6, 1.35], [5, 0.8]),
      drive: 1.7,
    });
    const crest = shriek(
      9303,
      line([1.9, 520], [2.6, 1010], [4.2, 610]),
      (t) => 0.5 * arch(t, 2, 0.6, 4.4, 1.5),
      () => 23,
      [1, 1.334, 2.67],
    );
    return carried(
      drowned(together([song, 0.8], [crest, 0.22]), {
        ...{ seconds: 6, wet: 0.42, dull: 1400, wall: 0.13 },
      }),
      200,
      0.5,
      1.9,
    );
  },
};

/** The one that goes round between two seas, with somebody at its side. */
const giantRoar: FieldSound = {
  seconds: 8,
  gain: 0.52,
  vary: 0.03,
  carry: 27,
  rate: 16000,
  voice: () => {
    const moan = gullet({
      seed: 9401,
      pitch: line([0.05, 66], [1.2, 112], [2, 98], [3, 151], [4.8, 61]),
      push: (t) => arch(t, 0.05, 0.6, 5, 1.7) * (1 - 0.55 * arch(t, 1.9, 0.12, 2.35, 0.16)),
      rough: line([0, 0.15], [1.8, 0.3], [3, 0.35], [5, 1]),
      growl: line([0, 19], [5, 11]),
      breath: 0.08,
      hollows: [
        [190, 70, 1],
        [410, 110, 1.3],
        [760, 190, 0.9],
        [1500, 380, 0.4],
      ],
      mouth: line([0, 0.75], [1.2, 1.1], [2.1, 0.8], [3.1, 1.25], [5, 0.75]),
      drive: 2.1,
    });
    return carried(
      drowned(
        together(
          [moan, 0.85],
          [under(line([0, 52], [5, 31]), (t) => arch(t, 0, 0.5, 5.3, 2)), 0.4],
        ),
        { seconds: 4.6, wet: 0.34, dull: 1200, wall: 0.1 },
      ),
      260,
      0.32,
      2.3,
    );
  },
};

/** A hill turns over in its sleep, and says one word. */
const underGroan: FieldSound = {
  seconds: 9,
  gain: 0.5,
  vary: 0.03,
  carry: 24,
  rate: 12000,
  voice: () => {
    const word = gullet({
      seed: 9501,
      pitch: line([0.1, 38], [2.2, 57], [5.6, 29]),
      push: (t) => arch(t, 0.05, 1.7, 6, 2.6) * 0.8,
      rough: line([0, 0.9], [2.4, 0.45], [6, 1]),
      breath: 0.16,
      hollows: [
        [150, 60, 1],
        [310, 90, 1.6],
        [620, 170, 1.4],
        [1240, 300, 0.7],
      ],
      mouth: line([0, 0.7], [2.6, 1.15], [6, 0.66]),
      drive: 2.4,
    });
    return carried(
      drowned(
        together(
          [word, 0.9],
          [under(line([0, 34], [6, 24]), (t) => arch(t, 0, 1.4, 6.3, 3)), 0.35],
        ),
        { seconds: 6.5, wet: 0.4, dull: 800, wall: 0.15 },
      ),
      210,
      0.36,
      2.2,
    );
  },
};

/** Jaws as wide as a door, and all of the breath behind them. */
const cleftRoar: FieldSound = {
  seconds: 2.3,
  gain: 0.46,
  vary: 0.07,
  carry: 14,
  rate: EDGE,
  voice: () => {
    const hiss = noise(9601);
    const mouth = hollow(1500);
    const bark = gullet({
      seed: 9603,
      pitch: line([0, 108], [0.16, 176], [0.9, 69]),
      push: (t) => arch(t, 0, 0.03, 1.05, 0.75),
      rough: line([0, 0.6], [1, 1]),
      growl: () => 52,
      breath: 0.25,
      hollows: [
        [340, 150, 1],
        [860, 240, 1.2],
        [1900, 420, 0.8],
        [3300, 800, 0.4],
      ],
      mouth: line([0, 0.7], [0.18, 1.3], [1, 0.8]),
      drive: 2.4,
    });
    return carried(
      drowned(
        (t, dt) =>
          bark(t, dt) * 0.9 + mouth(hiss() * arch(t, 0, 0.05, 1.5, 1.2), 2300 - 700 * t, dt) * 0.5,
        { seconds: 1.4, wet: 0.2, dull: 1800, wall: 0.03 },
      ),
      200,
      0.6,
      2.4,
    );
  },
};

/** A second set of lungs under the first, for whatever keeps its ground on the bed. */
const wardenRoar: FieldSound = {
  seconds: 2.6,
  gain: 0.46,
  vary: 0.05,
  carry: 14,
  rate: EDGE,
  voice: () => {
    const grit = noise(9701);
    const sand = hollow(900);
    const roar = gullet({
      seed: 9703,
      pitch: line([0, 62], [0.25, 104], [1.5, 47]),
      push: (t) => arch(t, 0, 0.06, 1.7, 1),
      rough: line([0, 0.5], [0.5, 0.8], [1.6, 1]),
      growl: line([0, 27], [1.6, 17]),
      breath: 0.14,
      hollows: [
        [240, 100, 1],
        [560, 160, 1.4],
        [1130, 260, 1],
        [2250, 520, 0.4],
      ],
      mouth: line([0, 0.7], [0.3, 1.2], [1.6, 0.75]),
      drive: 2.6,
    });
    return carried(
      drowned(
        (t, dt) => roar(t, dt) * 0.95 + sand(grit() * arch(t, 0, 0.03, 0.9, 0.8), 850, dt) * 0.35,
        { seconds: 1.7, wet: 0.22, dull: 1300 },
      ),
      260,
      0.45,
      2.4,
    );
  },
};

/** What lies in wait, once it has stopped waiting. */
const latelightScream: FieldSound = {
  seconds: 2.7,
  gain: 0.45,
  vary: 0.05,
  carry: 12,
  rate: EDGE,
  voice: () => {
    const mud = noise(9801);
    const bed = hollow(260);
    const scream = shriek(
      9803,
      line([0.02, 480], [0.2, 1720], [0.7, 1490], [1.5, 700]),
      (t) => arch(t, 0.02, 0.06, 1.6, 1.1),
      line([0, 40], [0.3, 96], [1.5, 61]),
      [1, 1.41, 1.93, 2.77],
    );
    const throat = gullet({
      seed: 9807,
      pitch: line([0, 90], [0.3, 210], [1.4, 80]),
      push: (t) => arch(t, 0, 0.04, 1.5, 1),
      rough: () => 1,
      breath: 0.3,
      hollows: [
        [420, 180, 1],
        [1050, 260, 1],
        [2400, 600, 0.5],
      ],
      drive: 2.4,
    });
    return carried(
      drowned(
        (t, dt) =>
          scream(t, dt) * 0.42 +
          throat(t, dt) * 0.6 +
          bed(mud() * arch(t, 0, 0.05, 1.2, 1), 190, dt) * 0.8,
        { seconds: 2.4, wet: 0.24, dull: 1700 },
      ),
      200,
      0.6,
      1.8,
    );
  },
};

/** A furnace with a mouth. */
const cinderRoar: FieldSound = {
  seconds: 3.6,
  gain: 0.5,
  vary: 0.05,
  carry: 17,
  rate: EDGE,
  voice: () => {
    const roar = gullet({
      seed: 9901,
      pitch: line([0, 48], [0.4, 83], [1.5, 76], [2.6, 39]),
      push: (t) => arch(t, 0, 0.12, 2.7, 1.3),
      rough: line([0, 0.4], [1.2, 0.5], [2.6, 1]),
      growl: line([0, 21], [1, 34], [2.6, 15]),
      breath: 0.2,
      hollows: [
        [200, 80, 1],
        [430, 130, 1.5],
        [900, 220, 1.1],
        [1900, 480, 0.5],
      ],
      mouth: line([0, 0.7], [0.6, 1.15], [2.6, 0.72]),
      drive: 3,
    });
    const plates = [520, 1130, 1870].map((f) => ring(f, 30));
    const random = noise(9903);
    return carried(
      drowned(
        (t, dt) => {
          const jar = random() * abs(sin(TAU * 13 * t)) ** 9 * arch(t, 0.3, 0.3, 2.5, 1);
          return roar(t, dt) * 0.95 + plates.reduce((sum, one) => sum + one(jar, dt) * 1.2, 0);
        },
        { seconds: 3.4, wet: 0.28, dull: 1300 },
      ),
      280,
      0.42,
      2.5,
    );
  },
};

/** The last of its kind, close enough to hear what holds it together. It never raises its voice. */
const greatSigh: FieldSound = {
  seconds: 11,
  gain: 0.45,
  carry: 34,
  rate: 12000,
  voice: () => {
    const random = noise(9951);
    const lung = hollow(140);
    const joints = [118, 187, 263].map((f) => ring(f, 9));
    const grit = crumbs(9953, 0.4, 26, 5);
    const sigh = gullet({
      seed: 9957,
      pitch: line([0, 41.2], [3, 41.2], [7, 33]),
      push: (t) => arch(t, 0.6, 2.4, 7.6, 3.4) * 0.5,
      rough: line([0, 0.7], [3, 0.35], [7.5, 1]),
      breath: 0.3,
      hollows: [
        [165, 40, 1],
        [247, 50, 1.2],
        [495, 90, 1],
        [990, 240, 0.4],
      ],
      mouth: line([0, 0.85], [3.4, 1.06], [7.5, 0.8]),
      drive: 1.6,
    });
    let [phase, slip] = [0, 0];
    return carried(
      drowned(
        (t, dt) => {
          // Ribs that lean on each other, and let go a little at a time.
          phase += (7 + 5 * sin(t * 1.3)) * dt * arch(t, 0.3, 1.5, 7, 3);
          if (phase >= 1) {
            phase -= 1;
            slip = 0.5 + 0.5 * abs(random());
          }
          slip *= Math.exp(-dt / 0.0025);
          const frame = joints.reduce((sum, one) => sum + one(slip, dt) * 2.4, 0);
          const wash = random() * arch(t, 0, 2.6, 8, 4);
          return sigh(t, dt) * 0.8 + frame * 0.5 + lung(wash, 260, dt) * 0.5 + grit(t, dt) * 0.03;
        },
        { seconds: 7, wet: 0.45, dull: 900, wall: 0.17 },
      ),
      210,
      0.26,
      1.8,
    );
  },
};

/** The very large and the very angry, with their mouths open, right beside somebody. */
export const roars = callsOf([
  ['stoop_roar', 'It roars. It is right here.', shut(stoopRoar)],
  ['hoop_roar', 'A great horn sounds, straight overhead.', shut(hoopRoar)],
  ['over_roar', 'The water overhead opens up, and roars.', shut(overRoar)],
  ['giant_roar', 'It roars, close enough to feel in your teeth.', shut(giantRoar)],
  ['under_groan', 'The hill groans in its sleep.', shut(underGroan)],
  ['cleft_roar', 'Jaws open, and it barks at you.', shut(cleftRoar)],
  ['warden_roar', 'It roars. Get back.', shut(wardenRoar)],
  ['latelight_scream', 'It screams.', shut(latelightScream)],
  ['cinder_roar', 'A roar like a furnace door.', shut(cinderRoar)],
  ['great_sigh', 'Ribs creak, right beside you. It sighs.', shut(greatSigh)],
]);

/** Quieter than any of those, and heard first. */
export const stalking = { stoopFar: shut(stoopFar), stoopClicks: shut(stoopClicks) };

/** What the dark says when nobody is there. Each is made a few ways, so that no two are alike. */
type Way = readonly [seed: number, size: number];
const ways = (make: (...way: Way) => FieldSound['voice'], ...list: readonly Way[]) => {
  const [first = [1, 1] as Way, ...others] = list;
  return { voice: make(...first), takes: others.map((way) => make(...way)) };
};
const FAR = { gain: 0.24, carry: 60, rate: 12000 } as const;

/** Something with lungs, on the other side of a great deal of water. */
const darkMoan: FieldSound = {
  ...{ ...FAR, seconds: 10, vary: 0.06 },
  ...ways(
    (seed, size) => () => {
      const moan = gullet({
        seed,
        pitch: (t) =>
          size * line([0.1, 92], [1.5, 131], [2.7, 118], [5.4, 64])(t) * (1 + 0.012 * sin(t * 31)),
        push: (t) => arch(t, 0.05, 1.4, 5.7, 2.5) * 0.6,
        rough: line([0, 0.1], [3, 0.3], [5.5, 0.8]),
        breath: 0.05,
        hollows: [
          [230 * size, 60, 1],
          [440 * size, 80, 1.2],
          [810 * size, 160, 0.7],
        ],
        mouth: line([0, 0.8], [2, 1.15], [5.5, 0.76]),
      });
      return carried(
        drowned(moan, { seconds: 7, wet: 0.86, dull: 620, wall: 0.21 }),
        220,
        0.34,
        1.3,
      );
    },
    ...([
      [8011, 1],
      [8017, 0.78],
      [8023, 1.26],
    ] as const),
  ),
};

/** A note that can't keep still. It climbs, thinks better of it, and slides off sideways. */
const darkWarble: FieldSound = {
  ...{ ...FAR, seconds: 9, gain: 0.19, vary: 0.07 },
  ...ways(
    (seed, size) => () => {
      const random = noise(seed);
      let [a, b, shake, drift] = [0, 0, 0, 0];
      const climb = line([0, 310], [1.1, 420], [2.2, 365], [3.1, 560], [5, 240]);
      return drowned(
        (t, dt) => {
          drift += (random() - drift) * (1 - Math.exp(-dt * 3));
          shake = (shake + (4.2 + 3.4 * sin(t * 0.9)) * dt) % 1;
          const now = climb(t) * size * (1 + (0.035 + 0.02 * t) * sin(TAU * shake) + drift);
          a = (a + now * dt) % 1;
          b = (b + now * 0.997 * dt + 0.6 * dt) % 1;
          return (sin(TAU * a) + 0.8 * sin(TAU * b)) * arch(t, 0.05, 0.9, 5.4, 2) * 0.5;
        },
        { seconds: 6, wet: 0.8, dull: 950, wall: 0.18 },
      );
    },
    ...([
      [8111, 1],
      [8117, 0.71],
      [8123, 1.19],
    ] as const),
  ),
};

/** Rock with too much on top of it, or something that sounds the same. */
const darkGroan: FieldSound = {
  ...{ ...FAR, seconds: 9.5, vary: 0.08 },
  ...ways(
    (seed, size) => () => {
      const random = noise(seed);
      const beams = [131, 219, 347, 563, 904].map((f) => ring(f * size, 7 + f * 0.02));
      const lean = line([0, 9], [1.6, 26], [2.6, 17], [4.6, 44], [6, 12]);
      let [phase, slip] = [0, 0];
      return carried(
        drowned(
          (t, dt) => {
            phase += lean(t) * (1 + 0.3 * random()) * dt;
            if (phase >= 1) {
              phase -= 1;
              slip = 0.45 + 0.55 * abs(random());
            }
            slip *= Math.exp(-dt / 0.0016);
            const work = slip * arch(t, 0.05, 1.3, 6.1, 1.9);
            return beams.reduce((sum, one, i) => sum + one(work, dt) * (0.5 + 0.28 * i), 0);
          },
          { seconds: 6.5, wet: 0.74, dull: 780, wall: 0.2 },
        ),
        220,
        0.2,
        1.6,
      );
    },
    ...([
      [8211, 1],
      [8217, 0.8],
      [8223, 1.33],
    ] as const),
  ),
};

/** One great bubble of a sound, that goes up at the end and stops. */
const darkSwell: FieldSound = {
  ...{ ...FAR, seconds: 7, gain: 0.27, vary: 0.08 },
  ...ways(
    (seed, size) => () => {
      const random = noise(seed);
      const body = hollow(38);
      const upper = hollow(90);
      const rise = line([0, 62], [1.6, 84], [2.5, 210], [2.8, 262]);
      return carried(
        drowned(
          (t, dt) => {
            const work = random() * arch(t, 0, 1.7, 2.82, 0.12);
            const now = rise(t) * size;
            return body(work, now, dt) * 3 + upper(work, now * 2.4, dt) * 1.6;
          },
          { seconds: 5.5, wet: 0.7, dull: 700, wall: 0.24 },
        ),
        180,
        0.5,
        1.3,
      );
    },
    ...([
      [8311, 1],
      [8317, 1.4],
    ] as const),
  ),
};

/** Something shut, a long way in, and then again. No two of them are the same time apart. */
const darkKnock: FieldSound = {
  ...{ ...FAR, seconds: 6, gain: 0.25, vary: 0.05 },
  ...ways(
    (seed, size) => () => {
      const random = noise(seed);
      const door = [152, 331, 587].map((f) => ring(f * size, 24));
      const edge = dulled(900);
      return carried(
        drowned(
          (t, dt) => {
            let blow = 0;
            for (const at of [0.05, 0.42, 2.1]) blow += hit(t, at, 0.004);
            const work = edge(blow * (0.7 + 0.3 * random()), dt);
            return door.reduce((sum, one, i) => sum + one(work, dt) * (3 - 0.4 * i), 0);
          },
          { seconds: 5, wet: 0.66, dull: 800, wall: 0.19 },
        ),
        230,
        0.22,
        1.6,
      );
    },
    ...([
      [8411, 1],
      [8417, 0.82],
    ] as const),
  ),
};

export const darkSounds = callsOf([
  ['dark_moan', 'Very far off, something moans.', shut(darkMoan)],
  ['dark_warble', 'A thin note wavers in the dark, and slides away.', shut(darkWarble)],
  ['dark_groan', 'Something creaks, a long way down.', shut(darkGroan)],
  ['dark_swell', 'A low sound swells up out of nothing, and stops.', shut(darkSwell)],
  ['dark_knock', 'Something knocks, far away, and stops.', shut(darkKnock)],
]);

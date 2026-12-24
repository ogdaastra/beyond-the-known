import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, crumbs, hit, noise, partials, ring, type FieldSound } from './field-sounds';
import { arch, callsOf, throat, valley } from './wildlife-sounds';

/** The lowest note of the call. The other three are two, three and four times as high. */
const ROOT = 82.41;
/** Seconds into a call at which each of its notes begins. The light in its throat goes by these. */
export const CALL_NOTES = [0.1, 1.2, 2.3, 3.4] as const;
/** Seconds after the last one begins at which an answer brings all four of them back together. */
const TOGETHER = 1.5;

/** One long note out of a chamber as large as a room: it swells, and slides up into its place. */
function chamber(n: number, at: number, long: number, seed: number) {
  const random = noise(seed);
  const breath = ring(ROOT * (n + 1), 9 + 5 * n);
  let phase = 0;
  return (t: number, dt: number) => {
    const since = t - at;
    if (since < 0) return 0;
    const slide = 1 - 0.045 * Math.exp(-since / 0.11) + 0.0035 * Math.sin(TAU * 4.6 * since);
    phase = (phase + ROOT * (n + 1) * slide * dt) % 1;
    const wave =
      Math.sin(TAU * phase) +
      0.34 * Math.sin(2 * TAU * phase + 0.4) +
      0.15 * Math.sin(3 * TAU * phase) +
      0.06 * Math.sin(5 * TAU * phase);
    const loud = arch(since, 0, 0.17, long, long * 0.68) ** 1.3;
    return loud * (0.5 * wave + breath(random(), dt) * 5) * (1 - 0.13 * n);
  };
}

const call = (answers: boolean): FieldSound['voice'] => {
  return () => {
    const parts = CALL_NOTES.map((at, n) => chamber(n, at, 1.75, 5003 + n));
    const last = CALL_NOTES[3] + TOGETHER;
    if (answers) parts.push(...CALL_NOTES.map((_, n) => chamber(n, last, 4.4, 5021 + n)));
    const end = answers ? 11.9 : 8.4;
    const voice = valley(
      (t, dt) => {
        let sum = 0;
        for (const part of parts) sum += part(t, dt);
        return sum;
      },
      ...([answers ? 0.36 : 0.5, 0.66] as const),
    );
    return (t, dt) => voice(t, dt) * arch(t, 0, 0.02, end, 1.6);
  };
};

/** Everything that has light in it draws a breath, a long way off, and lets it go. */
const echo: FieldSound = {
  seconds: 5,
  gain: 0.12,
  carry: 60,
  rate: 8000,
  voice: () => {
    const random = noise(5101);
    const walls = [58, 83, 123].map((f) => ring(f, 9));
    return (t, dt) => {
      const work = random() * arch(t, 0, 1.6, 4.95, 2.8);
      let sum = 0;
      for (const part of walls) sum += part(work, dt) * 11;
      return sum;
    };
  },
};

/** Fifty metres of it going by: water dragged along, and joints as large as doors. */
const passes: FieldSound = {
  seconds: 7,
  gain: 0.3,
  carry: 24,
  rate: 12000,
  voice: () => {
    const random = noise(5201);
    const water = ring(120, 120);
    const deep = ring(41, 16);
    const joints = [71, 113].map((f) => ring(f, 12));
    const creaks = [1.1, 2.7, 3.4, 5.2];
    return (t, dt) => {
      const breath = random();
      const sway = 0.62 + 0.38 * Math.sin(TAU * 0.42 * t - 1);
      let work = 0;
      for (const at of creaks)
        work += arch(t, at, 0.12, at + 0.55, 0.3) * (0.4 + 0.6 * (t % 0.05 < 0.02 ? 1 : 0));
      let sum = 0;
      for (const part of joints) sum += part(breath * work, dt) * 9;
      const rush = arch(t, 0, 2.2, 6.95, 3) * sway;
      return water(breath * rush, dt) * 2.4 + deep(breath * rush, dt) * 13 + sum;
    };
  },
};

/** Two dozen soft bodies drawn into a knot. */
const tie: FieldSound = {
  seconds: 1.7,
  gain: 0.2,
  vary: 0.08,
  carry: 9,
  voice: () => {
    const random = noise(5303);
    const silk = [620, 980, 1710].map((f, i) => ring(f, 160 + i * 120));
    return (t, dt) => {
      const pull = arch(t, 0, 1.05, 1.32, 0.12) ** 2;
      const flutter = 0.55 + 0.45 * Math.sin(TAU * (9 + 13 * t) * t);
      const work = random() * (pull * flutter + 0.5 * hit(t, 1.3, 0.05));
      let sum = 0;
      for (const part of silk) sum += part(work, dt) * 2.4;
      return sum * arch(t, 0, 0.01, 1.69, 0.2);
    };
  },
};

/** Claws going into sand, a few at a time and then all at once. */
const dig: FieldSound = {
  seconds: 0.9,
  gain: 0.22,
  vary: 0.14,
  carry: 4,
  voice: () => {
    const random = noise(5407);
    const sand = ring(2300, 1900);
    const shell = ring(720, 160);
    return (t, dt) => {
      const scrape = Math.max(0, Math.sin(TAU * 13 * t)) ** 2 * arch(t, 0, 0.05, 0.62, 0.3);
      return (
        sand(random() * (scrape + 0.8 * arch(t, 0.4, 0.1, 0.88, 0.36)), dt) * 1.7 +
        shell(random() * scrape, dt) * 4
      );
    };
  },
};

/** What one of the herd has to say, once it is quiet again: low, round, and in no hurry. */
const low: FieldSound = {
  seconds: 3.2,
  gain: 0.27,
  vary: 0.09,
  carry: 15,
  rate: 12000,
  voice: () => {
    const sing = throat(
      (t) => 74 + 30 * Math.sin(Math.min(1, t / 2.6) * Math.PI) + 1.5 * Math.sin(t * 23),
      [
        [150, 60, 9],
        [330, 90, 10],
        [610, 140, 5],
      ],
      ...([0.05, 5501] as const),
    );
    return valley((t, dt) => sing(t, dt) * arch(t, 0.02, 0.5, 2.7, 1.1), 0.34, 0.5);
  },
};

/** Breath through a trunk as thick as a leg, as all of them close up. */
const huff: FieldSound = {
  seconds: 1.1,
  gain: 0.28,
  vary: 0.1,
  carry: 11,
  voice: () => {
    const random = noise(5603);
    const pipe = [180, 420, 860].map((f, i) => ring(f, 90 + i * 60));
    return (t, dt) => {
      const work = random() * (arch(t, 0, 0.03, 0.34, 0.24) + 0.7 * arch(t, 0.42, 0.04, 1.08, 0.5));
      let sum = 0;
      for (const part of pipe) sum += part(work, dt) * 4;
      return sum;
    };
  },
};

/** Nine hard fingers shaken against each other: dry, quick, and louder towards the end. */
const rattle: FieldSound = {
  seconds: 1.25,
  gain: 0.32,
  vary: 0.05,
  carry: 9,
  voice: () => {
    const random = noise(5701);
    const husk = [940, 1560, 2480].map((f) => ring(f, 210));
    const hollow = ring(230, 60);
    return (t, dt) => {
      const shake = Math.max(0, Math.sin(TAU * (17 + 9 * t) * t)) ** 6;
      const work = random() * shake * arch(t, 0, 0.5, 1.23, 0.1);
      let sum = 0;
      for (const part of husk) sum += part(work, dt) * 4;
      return sum + hollow(work, dt) * 7;
    };
  },
};

/** It leaves the bed, and most of the bed comes with it. */
const lunge: FieldSound = {
  seconds: 1.2,
  gain: 0.34,
  vary: 0.06,
  carry: 9,
  voice: () => {
    const random = noise(5801);
    const mud = [96, 210, 460].map((f, i) => ring(f, 60 + i * 70));
    return (t, dt) => {
      const work = random() * (arch(t, 0, 0.09, 1.18, 0.95) + hit(t, 0.02, 0.05));
      let sum = 0;
      for (const part of mud) sum += part(work, dt) * 4;
      return sum;
    };
  },
};

/** Shut, all round, and let go again. */
const snap: FieldSound = {
  seconds: 1.3,
  gain: 0.35,
  vary: 0.05,
  carry: 9,
  voice: () => {
    const random = noise(5903);
    const clap = [310, 720, 1380].map((f) => ring(f, 120));
    const body = partials([
      [58, 1, 0.16],
      [91, 0.6, 0.11],
    ]);
    const loose = crumbs(5907, 0.5, 130, 0.22);
    return (t, dt) => {
      const work =
        random() * (hit(t, 0.004, 0.012) + 0.5 * hit(t, 0.05, 0.02) + 0.3 * hit(t, 0.62, 0.03));
      let sum = 0;
      for (const part of clap) sum += part(work, dt) * 9;
      return (sum + body(t) + loose(t, dt) * 0.4) * arch(t, 0, 0.002, 1.29, 0.2);
    };
  },
};

/** Six feet like anvils, brought down together, and hot plates that ring as they go up. */
const stamp: FieldSound = {
  seconds: 1.8,
  gain: 0.35,
  vary: 0.05,
  carry: 13,
  rate: 16000,
  voice: () => {
    const random = noise(6007);
    const ground = partials([
      [44, 1, 0.24, 0.02],
      [71, 0.6, 0.15, 0.02],
      [44, 0.8, 0.24, 0.46],
      [71, 0.5, 0.15, 0.46],
    ]);
    const plates = [520, 1130, 1870].map((f) => ring(f, 45));
    return (t, dt) => {
      let work = 0;
      for (let i = 0; i < 9; i++) work += hit(t, 0.62 + i * 0.07, 0.006) * (0.4 + 0.07 * i);
      let sum = 0;
      for (const part of plates) sum += part(random() * work, dt) * 8;
      return (ground(t) + sum) * arch(t, 0, 0.004, 1.79, 0.3);
    };
  },
};

/** Close to a tonne of it, running. */
const charge: FieldSound = {
  seconds: 1.9,
  gain: 0.35,
  vary: 0.05,
  carry: 13,
  rate: 16000,
  voice: () => {
    const random = noise(6101);
    const ground = [48, 83, 140].map((f, i) => ring(f, 18 + i * 14));
    const grit = ring(900, 700);
    return (t, dt) => {
      let step = 0;
      for (let i = 0; i < 11; i++) step += hit(t, 0.02 + i * 0.155 - i * i * 0.002, 0.024);
      const live = arch(t, 0, 0.02, 1.88, 0.4);
      const work = random();
      let sum = 0;
      for (const part of ground) sum += part(work * step, dt) * 15;
      return (sum + grit(work * (0.25 + 0.5 * step), dt) * 0.9) * live;
    };
  },
};

const ram: FieldSound = {
  seconds: 1.2,
  gain: 0.35,
  vary: 0.04,
  carry: 13,
  rate: 16000,
  voice: () => {
    const random = noise(6203);
    const blow = partials([
      [39, 1, 0.26],
      [67, 0.8, 0.17],
      [118, 0.4, 0.09],
    ]);
    const plate = [340, 810].map((f) => ring(f, 70));
    return (t, dt) => {
      let sum = 0;
      for (const part of plate) sum += part(random() * hit(t, 0, 0.012), dt) * 10;
      return (blow(t) + sum) * arch(t, 0, 0.002, 1.19, 0.3);
    };
  },
};

/** Eleven plates, one after another from the front. Then it is a stone. */
const shut: FieldSound = {
  seconds: 1.4,
  gain: 0.32,
  vary: 0.05,
  carry: 12,
  voice: () => {
    const random = noise(6301);
    const plates = [290, 640, 1210].map((f) => ring(f, 60));
    const thud = partials([[52, 1, 0.2, 0.78]]);
    return (t, dt) => {
      let work = 0;
      for (let i = 0; i < 11; i++) work += hit(t, 0.02 + i * 0.068, 0.009) * (1 - 0.04 * i);
      let sum = 0;
      for (const part of plates) sum += part(random() * work, dt) * 9;
      return (sum + 0.9 * thud(t)) * arch(t, 0, 0.002, 1.39, 0.3);
    };
  },
};

/** Wide dry feet that leave the same skin in the same moment. */
const push: FieldSound = {
  seconds: 0.8,
  gain: 0.2,
  vary: 0.1,
  carry: 8,
  voice: () => {
    const random = noise(6407);
    const skin = [390, 760, 1290].map((f, i) => ring(f, 60 + i * 40));
    return (t, dt) => {
      let work = 0;
      for (let i = 0; i < 7; i++) work += hit(t, 0.01 + i * 0.047, 0.007) * (1 - 0.09 * i);
      const slide = 0.12 * arch(t, 0.1, 0.1, 0.79, 0.5);
      let sum = 0;
      for (const part of skin) sum += part(random() * (work + slide), dt) * 8;
      return sum;
    };
  },
};

/** Long thin legs, brought in one joint at a time. */
const fold: FieldSound = {
  seconds: 1,
  gain: 0.16,
  vary: 0.12,
  carry: 3,
  voice: () => {
    const random = noise(6501);
    const reed = [1180, 1930].map((f) => ring(f, 90));
    return (t, dt) => {
      let work = 0;
      for (const at of [0.02, 0.13, 0.19, 0.37, 0.46, 0.7]) work += hit(t, at, 0.006);
      let sum = 0;
      for (const part of reed) sum += part(random() * work, dt) * 9;
      return sum * arch(t, 0, 0.002, 0.99, 0.2);
    };
  },
};

/** Who lives in the rooms under the trench. */
export const soundingLifeSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<
  AudioCueId,
  FieldSound
>([
  // Said on every beat, so it is put into words only now and then, by the echo of it.
  [
    audioCueId('sounding_call'),
    { seconds: 8.5, gain: 0.35, carry: 75, rate: 8000, voice: call(false) },
  ],
  [
    audioCueId('sounding_answer'),
    {
      ...{ seconds: 12, gain: 0.35, carry: 90, rate: 8000, voice: call(true) },
      caption: 'Four notes, from very close. Then all four of them together.',
    },
  ],
  [
    audioCueId('sounding_echo'),
    { ...echo, caption: 'Four long notes went by, each higher than the last. Now it waits.' },
  ],
  ...callsOf([
    ['great_passes', 'Water drags at everything. Something enormous is going by.', passes],
    ['skein_tie', 'Soft bodies draw together, all along the string.', tie],
    ['comber_dig', 'Small claws dig in and hold.', dig],
    ['hangback_low', 'A low, round voice, from up under the roof.', low],
    ['hangback_huff', 'A huff of breath. The herd closes up.', huff],
    ['latelight_warn', 'A dry rattle, all round. A warning.', rattle],
    ['latelight_rush', 'The bed bursts open.', lunge],
    ['latelight_strike', 'Hard fingers snap shut, and let go.', snap],
    ['cinder_warn', 'Heavy feet stamp, and hot plates ring. A warning.', stamp],
    ['cinder_rush', 'Something heavy is running.', charge],
    ['cinder_strike', 'A blow like a falling door.', ram],
    ['cinder_shut', 'Heavy plates clap shut, one after another.', shut],
    ['skate_push', 'Dozens of light feet push off together.', push],
    ['listener_fold', 'Something very thin folds itself up.', fold],
  ]),
]);

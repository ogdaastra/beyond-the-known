import { audioCueId, type AudioCueId } from '../contracts';

/** A short sound computed once on first use. No file to download, and no tone generator feel. */
export interface FieldSound {
  readonly seconds: number;
  readonly gain: number;
  readonly caption?: string;
  /** Random pitch spread, so repeated work never sounds like one sample. */
  readonly vary?: number;
  /** Metres it carries before it begins to fade. A metre when absent. */
  readonly carry?: number;
  /** Samples a second. Long low calls need few, and are ready sooner. */
  readonly rate?: number;
  /** Its end runs into its start, for something that hums on. */
  readonly loops?: true;
  /** Called for each sample in order. `t` is seconds from the start. */
  readonly voice: () => (t: number, dt: number) => number;
  /** The same thing happening again, made a little differently. No two in a row are the same one. */
  readonly takes?: readonly FieldSound['voice'][];
}

export const TAU = Math.PI * 2;

/** Which way of making a sound is being set up. The first is 0. */
let way = 0;
/** A little more or less than `n`, the same each time for the same way. The first way changes nothing. */
const about = (n: number, share: number) =>
  way ? n * (1 + share * Math.sin(way * 12.9898 + n * 0.731)) : n;

/**
 * The same work done again: other grains, other timing, and a body that is struck in another place.
 * A change of pitch alone still sounds like one recording played over and over.
 */
export const again = (voice: FieldSound['voice'], times: number): FieldSound['voice'][] =>
  Array.from({ length: times }, (_, i) => () => {
    way = i + 1;
    try {
      return voice();
    } finally {
      way = 0;
    }
  });

/** Seeded, so every player hears the same material. */
export function noise(seed: number): () => number {
  let state = seed + way * 7919;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return state / 2147483648;
  };
}

/** Two-pole resonator: noise in, a struck body out. */
export function ring(middle: number, breadth: number) {
  const [frequency, width] = [about(middle, 0.05), about(breadth, 0.16)];
  let a = 0;
  let b = 0;
  return (input: number, dt: number) => {
    const r = Math.exp(-Math.PI * width * dt);
    const out = (1 - r) * input + 2 * r * Math.cos(TAU * frequency * dt) * a - r * r * b;
    b = a;
    a = out;
    return out;
  };
}

export const hit = (t: number, at: number, decay: number) =>
  t < at ? 0 : Math.exp((at - t) / decay);

export function partials(notes: readonly (readonly [number, number, number, number?])[]) {
  const list = notes.map(
    ([frequency, level, decay, at = 0], i) =>
      [frequency, about(level + i, 0.3 / (1 + i)) - i, about(decay, 0.14), about(at, 0.1)] as const,
  );
  return (t: number) => {
    let sum = 0;
    for (const [frequency, level, decay, at] of list)
      if (t >= at) sum += level * Math.sin(TAU * frequency * (t - at)) * hit(t, at, decay);
    return sum;
  };
}

/** Particles falling after a blow: sparse ticks that thin out. */
export function crumbs(seed: number, from: number, rate: number, decay: number) {
  const random = noise(seed);
  const body = ring(3100, 900);
  let level = 0;
  return (t: number, dt: number) => {
    const live = hit(t, from, decay);
    if (t >= from && Math.abs(random()) < rate * dt * live) level = 0.4 + 0.6 * Math.abs(random());
    level *= Math.exp(-dt / 0.004);
    return body(random() * level, dt) * 9;
  };
}

/** Two close notes that beat against each other. Easy to place by ear, and unlike any machine. */
const marker = () =>
  partials([
    [784, 0.45, 0.13],
    [790, 0.4, 0.13],
    [1568, 0.1, 0.05],
    [784, 0.4, 0.2, 0.26],
    [790, 0.36, 0.2, 0.26],
  ]);

/** Water boiling under a weight of water: a low roar with bubbles knocking through it. */
const seethe: FieldSound = {
  seconds: 2.6,
  gain: 0.3,
  vary: 0.12,
  voice: () => {
    const random = noise(757);
    const roar = ring(92, 70);
    const throat = ring(240, 120);
    const knock = ring(410, 60);
    return (t, dt) => {
      const work = random();
      const swell = Math.min(1, t / 0.7) * Math.min(1, (2.6 - t) / 0.9);
      return (
        (roar(work, dt) * 1.6 + throat(work, dt) * 0.5) * swell +
        knock(Math.abs(random()) < 14 * dt ? 1 : 0, dt) * 26 * swell
      );
    };
  },
};

export const fieldSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<AudioCueId, FieldSound>([
  [
    audioCueId('gather_stone'),
    {
      seconds: 0.55,
      gain: 0.32,
      vary: 0.12,
      voice: () => {
        const random = noise(11);
        const low = ring(180, 90);
        const crack = ring(1450, 700);
        const fall = crumbs(12, 0.05, 160, 0.16);
        return (t, dt) =>
          low(random() * hit(t, 0, 0.012), dt) * 16 +
          crack(random() * hit(t, 0, 0.007), dt) * 6 +
          fall(t, dt) * 0.5;
      },
    },
  ],
  [
    audioCueId('gather_crystal'),
    {
      seconds: 0.9,
      gain: 0.2,
      vary: 0.09,
      voice: () => {
        const random = noise(21);
        const tap = ring(2600, 1200);
        const chime = partials([
          [1318, 0.4, 0.22],
          [2217, 0.26, 0.15],
          [3490, 0.18, 0.1],
          [4870, 0.1, 0.07],
          [1760, 0.12, 0.3, 0.06],
        ]);
        const fall = crumbs(22, 0.04, 120, 0.2);
        return (t, dt) => tap(random() * hit(t, 0, 0.005), dt) * 6 + chime(t) + fall(t, dt) * 0.5;
      },
    },
  ],
  [
    audioCueId('gather_plant'),
    {
      seconds: 0.5,
      gain: 0.3,
      vary: 0.16,
      voice: () => {
        const random = noise(31);
        const leaf = ring(1900, 1700);
        const stem = ring(520, 260);
        const snaps = crumbs(32, 0.02, 90, 0.14);
        return (t, dt) => {
          // A pull that builds, then gives.
          const pull = t < 0.2 ? (t / 0.2) ** 2 : hit(t, 0.2, 0.045);
          return (
            leaf(random() * pull, dt) * 2.4 +
            stem(random() * hit(t, 0.2, 0.012), dt) * 12 +
            snaps(t, dt) * 0.7
          );
        };
      },
    },
  ],
  [
    audioCueId('gather_grain'),
    {
      seconds: 0.55,
      gain: 0.26,
      vary: 0.14,
      voice: () => {
        const random = noise(41);
        const sand = ring(2700, 2400);
        const body = ring(420, 380);
        return (t, dt) => {
          const scoop = Math.sin(Math.min(1, t / 0.42) * Math.PI) ** 1.5;
          const grit = 0.55 + 0.45 * Math.abs(random());
          return sand(random() * scoop * grit, dt) * 2.2 + body(random() * scoop * grit, dt) * 1.6;
        };
      },
    },
  ],
  [
    audioCueId('item_gained'),
    {
      seconds: 0.5,
      gain: 0.11,
      voice: () =>
        partials([
          [587.33, 0.5, 0.1],
          [1174.66, 0.16, 0.05],
          [880, 0.55, 0.15, 0.075],
          [1760, 0.16, 0.07, 0.075],
        ]),
    },
  ],
  [
    audioCueId('survey_ping'),
    {
      seconds: 1.5,
      gain: 0.13,
      voice: () =>
        partials([
          [932, 0.5, 0.2],
          [1864, 0.12, 0.09],
          [932, 0.24, 0.2, 0.34],
          [932, 0.12, 0.2, 0.68],
          [932, 0.06, 0.2, 1.02],
        ]),
    },
  ],
  [
    audioCueId('denied'),
    {
      seconds: 0.32,
      gain: 0.16,
      voice: () =>
        partials([
          [196, 0.6, 0.045],
          [392, 0.2, 0.025],
          [174.6, 0.6, 0.06, 0.12],
          [349.2, 0.2, 0.03, 0.12],
        ]),
    },
  ],
  // The bracelet strikes a light, and the picture catches and settles over it.
  [
    audioCueId('kit_open'),
    {
      seconds: 0.62,
      gain: 0.17,
      voice: () => {
        const random = noise(51);
        const spark = ring(3400, 1300);
        const tube = ring(1240, 260);
        let phase = 0;
        return (t, dt) => {
          phase += (210 + 420 * Math.min(1, t / 0.2)) * dt;
          // It catches at the third try.
          const caught = t > 0.17 ? 1 : (t * 18) % 1 < 0.45 ? 0.6 : 0.05;
          const live = caught * Math.min(1, t / 0.01) * hit(t, 0.2, 0.13);
          const work = random();
          return (
            live * 0.3 * (Math.sin(TAU * phase) + 0.45 * Math.sin(TAU * phase * 3.01)) +
            spark(work * live, dt) * 1.1 +
            tube(work * hit(t, 0.17, 0.03), dt) * 2.6
          );
        };
      },
    },
  ],
  [
    audioCueId('kit_close'),
    {
      seconds: 0.3,
      gain: 0.13,
      voice: () => {
        const random = noise(57);
        const spark = ring(2700, 1200);
        let phase = 0;
        return (t, dt) => {
          phase += (640 - 1500 * Math.min(0.3, t)) * dt;
          const live = Math.min(1, t / 0.008) * hit(t, 0.03, 0.045);
          return live * 0.45 * Math.sin(TAU * phase) + spark(random() * live, dt) * 0.9;
        };
      },
    },
  ],
  [
    audioCueId('kit_move'),
    {
      seconds: 0.14,
      gain: 0.18,
      vary: 0.1,
      voice: () => {
        const random = noise(61);
        const tap = ring(640, 240);
        const cloth = ring(1700, 1500);
        return (t, dt) =>
          tap(random() * hit(t, 0.02, 0.006), dt) * 11 +
          cloth(random() * hit(t, 0, 0.03), dt) * 0.9;
      },
    },
  ],
  [
    audioCueId('kit_fit'),
    {
      seconds: 0.42,
      gain: 0.22,
      voice: () => {
        const random = noise(71);
        const latch = ring(1500, 130);
        const seat = ring(310, 90);
        return (t, dt) => {
          const strike = hit(t, 0, 0.004) + hit(t, 0.13, 0.005);
          return latch(random() * strike, dt) * 13 + seat(random() * hit(t, 0.13, 0.012), dt) * 14;
        };
      },
    },
  ],
  [
    audioCueId('fabricate_run'),
    {
      seconds: 1,
      gain: 0.12,
      voice: () => {
        const random = noise(81);
        const air = ring(2100, 1500);
        return (t, dt) => {
          const edge = Math.min(1, t / 0.12, (1 - t) / 0.12);
          const travel = 0.5 + 0.5 * Math.sin(TAU * 2 * t);
          const motor =
            Math.sin(TAU * 118 * t) * 0.4 +
            Math.sin(TAU * 236 * t + 0.6 * Math.sin(TAU * 4 * t)) * 0.26 +
            Math.sin(TAU * 472 * t) * 0.07 * travel;
          return edge * (motor + air(random() * (0.25 + 0.75 * travel), dt) * 0.9);
        };
      },
    },
  ],
  [
    audioCueId('fabricate_done'),
    {
      seconds: 1.1,
      gain: 0.14,
      voice: () =>
        partials([
          [440, 0.5, 0.2],
          [880, 0.14, 0.09],
          [659.25, 0.5, 0.24, 0.11],
          [1318.5, 0.12, 0.1, 0.11],
          [987.77, 0.42, 0.34, 0.22],
          [1975.5, 0.1, 0.12, 0.22],
        ]),
    },
  ],
  [
    audioCueId('latch_work'),
    {
      seconds: 0.5,
      gain: 0.26,
      vary: 0.1,
      voice: () => {
        const random = noise(91);
        const frame = ring(260, 60);
        const pin = ring(1240, 110);
        const scrape = ring(1900, 1200);
        return (t, dt) =>
          frame(random() * hit(t, 0.16, 0.014), dt) * 13 +
          pin(random() * (hit(t, 0.02, 0.005) + hit(t, 0.16, 0.006)), dt) * 11 +
          scrape(random() * Math.sin(Math.min(1, t / 0.16) * Math.PI) ** 2, dt) * 1.1;
      },
    },
  ],
  [
    audioCueId('hatch_open'),
    {
      seconds: 1.4,
      gain: 0.3,
      voice: () => {
        const random = noise(101);
        const seal = ring(2600, 2600);
        const hinge = ring(430, 26);
        const panel = ring(172, 22);
        return (t, dt) => {
          const breath = hit(t, 0, 0.16) * Math.min(1, t / 0.01);
          const creak = t > 0.14 && t < 0.62 ? 0.12 * (1 + Math.sin(TAU * (30 - 22 * t) * t)) : 0;
          return (
            seal(random() * breath, dt) * 2.4 +
            hinge(random() * creak, dt) * 9 +
            panel(random() * hit(t, 0.64, 0.02), dt) * 30
          );
        };
      },
    },
  ],
  [
    audioCueId('cut_metal'),
    {
      seconds: 0.46,
      gain: 0.2,
      vary: 0.08,
      voice: () => {
        const random = noise(111);
        const arc = ring(3300, 2600);
        const plate = ring(610, 70);
        return (t, dt) => {
          const edge = Math.min(1, t / 0.02, (0.46 - t) / 0.1);
          const flutter = 0.55 + 0.45 * Math.sign(Math.sin(TAU * 100 * t));
          return (
            edge *
            (arc(random() * flutter, dt) * 2.2 +
              plate(random() * 0.3, dt) * 5 +
              0.22 * Math.sin(TAU * 100 * t) * flutter)
          );
        };
      },
    },
  ],
  [
    audioCueId('plate_read'),
    {
      seconds: 0.3,
      gain: 0.12,
      vary: 0.05,
      voice: () =>
        partials([
          [1480, 0.34, 0.03],
          [1975, 0.3, 0.03, 0.07],
          [1480, 0.22, 0.03, 0.14],
        ]),
    },
  ],
  [
    audioCueId('plate_done'),
    {
      seconds: 1.5,
      gain: 0.15,
      voice: () =>
        partials([
          [369.99, 0.5, 0.4],
          [554.37, 0.4, 0.36, 0.12],
          [739.99, 0.4, 0.42, 0.24],
          [1108.7, 0.2, 0.3, 0.36],
          [2217.5, 0.07, 0.12, 0.36],
        ]),
    },
  ],
  [audioCueId('sled_ping'), { seconds: 1.2, gain: 0.17, voice: marker }],
  [
    audioCueId('sled_ping_first'),
    {
      seconds: 1.2,
      gain: 0.17,
      caption: 'A marker tone repeats nearby.',
      voice: marker,
    },
  ],
  [
    audioCueId('cell_fit'),
    {
      seconds: 0.9,
      gain: 0.2,
      voice: () => {
        const random = noise(121);
        const socket = ring(980, 120);
        const rise = partials([
          [220, 0.3, 0.3, 0.16],
          [330, 0.26, 0.3, 0.28],
          [495, 0.22, 0.34, 0.4],
        ]);
        return (t, dt) =>
          socket(random() * (hit(t, 0, 0.005) + hit(t, 0.12, 0.006)), dt) * 14 + rise(t);
      },
    },
  ],
  [
    audioCueId('drive_low'),
    {
      seconds: 0.8,
      gain: 0.12,
      voice: () =>
        partials([
          [659, 0.5, 0.08],
          [523, 0.5, 0.12, 0.2],
        ]),
    },
  ],
  [audioCueId('vent_seethe'), { ...seethe, caption: 'Hot water seethes nearby.' }],
  [audioCueId('vent_seethe_on'), seethe],
]);

/** One sound as peak-normalised mono samples, computed at once or a few milliseconds at a time. */
export class Rendering {
  readonly samples: Float32Array<ArrayBuffer>;
  private readonly voice: ReturnType<FieldSound['voice']>;
  private readonly loops: boolean;
  private next = 0;
  private peak = 0;

  constructor(
    sound: FieldSound,
    private readonly rate: number,
  ) {
    this.samples = new Float32Array(Math.max(1, Math.round(sound.seconds * rate)));
    this.voice = sound.voice();
    this.loops = !!sound.loops;
  }

  /** Work until `spent()` says to stop. True once the sound is ready. */
  work(spent: () => boolean = () => false): boolean {
    const { samples, voice, loops } = this;
    const { length } = samples;
    const dt = 1 / this.rate;
    if (this.next >= length) return true;
    while (this.next < length) {
      const end = Math.min(length, this.next + 480);
      for (let i = this.next; i < end; i++) {
        const value = voice(i * dt, dt) * (loops ? 1 : Math.min(1, ((length - i) * dt) / 0.012));
        samples[i] = value;
        this.peak = Math.max(this.peak, Math.abs(value));
      }
      this.next = end;
      if (end < length && spent()) return false;
    }
    if (this.peak > 0) for (let i = 0; i < length; i++) samples[i] = (samples[i] ?? 0) / this.peak;
    return true;
  }
}

export function renderSound(sound: FieldSound, rate: number): Float32Array<ArrayBuffer> {
  const rendering = new Rendering(sound, rate);
  rendering.work();
  return rendering.samples;
}

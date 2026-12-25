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

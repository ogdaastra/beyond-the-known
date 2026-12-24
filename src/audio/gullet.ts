import { noise, TAU, type FieldSound } from './field-sounds';
import type { Voice } from './wildlife-sounds';

/**
 * What the throats of large animals are made of. Everything here runs a sample at a time in the sound
 * worker, so it may be as slow as it likes, and nothing in it may touch the page.
 */

const { abs, exp, floor, max, min, PI, sin, tan, tanh } = Math;

type Curve = (t: number) => number;
/** How many samples go by before a slow number is looked at again. */
const LAZY = 24;

/** A line through points in time, with round corners. */
export function line(...marks: readonly (readonly [at: number, value: number])[]): Curve {
  return (t) => {
    let [from, a] = marks[0] ?? [0, 0];
    if (t <= from) return a;
    for (const [to, b] of marks) {
      if (t < to) {
        const s = (t - from) / max(1e-6, to - from);
        return a + (b - a) * s * s * (3 - 2 * s);
      }
      [from, a] = [to, b];
    }
    return a;
  };
}

/** A hollow of flesh or rock. Its pitch may move while it sounds, and its peak is always 1. */
export function hollow(width: number) {
  let [a, b, n, g, k, d] = [0, 0, 0, 0, 1, 0];
  return (input: number, hertz: number, dt: number) => {
    if (n++ % LAZY === 0) {
      g = tan(PI * min(0.45, max(0.0005, hertz * dt)));
      k = min(2, width / max(1, hertz));
      d = 1 / (1 + g * (g + k));
    }
    const band = (a + g * (input - b)) * d;
    const low = b + g * band;
    a = 2 * band - a;
    b = 2 * low - b;
    return band * k;
  };
}

/** Everything above `hertz` taken off, a little at a time. */
export function dulled(hertz: number) {
  let last = 0;
  return (input: number, dt: number) => (last += (input - last) * (1 - exp(-TAU * hertz * dt)));
}
/** Everything under `hertz` taken off. No voice pushes on the ear and stays there. */
export function lifted(hertz: number) {
  const low = dulled(hertz);
  return (input: number, dt: number) => input - low(input, dt);
}

export interface Gullet {
  readonly seed: number;
  /** How many times a second the folds close. */
  readonly pitch: Curve;
  /** How hard it is blown, from 0 to 1. More of it is louder, and also has more edge. */
  readonly push: Curve;
  /** 0 is a clean note. Towards 1 no two closings are alike, and every other one goes missing. */
  readonly rough?: Curve;
  /** A second pair of folds that flutters over the first, so many times a second. */
  readonly growl?: Curve;
  /** Air that gets past without making a note. */
  readonly breath?: number;
  /** The hollows it goes through: pitch, width, and how much of each is heard. */
  readonly hollows: readonly (readonly [hertz: number, width: number, level: number])[];
  /** The mouth opens and shuts: every hollow is this much higher. */
  readonly mouth?: Curve;
  /** How far it is beyond what the throat can carry. It tears. */
  readonly drive?: number;
}

/**
 * Folds of flesh that slam shut, in a body of the given size. The rougher it is, the more it breaks
 * up the way a real throat does: closings come early or late, every other one is weak, and a slower
 * flutter runs across all of it. That is what an ear takes for something large and angry.
 */
export function gullet({
  seed,
  pitch,
  push,
  rough = () => 0,
  growl,
  breath = 0.06,
  hollows,
  mouth = () => 1,
  drive = 1,
}: Gullet): Voice {
  const random = noise(seed);
  const rooms = hollows.map(([hertz, width, level]) => ({
    hertz,
    level,
    body: hollow(width),
  }));
  const even = lifted(24);
  let [phase, flutter, last] = [0, 0, 0];
  let [late, weight, turn] = [0, 1, 0];
  let [n, now, blown, wild, wide, over] = [0, 60, 0, 0, 1, 0];
  return (t, dt) => {
    if (n++ % LAZY === 0) {
      now = pitch(t);
      blown = push(t);
      wild = rough(t);
      wide = mouth(t);
      over = growl?.(t) ?? 0;
    }
    if (blown <= 0.0004) {
      // Its hollows still ring for a moment.
      let rest = 0;
      for (const { hertz, level, body } of rooms) rest += body(0, hertz * wide, dt) * level;
      return tanh(drive * even(rest, dt));
    }
    phase += now * (1 + late) * dt;
    if (phase >= 1) {
      phase -= floor(phase);
      turn ^= 1;
      late = 0.02 * random() + 0.24 * wild * random();
      weight = (turn ? 1 - 0.62 * wild : 1) * (1 + 0.45 * wild * random());
    }
    // Open slowly and shut at once. The harder it is blown, the more suddenly.
    const shut = 0.62 - 0.26 * blown;
    const flow =
      phase < 0.5
        ? 0.5 - 0.5 * Math.cos(PI * 2 * phase)
        : max(0, Math.cos(((phase - 0.5) / shut) * PI * 0.5));
    const air = random();
    const work = (flow - last) / max(1e-6, now * dt) / 5;
    last = flow;
    if (over) flutter = (flutter + over * (1 + 0.16 * random()) * dt) % 1;
    const shake = over ? 1 - 0.72 * abs(sin(PI * flutter)) ** 1.5 * min(1, 0.35 + wild) : 1;
    const source = (work * weight + air * (breath * (0.4 + flow) + 0.1 * wild)) * blown * shake;
    let sum = 0;
    for (const { hertz, level, body } of rooms) sum += body(source, hertz * wide, dt) * level;
    return tanh(drive * even(sum, dt));
  };
}

/**
 * The thin part of a scream: notes that belong to no scale, torn across `tears` times a second. The
 * ear hears that rate as harm before it knows what it hears.
 */
export function shriek(
  seed: number,
  pitch: Curve,
  loud: Curve,
  tears: Curve,
  ratios: readonly number[] = [1, 1.483, 2.19, 3.37],
): Voice {
  const random = noise(seed);
  const phases = ratios.map((_, i) => i * 0.37);
  const air = hollow(900);
  let [tear, n, now, blown, rate, wander] = [0, 0, 900, 0, 70, 0];
  return (t, dt) => {
    if (n++ % LAZY === 0) {
      now = pitch(t);
      blown = loud(t);
      rate = tears(t);
      wander += (random() - wander) * 0.05;
    }
    if (blown <= 0.0004) return 0;
    tear = (tear + rate * (1 + 0.3 * wander) * dt) % 1;
    let sum = 0;
    ratios.forEach((ratio, i) => {
      const bent = now * ratio * (1 + 0.03 * wander * (i + 1));
      const phase = ((phases[i] ?? 0) + bent * dt) % 1;
      phases[i] = phase;
      if (bent * dt < 0.42) sum += sin(TAU * phase + 0.9 * sin(TAU * tear)) / (1 + 0.8 * i);
    });
    const torn = 0.35 + 0.65 * abs(sin(PI * tear)) ** 0.7;
    return (sum * 0.5 * torn + air(random(), now * 1.6, dt) * 1.5) * blown;
  };
}

/** Felt more than heard. It goes with whatever it is under. */
export function under(pitch: Curve, loud: Curve): Voice {
  let phase = 0;
  return (t, dt) => {
    phase = (phase + pitch(t) * dt) % 1;
    const wave = sin(TAU * phase);
    // Bent a little, so that a small speaker has something of it to play.
    return tanh(1.8 * wave + 0.5 * sin(2 * TAU * phase)) * 0.8 * loud(t);
  };
}

interface Water {
  /** How long it takes to die away. */
  readonly seconds: number;
  /** How much of what is heard has been round the walls. 1 is all of it. */
  readonly wet: number;
  /** Hertz above which the walls give nothing back. */
  readonly dull: number;
  /** Seconds until the first wall. */
  readonly wall?: number;
}
const LINES = [0.0531, 0.0677, 0.0793, 0.0941, 0.1129, 0.1327, 0.1511, 0.1753] as const;

/**
 * A great dark room full of water, round any voice. Eight paths that feed each other, so it dies away
 * smoothly and has no beat of its own.
 */
export function drowned(voice: Voice, { seconds, wet, dull, wall = 0.04 }: Water): Voice {
  const paths = LINES.map((long) => ({
    long,
    keep: 10 ** ((-3 * long) / seconds),
    held: new Float32Array(0),
    at: 0,
    soft: dulled(dull),
    out: 0,
  }));
  const first = { held: new Float32Array(0), at: 0 };
  const thin = lifted(45);
  return (t, dt) => {
    const dry = voice(t, dt);
    if (!first.held.length) {
      first.held = new Float32Array(max(1, Math.round(wall / dt)));
      for (const path of paths) path.held = new Float32Array(max(1, Math.round(path.long / dt)));
    }
    const sent = first.held[first.at] ?? 0;
    first.held[first.at] = dry;
    first.at = (first.at + 1) % first.held.length;
    let sum = 0;
    for (const path of paths) sum += path.out = path.held[path.at] ?? 0;
    paths.forEach((path, i) => {
      const back = path.soft((path.out - sum / 4) * path.keep, dt);
      path.held[path.at] = back + (i % 2 ? -sent : sent);
      path.at = (path.at + 1) % path.held.length;
    });
    let heard = 0;
    paths.forEach(({ out }, i) => (heard += i % 3 ? out : -out));
    return dry * (1 - wet) + thin(heard, dt) * wet * 0.5;
  };
}

/** Several voices at once, each as loud as it is told to be. */
export const together =
  (...voices: readonly (readonly [voice: Voice, level: number])[]): Voice =>
  (t, dt) => {
    let sum = 0;
    for (const [voice, level] of voices) sum += voice(t, dt) * level;
    return sum;
  };

/**
 * The last touch. What lies under `hertz` is brought down to `keep` of itself, because a small speaker
 * can't play it and it only takes room from what it can. Then all of it is pressed closer together.
 */
export function carried(voice: Voice, hertz: number, keep: number, press = 1.4): Voice {
  const [one, two] = [dulled(hertz), dulled(hertz)];
  const floor = lifted(26);
  return (t, dt) => {
    const all = voice(t, dt);
    const low = two(one(all, dt), dt);
    return tanh(press * floor(all - (1 - keep) * low, dt));
  };
}

/** Its last moments fade, so that it is over before its samples are. */
export function shut(sound: FieldSound): FieldSound {
  const ends = (voice: FieldSound['voice']): FieldSound['voice'] => {
    return () => {
      const next = voice();
      return (t, dt) => next(t, dt) * Math.min(1, Math.max(0, (sound.seconds - t) / 0.16));
    };
  };
  const { voice, takes } = sound;
  return { ...sound, voice: ends(voice), ...(takes && { takes: takes.map(ends) }) };
}

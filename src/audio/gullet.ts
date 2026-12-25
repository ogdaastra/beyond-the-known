import { TAU } from './field-sounds';
import type { Voice } from './wildlife-sounds';

/** Filters, and the way that a sound comes through deep water and out of small speakers. */

const { exp, max, min, PI, tan, tanh } = Math;
/** How many samples go by before a slow number is looked at again. */
const LAZY = 24;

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
function dulled(hertz: number) {
  let last = 0;
  return (input: number, dt: number) => (last += (input - last) * (1 - exp(-TAU * hertz * dt)));
}
/** Everything under `hertz` taken off. No voice pushes on the ear and stays there. */
function lifted(hertz: number) {
  const low = dulled(hertz);
  return (input: number, dt: number) => input - low(input, dt);
}

export interface Water {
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

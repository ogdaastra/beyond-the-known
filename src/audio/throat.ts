import type { AudioCueId, Speaker } from '../contracts';
import { greetingCues, throatCues } from './who-speaks';

const { floor, log2, max, min, sign } = Math;

/** Semitones that one of a kind can be higher or lower than another of the same size. */
const WIDE = 1.3;
/** The small ones that talk to somebody, who may want to know them again by ear. */
const TALKERS: ReadonlySet<string> = new Set([
  ...['burble', 'tagalong', 'wick', 'sidler', 'skirl', 'drover', 'kite', 'piggy'],
]);
const TALKS = 3.5;
/** An animal twice the size is this many semitones lower. A whole octave would be another animal. */
const DEEPER = 8;
/** Nothing is played slower or faster than this, or it is no longer the same kind. */
const SLOWEST = 0.7;
const FASTEST = 1.5;
/** Decibels by which a throat lifts one part of the voice, and takes away as much from another. */
const RINGS = 5;
/** How far its pitch goes up or down on the way through a call. */
const BENDS = 0.035;

/** One stretch of a recording, and when it is heard. Seconds, except for how fast and how loud. */
export interface Said {
  readonly at: number;
  readonly from: number;
  readonly long: number;
  readonly pace: number;
  readonly level: number;
}

export interface Throat {
  /** How fast its recordings are played, and with that how high it is. */
  readonly pace: number;
  /** How much faster it is by the end of a call than at the start. */
  readonly bend: number;
  /** Times the middle of the call that its mouth rings at, and where it swallows as much. */
  readonly ring: number;
  readonly dip: number;
  readonly decibels: number;
  /** What keeps a voice as loud as it was, whatever its mouth does to it. */
  readonly level: number;
  /** The habit it greets everybody with. */
  readonly habit: Habit;
}

/** Straight out, with a catch in it or two, or with the end said again, higher or lower. */
const habits = ['plain', 'catch', 'rises', 'stammers', 'falls'] as const;
export type Habit = (typeof habits)[number];

const part = (x: number) => x - floor(x);

/** Somewhere else for each kind, so that the first of all of them are not alike. */
function offset(kind: string): number {
  let sum = 7;
  for (let i = 0; i < kind.length; i++) sum = (sum * 31 + kind.charCodeAt(i)) % 9973;
  return sum / 9973;
}

/** `burble_ask_on` is said by a burble. */
export const kindOf = (cue: AudioCueId): string => cue.replace(/_.*$/, '');

/**
 * The voice of one animal. It follows from who it is and nothing else, so it is the same tomorrow
 * and after a save. Numbers one after another are spread evenly, as far from each other as they can
 * be, so that no two of a kind are ever close in all of it.
 */
export function throatOf(cue: AudioCueId, { who, size = 1 }: Speaker): Throat {
  const kind = kindOf(cue);
  const own = offset(kind);
  const talks = TALKERS.has(kind);
  const high = 2 * part(who * 0.6180339887 + own) - 1;
  const semitones = (talks ? TALKS : WIDE) * high - DEEPER * log2(max(0.1, size));
  const side = 2 * part(who * 0.55 + own * 3) - 1;
  // Never quite in the middle, where nobody would hear it.
  const off = sign(side || 1) * (0.35 + 0.5 * Math.abs(side));
  const decibels = throatCues.has(cue) ? (talks ? RINGS : 0.6 * RINGS) : 0;
  return {
    pace: min(FASTEST, max(SLOWEST, 2 ** (semitones / 12))),
    bend: talks ? 1 + BENDS * (2 * part(who * 0.5698402911 + own * 5) - 1) : 1,
    ring: 2 ** off,
    dip: 2 ** -off,
    decibels,
    // Most calls have more under their middle than over it, so a dark mouth lifts more of them.
    level: 10 ** ((-decibels * (off < 0 ? 0.45 : 0.15)) / 20),
    habit: habits[(who + floor(who / 5) + floor(own * 5)) % 5] ?? 'plain',
  };
}

/** Which of so many recordings somebody greets with. It is always the same one, or null for any. */
export const greeting = (cue: AudioCueId, { who }: Speaker, ways: number): number | null =>
  greetingCues.has(cue) ? who % ways : null;

/** What there is to know of a recording before a habit can be put into it. */
export interface Heard {
  /** Hertz that most of it is at. */
  readonly middle: number;
  /** From when to when each part of the call lasts. */
  readonly parts: readonly (readonly [from: number, to: number])[];
}

/** Seconds of one look, and seconds of a recording that are looked at. */
const HOP = 0.01;
const LOOKS_AT = 2.6;
/** Samples a second that are enough for it. It is done within a frame. */
const ENOUGH = 24000;
/** A part of a call is at least so long. */
const SHORT = 0.07;

/** Listen to a recording once. */
export function listenTo(samples: Float32Array, rate: number): Heard {
  const step = max(1, floor(rate / ENOUGH));
  const hop = max(1, floor((rate * HOP) / step)) * step;
  const hops = floor(min(samples.length, rate * LOOKS_AT) / hop);
  const levels: number[] = [];
  const turns: number[] = [];
  let loudest = 0;
  let before = 0;
  for (let n = 0; n < hops; n++) {
    let top = 0;
    let turned = 0;
    for (let i = n * hop; i < (n + 1) * hop; i += step) {
      const now = samples[i] ?? 0;
      if (now > 0 !== before > 0) turned++;
      before = now;
      top = max(top, now, -now);
    }
    levels.push(top);
    turns.push(turned);
    loudest = max(loudest, top);
  }
  // By how often the wave crosses the middle, where it is loud.
  let [crossed, over] = [0, 0];
  levels.forEach((level, n) => {
    if (level < 0.25 * loudest) return;
    crossed += turns[n] ?? 0;
    over++;
  });
  const parts: [number, number][] = [];
  let from = -1;
  let top = 0;
  const close = (n: number) => {
    if (from >= 0 && (n - from) * HOP >= SHORT) parts.push([from * HOP, n * HOP]);
    from = -1;
    top = 0;
  };
  levels.forEach((level, n) => {
    // A new part begins where it comes up again out of a dip.
    if (from >= 0 && (level < 0.06 * loudest || level < 0.22 * top)) close(n);
    if (from < 0 && level > 0.12 * loudest) from = n;
    top = max(top, level);
  });
  close(levels.length);
  return { middle: over ? crossed / 2 / (over * HOP) : 0, parts };
}

/** Seconds of a catch in the voice, and of what is said again. */
const CAUGHT = 0.12;
const AGAIN = 0.42;
/** Seconds between that and the rest. */
const GAP = 0.055;
/** Seconds in which a part begins and ends, so that nothing clicks. */
export const EDGE = 0.012;

/**
 * How somebody with this habit says it, `long` seconds of a recording at a pace of their own. A
 * question keeps its end, which goes up.
 */
export function saying(
  habit: Habit,
  { parts }: Heard,
  long: number,
  pace: number,
  asks = false,
): readonly Said[] {
  const whole = { at: 0, from: 0, long, pace, level: 1 };
  const [first] = parts;
  const last = parts.at(-1);
  if (!first || !last) return [whole];
  if (habit === 'catch' || habit === 'stammers') {
    const from = max(0, first[0] - EDGE);
    const caught = min(CAUGHT, first[1] - from);
    const step = caught / pace + GAP;
    const catches = habit === 'catch' ? 1 : 2;
    const before = Array.from({ length: catches }, (_, i) => ({
      ...{ at: i * step, from, long: caught, pace, level: 0.62 + 0.14 * i },
    }));
    return [...before, { ...whole, at: catches * step - from / pace }];
  }
  if (habit === 'plain' || asks) return [whole];
  const from = max(0, last[0] - EDGE, last[1] - AGAIN);
  const again = pace * (habit === 'rises' ? 1.17 : 0.84);
  const at = last[1] / pace + GAP;
  return [whole, { at, from, long: min(long, last[1] + 0.08) - from, pace: again, level: 0.55 }];
}

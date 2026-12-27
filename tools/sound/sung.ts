import { RATE } from './pcm';
import { wound } from './blend';
import type { Tune } from './source';

const { ceil, exp, floor, log2, max, min, round, sqrt } = Math;
/** Seconds between two looks at how high it is, and of the wave that is looked at each time. */
const HOP = 0.01;
const LOOKS = 0.05;
/** How far from its own note it may go: a little more than half an octave each way. */
const STRAYS = 1.5;
/** From 0 to 1, how sure it has to be that there is a note at all. */
const SURE = 0.8;

/**
 * How high a voice is, a hundred times a second, in hertz. Where it is only breath, it is taken to be
 * where it was last, and before the first note where that one is.
 */
export function heights(samples: Float32Array, own: number): Float32Array {
  const [least, most] = [floor(RATE / (own * STRAYS)), ceil((RATE * STRAYS) / own)];
  const span = round(LOOKS * RATE);
  const frames = max(1, floor((samples.length - span - most) / (HOP * RATE)));
  const found: (number | null)[] = [];
  const likes = new Float32Array(most + 2);
  for (let n = 0; n < frames; n++) {
    const from = round(n * HOP * RATE);
    let here = 1e-9;
    for (let i = from; i < from + span; i += 2) here += (samples[i] ?? 0) ** 2;
    let best = 0;
    for (let lag = least - 1; lag <= most + 1; lag++) {
      let [both, there] = [0, 1e-9];
      for (let i = from; i < from + span; i += 2) {
        const later = samples[i + lag] ?? 0;
        both += (samples[i] ?? 0) * later;
        there += later * later;
      }
      likes[lag] = both / sqrt(here * there);
      if (lag >= least && lag <= most) best = max(best, likes[lag] ?? 0);
    }
    let lag = least;
    // The first of the good ones, because twice as long fits just as well.
    while (
      lag < most &&
      ((likes[lag] ?? 0) < 0.94 * best ||
        (likes[lag] ?? 0) < (likes[lag - 1] ?? 0) ||
        (likes[lag] ?? 0) < (likes[lag + 1] ?? 0))
    )
      lag++;
    const [a, b, c] = [likes[lag - 1] ?? 0, likes[lag] ?? 0, likes[lag + 1] ?? 0];
    const bend = a - 2 * b + c;
    const off = bend < 0 ? (0.5 * (a - c)) / bend : 0;
    found.push(b > SURE && lag < most ? RATE / (lag + off) : null);
  }
  // One look that is wrong is between two that are right.
  const steady = found.map((_, n) => {
    const near = found
      .slice(max(0, n - 4), n + 5)
      .filter((hertz) => hertz !== null)
      .sort((x, y) => x - y);
    return near.length > 4 ? (near[near.length >> 1] ?? null) : null;
  });
  let last = steady.find((hertz) => hertz !== null) ?? own;
  const whole = steady.map((hertz) => (last = hertz ?? last));
  return Float32Array.from(whole, (_, n) => {
    let [sum, weight] = [0, 0];
    for (let k = -6; k <= 6; k++) {
      const share = exp(-((k / 3) ** 2));
      sum += (whole[min(whole.length - 1, max(0, n + k))] ?? own) * share;
      weight += share;
    }
    return sum / weight;
  });
}

/** Seconds that it takes from one note to the next. */
const SLIDE = 0.34;
const eased = (t: number) => t * t * (3 - 2 * t);

/** Octaves over one hertz that it should be at, `t` seconds after the first note. */
function wanted(notes: Tune['notes'], t: number): number {
  let height = log2(notes[0]?.[1] ?? 1);
  for (const [at, hertz] of notes.slice(1))
    height += (log2(hertz) - height) * eased(min(1, max(0, (t - at) / SLIDE + 0.7)));
  return height;
}

/**
 * Winds the recording of one long call past the head just so fast that it holds these notes. Nothing
 * else is done to it, so it is as clean as it was, only slower. The first note is there after `rise`
 * seconds, because a whale takes its time.
 */
export function sung(
  samples: Float32Array,
  { own, notes, sway = 0.22, long = 60, even = 0 }: Tune,
  rise: number,
): Float32Array {
  const height = heights(samples, own);
  const middle = [...height].sort((a, b) => a - b)[height.length >> 1] ?? own;
  const at = (sample: number) => {
    const n = min(height.length - 1, max(0, sample / (HOP * RATE)));
    const i = floor(n);
    const here = height[i] ?? own;
    return here + ((height[min(height.length - 1, i + 1)] ?? here) - here) * (n - i);
  };
  const paceAt = (i: number, from: number) =>
    (2 ** wanted(notes, i / RATE - rise) * (at(from) / middle) ** sway) / at(from);
  // Where the tape runs out, it is over.
  let length = 0;
  for (let from = 0; from < samples.length && length < long * RATE; length++)
    from += paceAt(length, from);
  const out = wound(samples, length, paceAt);
  if (!even) return out;
  // Turned up by hand, slowly, as it gets weaker.
  const slow = 1 - exp(-1 / (0.18 * RATE));
  const loud = new Float32Array(length);
  let level = 0;
  for (let i = 0; i < length; i++) loud[i] = level += ((out[i] ?? 0) ** 2 - level) * slow;
  for (let i = length - 1; i >= 0; i--) loud[i] = level += ((loud[i] ?? 0) - level) * slow;
  const most = max(1e-9, ...Array.from(loud).filter((_, i) => i % 480 === 0));
  return out.map((value, i) => value * min(6, (most / max(1e-9, loud[i] ?? 0)) ** (even / 2)));
}

/** Samples until it is half as loud as it will be in its first seconds. That is when a note is heard. */
export function swells(samples: Float32Array): number {
  const span = round(0.04 * RATE);
  const loud: number[] = [];
  for (let from = 0; from + span < min(samples.length, 2 * RATE); from += span) {
    let sum = 0;
    for (let i = from; i < from + span; i++) sum += (samples[i] ?? 0) ** 2;
    loud.push(sqrt(sum / span));
  }
  const most = max(0, ...loud);
  return (
    max(
      0,
      loud.findIndex((value) => value > 0.5 * most),
    ) * span
  );
}

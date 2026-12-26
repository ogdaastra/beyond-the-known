import { RATE } from './pcm';

const { PI, atan2, cos, hypot, min, round, sin } = Math;
/** Seconds of a wave that are looked at together. */
const LOOKS = 0.012;

const smooth = (samples: Float32Array): Float32Array => {
  const span = round(LOOKS * RATE);
  const out = new Float32Array(samples.length);
  let sum = 0;
  for (let i = 0; i < samples.length + span; i++) {
    sum += (samples[i] ?? 0) - (samples[i - span] ?? 0);
    const at = i - (span >> 1);
    if (at >= 0 && at < out.length) out[at] = sum / span;
  }
  return out;
};

/**
 * One note out of everything that rings together, as loud at the end as it was at the start. That is
 * how somebody's own ears ring, and a bell does it for a second or two before it dies away.
 */
export function toneOf(samples: Float32Array, hertz: number): Float32Array {
  const turn = (i: number) => (2 * PI * hertz * i) / RATE;
  const across = smooth(smooth(samples.map((value, i) => value * cos(turn(i)))));
  const along = smooth(smooth(samples.map((value, i) => -value * sin(turn(i)))));
  return samples.map((_, i) => {
    const [x, y] = [across[i] ?? 0, along[i] ?? 0];
    return hypot(x, y) > 1e-9 ? 0.5 * cos(turn(i) + atan2(y, x)) : 0;
  });
}

/** The end laid over the start where both are at the same point of the wave, so that no seam beats. */
export function ringRound(samples: Float32Array, seconds: number, hertz: number): Float32Array {
  const lap = round(seconds * RATE);
  const wave = RATE / hertz;
  let best = -Infinity;
  let length = samples.length - lap;
  for (let cut = 0; cut <= wave + 1; cut++) {
    const from = samples.length - lap - cut;
    let same = 0;
    for (let i = 0; i < lap; i++) same += (samples[i] ?? 0) * (samples[from + i] ?? 0);
    if (same > best) [best, length] = [same, from];
  }
  return samples.slice(0, length).map((value, i) => {
    const t = min(1, i / lap);
    return value * t + (samples[length + i] ?? 0) * (1 - t);
  });
}

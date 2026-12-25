import { audioCueId, type AudioCueId } from '../contracts';
import { noise, TAU, type FieldSound } from './field-sounds';

/** One-pole low-pass. Air takes the top off thunder long before it takes the bottom. */
const muffle = (cutoff: number) => {
  let last = 0;
  return (input: number, dt: number) =>
    (last += (input - last) * (1 - Math.exp(-TAU * cutoff * dt)));
};

/** Claps arriving one after another from along the same stroke, each longer and duller. */
const roll =
  (
    seed: number,
    cutoff: number,
    claps: readonly (readonly [at: number, level: number, decay: number])[],
  ) =>
  () => {
    const random = noise(seed);
    const slow = noise(seed + 1);
    const near = muffle(cutoff);
    const far = muffle(cutoff * 0.7);
    const drift = muffle(3.2);
    return (t: number, dt: number) => {
      let level = 0;
      for (const [at, size, decay] of claps)
        if (t > at) level += size * (1 - Math.exp((at - t) / 0.05)) * Math.exp((at - t) / decay);
      const uneven = 0.72 + 9 * drift(slow(), dt);
      return far(near(random(), dt), dt) * level * uneven * 9;
    };
  };

export const weatherSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<AudioCueId, FieldSound>([
  [
    audioCueId('thunder_near'),
    {
      seconds: 5.2,
      gain: 0.3,
      vary: 0.08,
      caption: 'Thunder rolls overhead.',
      voice: roll(601, 210, [
        [0, 0.9, 0.24],
        [0.21, 0.7, 0.5],
        [0.74, 0.8, 0.9],
        [1.6, 0.42, 1.1],
      ]),
    },
  ],
  [
    // Water carries it further than air does, and takes the crack out of it.
    audioCueId('thunder_below'),
    {
      seconds: 7,
      gain: 0.26,
      vary: 0.12,
      caption: 'A storm breaks far overhead.',
      voice: roll(621, 250, [
        [0.05, 0.7, 0.5],
        [0.6, 0.8, 1.4],
        [2.4, 0.5, 1.7],
      ]),
    },
  ],
  [
    audioCueId('thunder_far'),
    {
      seconds: 6,
      gain: 0.2,
      vary: 0.1,
      caption: 'Thunder mutters far off.',
      voice: roll(611, 92, [
        [0.1, 0.5, 0.9],
        [0.9, 0.8, 1.2],
        [2.1, 0.5, 1.3],
      ]),
    },
  ],
]);

import { hit, noise, TAU, type FieldSound } from './field-sounds';
import { drowned, hollow } from './gullet';
import { callsOf } from './wildlife-sounds';

const { abs, sin } = Math;

/** The same thing twice, a little differently, and never loud. */
const often = (
  seconds: number,
  gain: number,
  make: (seed: number, size: number) => FieldSound['voice'],
  seed: number,
): FieldSound => ({
  seconds,
  gain,
  vary: 0.12,
  carry: 14,
  rate: 16000,
  voice: make(seed, 1),
  takes: [make(seed + 6, 0.81), make(seed + 12, 1.22)],
});

/** Shallows with fish in them: a few soft grunts, one after another. */
const grunts = often(
  2.4,
  0.12,
  (seed, size) => () => {
    const random = noise(seed);
    const body = hollow(150);
    let [next, last, tone] = [0.05, -9, 300];
    return drowned(
      (t, dt) => {
        if (t > next && t < 1) {
          last = next;
          next += 0.13 + 0.16 * abs(random());
          tone = (270 + 90 * random()) * size;
        }
        const drum = abs(sin(TAU * 46 * size * (t - last))) ** 5 * hit(t, last, 0.045);
        return body(drum * random(), tone, dt) * 4;
      },
      { seconds: 1.4, wet: 0.35, dull: 1400 },
    );
  },
  9601,
);

/** What is heard now and then in each of the seas, with nobody behind it. */
export const waterSounds = callsOf([
  ['sea_grunts', 'Something small grunts, among the rocks.', grunts],
]);

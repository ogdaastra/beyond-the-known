import { crumbs, hit, noise, ring, TAU, type FieldSound } from './field-sounds';
import { drowned, hollow } from './gullet';
import { arch, callsOf } from './wildlife-sounds';

const { abs, exp, sin } = Math;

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

/** One drowned stone settles against another, and the hall that they once were rings with it. */
const toll = often(
  6,
  0.13,
  (seed, size) => () => {
    const random = noise(seed);
    const stone = [277.2, 415.3, 659.3, 1108.7].map((f, i) => ring(f * size, 1.1 + i * 1.6));
    const grate = hollow(500);
    return drowned(
      (t, dt) => {
        const work = random() * (hit(t, 0.02, 0.006) + 0.35 * hit(t, 0.31, 0.005));
        const rub = grate(random() * arch(t, 0, 0.02, 0.4, 0.3), 700, dt);
        return stone.reduce((sum, one, i) => sum + one(work, dt) * (40 - 6 * i), 0) + rub * 0.12;
      },
      { seconds: 4.4, wet: 0.5, dull: 1500, wall: 0.07 },
    );
  },
  9621,
);

/** Water crosses the mouth of something long and empty. */
const pipes = often(
  5,
  0.11,
  (seed, size) => () => {
    const random = noise(seed);
    const [one, two] = [hollow(5), hollow(9)];
    return drowned(
      (t, dt) => {
        const work = random() * arch(t, 0, 1.5, 3.6, 1.7);
        const note = 493.9 * size * (1 + 0.012 * sin(t * 2.2) - 0.05 * exp(-t * 1.4));
        return one(work, note, dt) * 6 + two(work, note * 2.01, dt) * 2;
      },
      { seconds: 3.4, wet: 0.45, dull: 1800, wall: 0.06 },
    );
  },
  9641,
);

/** Something gives, far down in the wall, and gravel follows it. */
const cracks = often(
  4.2,
  0.15,
  (seed, size) => () => {
    const random = noise(seed);
    const rock = [310, 720, 1650].map((f) => ring(f * size, 60));
    const fall = crumbs(seed + 1, 0.12, 60, 0.7);
    return drowned(
      (t, dt) => {
        const work = random() * (hit(t, 0.01, 0.004) + 0.6 * hit(t, 0.075, 0.006));
        return rock.reduce((sum, one) => sum + one(work, dt) * 7, 0) + fall(t, dt) * 0.35;
      },
      { seconds: 2.8, wet: 0.42, dull: 1300, wall: 0.05 },
    );
  },
  9661,
);

/** A drop falls out of the roof into still water, and the whole hill hears it. */
const drops = often(
  5,
  0.12,
  (_seed, size) => () => {
    let phase = 0;
    const second = 0.34 * size;
    return drowned(
      (t, dt) => {
        const since = t > second ? t - second : t;
        phase = (phase + (620 + 900 * (1 - exp(-since * 22))) * size * dt) % 1;
        return sin(TAU * phase) * (hit(t, 0, 0.035) + 0.4 * hit(t, second, 0.03));
      },
      { seconds: 5, wet: 0.6, dull: 2400, wall: 0.09 },
    );
  },
  9681,
);

/** What is heard now and then in each of the seas, with nobody behind it. */
export const waterSounds = callsOf([
  ['sea_grunts', 'Something small grunts, among the rocks.', grunts],
  ['sea_toll', 'Stone settles on stone, and rings.', toll],
  ['sea_pipes', 'Water breathes across something hollow.', pipes],
  ['sea_cracks', 'The wall cracks, and gravel falls.', cracks],
  ['sea_drops', 'A drop falls, and echoes.', drops],
]);

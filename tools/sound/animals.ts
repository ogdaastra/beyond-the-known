import type { Source } from './source';
import { crickets, frog, midshipman, pop } from './zoo';

/** The recording that one of the microphones holds, whole. */
const of = (microphone: typeof pop) => microphone([0, 1]).from;

/** The few that are what they are on Earth. Everybody else is in `voices.ts` and `small-voices.ts`. */
export const animals: readonly Source[] = [
  {
    ...of(pop),
    cuts: [
      {
        ...{ name: 'sea-grunts', above: 180, below: 3000, fade: [0.02, 0.1] },
        at: [
          [0.08, 0.5],
          [0.86, 1.22],
          [1.38, 1.8],
          [1.98, 2.36],
          [4.04, 4.44],
        ],
      },
    ],
  },
  {
    ...of(midshipman),
    cuts: [{ name: 'water-hum', at: [[0.1, 4.9]], above: 90, below: 2500, fade: [0.7, 1] }],
  },
  {
    ...of(crickets),
    cuts: [
      {
        ...{ name: 'small-chirr', above: 1200, fade: [0.04, 0.12] },
        at: [
          [1.08, 2.66],
          [3.26, 4.88],
          [5.02, 6.24],
          [7.12, 8.74],
          [10.96, 12.6],
        ],
      },
    ],
  },
  {
    ...of(frog),
    cuts: [
      {
        ...{ name: 'small-pip', above: 1000, fade: [0.01, 0.05] },
        at: [
          [1.34, 1.7],
          [2.6, 2.92],
          [3.9, 4.24],
          [5.02, 5.36],
          [7.22, 7.6],
        ],
      },
    ],
  },
];

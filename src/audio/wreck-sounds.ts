import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, partials, type FieldSound } from './field-sounds';
import { arch } from './wildlife-sounds';

/** The deep beat, given back by something that has a voice of its own. */
const lateAnswer: FieldSound = {
  seconds: 3.6,
  gain: 0.2,
  carry: 16,
  rate: 16000,
  caption: 'The beat again, thinner, from close by.',
  voice: () => {
    const root = 138.6;
    const glass = partials([
      [root * 3, 0.3, 1.1, 0.02],
      [root * 4.02, 0.16, 0.7, 0.02],
      [root * 5.97, 0.07, 0.4, 0.02],
    ]);
    // Two voices that are not quite together, as in the beat itself.
    return (t) =>
      (0.6 * Math.sin(TAU * root * t) + 0.5 * Math.sin(TAU * root * 1.004 * t + 1.1)) *
        arch(t, 0, 0.5, 3.5, 1.9) +
      0.5 * glass(t) * arch(t, 0.02, 0.05, 3.4, 1.2);
  },
};

/** What still makes a sound among the things that were left on the sea bed. */
export const wreckSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map([
  [audioCueId('late_answer'), lateAnswer],
]);

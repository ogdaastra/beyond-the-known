import type { AudioCueId } from '../contracts';
import { noise, partials, ring, type FieldSound } from './field-sounds';
import { arch, callsOf } from './wildlife-sounds';

/** One slow swell, felt more than heard. It comes up through stone. */
const beat: FieldSound = {
  seconds: 6.5,
  gain: 0.26,
  carry: 24,
  rate: 16000,
  voice: () => {
    const body = partials([
      [55, 1, 2.6],
      [55.6, 0.7, 2.4],
      [110, 0.34, 1.8],
      [165, 0.1, 1.4],
    ]);
    return (t) => body(t) * arch(t, 0, 1.9, 6.4, 3.4);
  },
};

/** Water draws back through a narrow place and lets the air in after it. */
const breath: FieldSound = {
  seconds: 5.6,
  gain: 0.22,
  vary: 0.06,
  carry: 11,
  voice: () => {
    const random = noise(3301);
    const low = ring(190, 160);
    const wide = ring(640, 700);
    return (t, dt) => {
      const work = random();
      return (
        low(work * arch(t, 0, 1.6, 5.4, 3), dt) * 3.4 +
        wide(work * arch(t, 0.5, 1.2, 3.6, 2), dt) * 0.9
      );
    };
  },
};

/** The same breath through a crack no wider than a hand. It has a note in it. */
const crack: FieldSound = {
  seconds: 4.4,
  gain: 0.15,
  vary: 0.03,
  carry: 9,
  voice: () => {
    const random = noise(3307);
    const pipes = [174.6, 261.6, 349.2].map((f) => ring(f, 5));
    const air = ring(2100, 1800);
    return (t, dt) => {
      const work = random() * arch(t, 0, 1.1, 4.3, 2.2);
      let sum = air(work, dt) * 0.2;
      for (const pipe of pipes) sum += pipe(work, dt) * 8;
      return sum * 0.4;
    };
  },
};

/** What the ground of the first region does every twelve seconds, where there is a way out for it. */
export const basinSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map(
  callsOf([
    ['basin_beat', 'A low swell comes up through the stone.', beat],
    ['cave_breath', 'The water in the cave draws a long breath.', breath],
    ['crack_breath', 'Air sighs out of the rock.', crack],
  ]),
);

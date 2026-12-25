import { audioCueId, type AudioCueId } from '../contracts';
import { noise, partials, ring, type FieldSound } from './field-sounds';
import { arch, callsOf } from './wildlife-sounds';

const fixed: Readonly<Record<string, FieldSound>> = {
  // A shaft of daylight has no sound. The long tube that it falls down does.
  city_light: {
    seconds: 6,
    gain: 0.22,
    carry: 22,
    caption: 'A long tube hums, and stone slides open far below.',
    voice: () => {
      const random = noise(2333);
      const tube = [98, 147, 196, 294, 441].map((f) => ring(f, 2.4));
      const door = ring(120, 60);
      return (t, dt) => {
        const breath = random() * arch(t, 0, 1.6, 5.9, 2.6);
        let sum = 0;
        for (const part of tube) sum += part(breath, dt) * 13;
        return sum * 0.42 + door(random() * arch(t, 2.6, 0.4, 4.6, 0.5), dt) * 2.4;
      };
    },
  },
};

/** Very low, and gone almost as soon as it is noticed. All the stone rings with it. */
const beat: FieldSound = {
  seconds: 6,
  gain: 0.3,
  carry: 60,
  rate: 16000,
  voice: () => {
    const bell = partials([
      [41.2, 1, 1.5],
      [61.7, 0.55, 1.1],
      [82.4, 0.5, 1.7],
      [123.5, 0.2, 1.2],
      [247, 0.05, 0.7],
    ]);
    return (t) => bell(t) * Math.min(1, t / 0.18);
  },
};

/** One soft chord, held for as long as a gust lasts. */
const reeds: FieldSound = {
  seconds: 5.2,
  gain: 0.24,
  vary: 0.012,
  carry: 9,
  voice: () => {
    const random = noise(2411);
    const pipes = [246.9, 370, 493.9, 554.4, 740].map((f, i) => ({
      pipe: ring(f, 3.2 + i),
      from: 0.15 + i * 0.22,
    }));
    const air = ring(1800, 1500);
    return (t, dt) => {
      const work = random();
      let sum = air(work, dt) * 0.25 * arch(t, 0, 1.2, 5.1, 2.4);
      for (const { pipe, from } of pipes) sum += pipe(work * arch(t, from, 0.9, 5.1, 2.2), dt) * 10;
      return sum * 0.4;
    };
  },
};

/** Air in old stone, and the ground itself. */
export const citySounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<AudioCueId, FieldSound>([
  ...Object.entries(fixed).map(([name, sound]): [AudioCueId, FieldSound] => [
    audioCueId(name),
    sound,
  ]),
  ...callsOf([
    ['city_beat', 'The ground rings, once.', beat],
    ['city_reeds', 'Reeds hold a soft chord in the wind.', reeds],
  ]),
]);

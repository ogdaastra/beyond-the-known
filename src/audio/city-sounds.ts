import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, hit, noise, partials, ring, type FieldSound } from './field-sounds';
import { arch, callsOf, throat } from './wildlife-sounds';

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

/** Two dry clicks and a rising whistle, and it is gone. */
const striderStart: FieldSound = {
  seconds: 0.7,
  gain: 0.15,
  vary: 0.1,
  carry: 7,
  voice: () => {
    const beak = partials([
      [1640, 0.6, 0.012, 0.01],
      [1820, 0.6, 0.012, 0.09],
    ]);
    let phase = 0;
    return (t, dt) => {
      phase += (1150 + 1500 * t) * dt;
      return beak(t) + 0.5 * Math.sin(TAU * phase) * arch(t, 0.17, 0.04, 0.52, 0.2);
    };
  },
};

/** Plates sliding over plates, all at once. */
const climberStep: FieldSound = {
  seconds: 1.1,
  gain: 0.2,
  vary: 0.06,
  carry: 8,
  voice: () => {
    const random = noise(2423);
    const plates = [930, 1210, 1480, 1890].map((f) => ring(f, 90));
    return (t, dt) => {
      let sum = 0;
      plates.forEach((plate, i) => {
        const at = 0.02 + i * 0.11;
        sum += plate(random() * (hit(t, at, 0.012) + 0.6 * hit(t, at + 0.47, 0.01)), dt);
      });
      return sum * 9;
    };
  },
};

/** A wide mouth pulling at short stems, and a breath after it. */
const grazerCrop: FieldSound = {
  seconds: 2.2,
  gain: 0.2,
  vary: 0.09,
  carry: 6,
  rate: 24000,
  voice: () => {
    const random = noise(2437);
    const stems = ring(1500, 1100);
    const nose = throat(
      (t) => 38 - 4 * t,
      [
        [95, 40, 9],
        [210, 90, 8],
      ],
      0.35,
      2441,
    );
    return (t, dt) => {
      const pull = arch(t, 0, 0.08, 0.34, 0.12) + 0.8 * arch(t, 0.46, 0.08, 0.8, 0.14);
      const tear = Math.abs(random()) < 0.05 ? 1 : 0.1;
      return (
        stems(random() * pull * tear, dt) * 5 + nose(t, dt) * 0.8 * arch(t, 1.05, 0.25, 2.15, 0.7)
      );
    };
  },
};

/** A glass bowl under water, stroked once. */
const lampRing: FieldSound = {
  seconds: 4,
  gain: 0.16,
  vary: 0.04,
  carry: 10,
  voice: () => {
    const bowl = partials([
      [311, 0.6, 1.3],
      [313.4, 0.5, 1.3],
      [622, 0.2, 0.8],
      [934, 0.07, 0.5],
    ]);
    return (t) => bowl(t) * Math.min(1, t / 0.35);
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
    ['strider_start', 'Something whistles, and runs.', striderStart],
    ['climber_step', 'Many plates click up the stone together.', climberStep],
    ['grazer_crop', 'Something large tears at the plants.', grazerCrop],
    ['lamp_ring', 'A low glassy note rings under the water.', lampRing],
  ]),
]);

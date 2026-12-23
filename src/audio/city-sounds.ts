import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, crumbs, hit, noise, partials, ring, type FieldSound } from './field-sounds';
import { arch, callsOf, throat } from './wildlife-sounds';

/** A stone ring the size of a room, turned one stop and dropped into its seat. */
const collar = (stop: number): FieldSound => ({
  seconds: 2.4,
  gain: 0.34,
  carry: 9,
  rate: 24000,
  caption: `Stone grinds round, and settles on ${['the first', 'the second', 'the third', 'the fourth'][stop - 1] ?? 'a'} mark.`,
  voice: () => {
    const random = noise(2101 + stop);
    const bed = [58, 97, 163, 290].map((f, i) => ring(f, 18 + i * 14));
    const grit = ring(1250, 900);
    // Each stop has a note of its own, so that three of them can be set by ear.
    const seat = partials([
      [49 * stop, 1, 0.5, 1.35],
      [98 * stop, 0.4, 0.34, 1.35],
      [147 * stop, 0.16, 0.2, 1.35],
      [41, 0.9, 0.16, 1.34],
    ]);
    return (t, dt) => {
      const drag = arch(t, 0.02, 0.25, 1.36, 0.3) * (0.75 + 0.25 * Math.sin(TAU * 7.3 * t));
      const work = random() * drag;
      let sum = grit(work, dt) * 0.8;
      for (const part of bed) sum += part(work, dt) * 5;
      return sum * 0.5 + seat(t) * 0.8;
    };
  },
});

/** A long shutter on rollers, stopped by a pawl. */
const shutter = (stop: number): FieldSound => ({
  seconds: 1.9,
  gain: 0.24,
  carry: 8,
  caption: `A shutter rolls to ${['its first', 'its second', 'its third', 'its last'][stop - 1] ?? 'a'} stop.`,
  voice: () => {
    const random = noise(2203 + stop);
    const plate = [210, 470, 820].map((f, i) => ring(f, 26 + i * 20));
    const pawl = partials([
      [392 * (1 + 0.25 * (stop - 1)), 0.6, 0.3, 1.2],
      [1176 * (1 + 0.25 * (stop - 1)), 0.2, 0.12, 1.2],
    ]);
    return (t, dt) => {
      const roll = arch(t, 0.02, 0.16, 1.2, 0.2);
      const knock = Math.max(0, Math.sin(TAU * 11 * t)) ** 8;
      const work = random() * roll * (0.25 + knock);
      let sum = 0;
      for (const part of plate) sum += part(work, dt) * 5;
      return sum * 0.7 + pawl(t);
    };
  },
});

const fixed: Readonly<Record<string, FieldSound>> = {
  // Three rings lock, and something very heavy starts down.
  city_weights: {
    seconds: 5,
    gain: 0.42,
    carry: 26,
    rate: 24000,
    caption: 'Three heavy locks fall home, and great weights begin to move.',
    voice: () => {
      const random = noise(2309);
      const locks = partials([
        [61, 1, 0.3, 0.05],
        [73, 1, 0.34, 0.5],
        [49, 1.2, 0.6, 0.98],
        [196, 0.2, 0.2, 0.98],
      ]);
      const deep = [34, 52, 81].map((f) => ring(f, 9));
      return (t, dt) => {
        const work = random() * arch(t, 1.2, 1.1, 4.9, 1.6);
        let sum = 0;
        for (const part of deep) sum += part(work, dt) * 11;
        return locks(t) + sum * 0.7;
      };
    },
  },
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
  city_lift_start: {
    seconds: 1.6,
    gain: 0.28,
    carry: 9,
    rate: 24000,
    caption: 'A catch lets go, and the floor starts to move.',
    voice: () => {
      const random = noise(2351);
      const knock = partials([
        [132, 0.9, 0.12, 0.03],
        [310, 0.3, 0.06, 0.03],
        [66, 0.8, 0.3, 0.16],
      ]);
      const cord = ring(88, 14);
      return (t, dt) => knock(t) + cord(random() * arch(t, 0.15, 0.5, 1.55, 0.7), dt) * 7;
    },
  },
  // Said over and over for as long as it moves.
  city_lift_run: {
    seconds: 1.8,
    gain: 0.17,
    vary: 0.03,
    carry: 8,
    rate: 24000,
    voice: () => {
      const random = noise(2357);
      const cord = [66, 99, 176].map((f, i) => ring(f, 8 + i * 9));
      return (t, dt) => {
        const work = random() * Math.sin(Math.PI * Math.min(1, t / 1.8)) ** 0.6;
        let sum = 0;
        for (const part of cord) sum += part(work, dt) * 6;
        // Joints in the guide, going by.
        return sum + 0.18 * Math.sin(TAU * 148 * t) * hit((t + 0.2) % 0.6, 0, 0.03);
      };
    },
  },
  city_lift_stop: {
    seconds: 1.4,
    gain: 0.32,
    carry: 10,
    rate: 24000,
    caption: 'The floor stops, and a catch drops in.',
    voice: () => {
      const random = noise(2371);
      const land = partials([
        [58, 1, 0.22, 0.02],
        [117, 0.5, 0.12, 0.02],
        [402, 0.3, 0.07, 0.34],
        [268, 0.3, 0.09, 0.34],
      ]);
      const dust = crumbs(2377, 0.05, 900, 0.3);
      return (t, dt) => land(t) + dust(t, dt) * 0.25 + random() * 0.05 * hit(t, 0.02, 0.05);
    },
  },
  sail_open: {
    seconds: 0.8,
    gain: 0.34,
    caption: 'Cloth cracks open overhead.',
    voice: () => {
      const random = noise(2389);
      const cloth = ring(420, 380);
      const taut = ring(150, 40);
      return (t, dt) => {
        const work = random();
        return (
          cloth(work * (hit(t, 0.03, 0.05) + 0.5 * hit(t, 0.1, 0.12)), dt) * 5 +
          taut(work * hit(t, 0.05, 0.05), dt) * 5
        );
      };
    },
  },
  sail_fold: {
    seconds: 0.7,
    gain: 0.2,
    caption: 'Cloth folds away.',
    voice: () => {
      const random = noise(2393);
      const cloth = ring(760, 700);
      return (t, dt) => {
        const flap = 0.4 + 0.6 * Math.max(0, Math.sin(TAU * 9 * t));
        return cloth(random() * arch(t, 0, 0.03, 0.66, 0.5) * flap, dt) * 2.6;
      };
    },
  },
  // Said over and over under an open sail.
  sail_air: {
    seconds: 2.3,
    gain: 0.13,
    vary: 0.05,
    voice: () => {
      const random = noise(2399);
      const low = ring(260, 260);
      const high = ring(1300, 900);
      return (t, dt) => {
        const swell = Math.sin(Math.PI * Math.min(1, t / 2.3)) ** 0.8;
        const work = random() * swell;
        return low(work, dt) * 2.2 + high(work, dt) * (0.5 + 0.3 * Math.sin(TAU * 1.7 * t));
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

/** Stone that moves, cloth in the wind, and the ground itself. */
export const citySounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<AudioCueId, FieldSound>([
  ...[1, 2, 3, 4].flatMap((stop): [AudioCueId, FieldSound][] => [
    [audioCueId(`city_collar_${String(stop)}`), collar(stop)],
    [audioCueId(`city_shutter_${String(stop)}`), shutter(stop)],
  ]),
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

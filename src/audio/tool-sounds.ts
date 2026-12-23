import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, crumbs, hit, noise, partials, ring, type FieldSound } from './field-sounds';

const swell = (t: number, attack: number, end: number, release: number) =>
  Math.min(1, t / attack) * Math.max(0, Math.min(1, (end - t) / release));

/** A stiff rubber switch, and the lamp taking the current. */
const lamp = (on: boolean): FieldSound => ({
  seconds: on ? 0.4 : 0.2,
  gain: 0.13,
  vary: 0.03,
  voice: () => {
    const random = noise(on ? 1051 : 1053);
    const key = ring(on ? 1480 : 1120, 210);
    const box = ring(330, 90);
    return (t, dt) => {
      const work = random();
      const press = hit(t, 0, 0.004) + 0.7 * hit(t, 0.045, 0.004);
      const wake = on
        ? Math.sin(TAU * (900 + 2600 * Math.min(1, t / 0.2)) * t) * swell(t, 0.05, 0.36, 0.25)
        : 0;
      return key(work * press, dt) * 8 + box(work * press, dt) * 5 + wake * 0.1;
    };
  },
});

/** Feet of cloth tape, tearing, and a palm pressing it flat. */
const dressing: FieldSound = {
  seconds: 1.1,
  gain: 0.2,
  caption: 'You bind it up.',
  voice: () => {
    const random = noise(1061);
    const tape = ring(2500, 1500);
    const palm = ring(280, 160);
    const teeth = crumbs(1062, 0.05, 420, 0.4);
    return (t, dt) => {
      const work = random();
      const pull = t < 0.5 ? 0.4 + 0.6 * (t / 0.5) : 0;
      return (
        tape(work * pull * (Math.abs(random()) < 0.5 ? 1 : 0.25), dt) * 1.9 +
        (t < 0.5 ? teeth(t, dt) * 0.6 : 0) +
        palm(work * (hit(t, 0.62, 0.03) + hit(t, 0.82, 0.03)), dt) * 8
      );
    };
  },
};

/** Tools and supplies. Small, close sounds, all of them made by the explorer's own hands. */
export const toolSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<AudioCueId, FieldSound>([
  [audioCueId('lamp_on'), lamp(true)],
  [audioCueId('lamp_off'), lamp(false)],
  [
    // Exactly one second of whole cycles, so it can go round for as long as the key is held.
    audioCueId('scan_run'),
    {
      seconds: 1,
      gain: 0.05,
      voice: () => (t) => {
        const sweep = 0.5 - 0.5 * Math.cos(TAU * 4 * t);
        return (
          Math.sin(TAU * 440 * t + 1.2 * Math.sin(TAU * 8 * t)) * (0.35 + 0.4 * sweep) +
          Math.sin(TAU * 1320 * t) * 0.16 * sweep +
          Math.sin(TAU * 110 * t) * 0.3
        );
      },
    },
  ],
  [
    audioCueId('scan_done'),
    {
      seconds: 0.5,
      gain: 0.09,
      voice: () =>
        partials([
          [880, 0.4, 0.05],
          [1320, 0.42, 0.13, 0.08],
          [2640, 0.1, 0.05, 0.08],
        ]),
    },
  ],
  [
    audioCueId('scan_drop'),
    {
      seconds: 0.28,
      gain: 0.06,
      voice: () =>
        partials([
          [660, 0.4, 0.05],
          [440, 0.42, 0.07, 0.06],
        ]),
    },
  ],
  [
    audioCueId('use_air'),
    {
      seconds: 1.5,
      gain: 0.2,
      caption: 'Air hisses into the suit.',
      voice: () => {
        const random = noise(1071);
        const valve = ring(3100, 1700);
        const chest = ring(420, 240);
        const collar = ring(760, 80);
        return (t, dt) => {
          const work = random();
          const flow = swell(t, 0.03, 1.3, 1);
          return (
            valve(work * flow, dt) * 1.5 +
            chest(work * flow * flow, dt) * 1.6 +
            collar(work * (hit(t, 0, 0.005) + hit(t, 1.34, 0.005)), dt) * 9
          );
        };
      },
    },
  ],
  [
    audioCueId('use_warmth'),
    {
      seconds: 1.4,
      gain: 0.19,
      caption: 'A heat pack cracks and warms.',
      voice: () => {
        const random = noise(1081);
        const foil = ring(2700, 1900);
        const fizz = crumbs(1082, 0.3, 520, 0.4);
        const snap = ring(1350, 260);
        return (t, dt) => {
          const work = random();
          const fold = swell(t, 0.06, 0.26, 0.12) * (Math.abs(random()) < 0.3 ? 1 : 0.15);
          return (
            foil(work * fold, dt) * 2.6 +
            snap(work * hit(t, 0.28, 0.004), dt) * 12 +
            fizz(t, dt) * 0.7
          );
        };
      },
    },
  ],
  [audioCueId('use_mend'), dressing],
  [
    audioCueId('use_food'),
    {
      seconds: 1.2,
      gain: 0.18,
      caption: 'A dry ration, eaten quickly.',
      voice: () => {
        const random = noise(1091);
        const foil = ring(2900, 2000);
        const jaw = ring(540, 420);
        const crumb = crumbs(1092, 0.42, 260, 0.05);
        const again = crumbs(1093, 0.76, 220, 0.06);
        return (t, dt) => {
          const work = random();
          const tear = swell(t, 0.03, 0.26, 0.08) * (Math.abs(random()) < 0.35 ? 1 : 0.1);
          return (
            foil(work * tear, dt) * 2.5 +
            jaw(work * (hit(t, 0.42, 0.03) + 0.8 * hit(t, 0.76, 0.035)), dt) * 3.4 +
            (crumb(t, dt) + again(t, dt)) * 0.7
          );
        };
      },
    },
  ],
  [
    audioCueId('use_water'),
    {
      seconds: 1.3,
      gain: 0.18,
      caption: 'Water, and a long swallow.',
      voice: () => {
        const cap = ring(1900, 260);
        const random = noise(1101);
        let phase = 0;
        return (t, dt) => {
          let gulp = 0;
          let pitch = 0;
          for (const at of [0.34, 0.62, 0.9]) {
            if (t < at) continue;
            const since = t - at;
            gulp += Math.sin(Math.min(1, since / 0.13) * Math.PI) ** 2;
            pitch = 170 + 900 * Math.min(0.13, since);
          }
          phase += TAU * (pitch || 170) * dt;
          return cap(random() * hit(t, 0.02, 0.005), dt) * 9 + Math.sin(phase) * gulp * 0.7;
        };
      },
    },
  ],
  [
    // A door seal closing round a pair of ears: the room arrives, and the world goes.
    audioCueId('ears_in'),
    {
      seconds: 0.9,
      gain: 0.13,
      voice: () => {
        const random = noise(1111);
        const seal = ring(74, 30);
        const hush = ring(900, 800);
        return (t, dt) => {
          const work = random();
          return (
            seal(work * hit(t, 0.02, 0.03), dt) * 30 +
            hush(work * hit(t, 0, 0.14) * Math.min(1, t / 0.02), dt) * 0.9
          );
        };
      },
    },
  ],
  [
    audioCueId('ears_out'),
    {
      seconds: 1,
      gain: 0.11,
      voice: () => {
        const random = noise(1121);
        const air = ring(1500, 1700);
        const low = ring(110, 60);
        return (t, dt) => {
          const work = random();
          return (
            air(work * swell(t, 0.34, 0.95, 0.5), dt) * 1.4 +
            low(work * hit(t, 0.01, 0.02), dt) * 14
          );
        };
      },
    },
  ],
]);

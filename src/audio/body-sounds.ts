import { audioCueId, type AudioCueId } from '../contracts';
import { hit, noise, partials, ring, TAU, type FieldSound } from './field-sounds';

const swell = (t: number, attack: number, end: number, release: number) =>
  Math.min(1, t / attack) * Math.max(0, Math.min(1, (end - t) / release));

/** Seams and joints taking up a load they were not made for. */
const creak: FieldSound = {
  seconds: 1.2,
  gain: 0.24,
  vary: 0.2,
  voice: () => {
    const random = noise(701);
    const seam = ring(214, 24);
    const joint = ring(498, 52);
    let phase = 0;
    return (t, dt) => {
      phase += (34 - 17 * Math.min(1, t / 0.9)) * dt;
      const slip = phase % 1 < 0.16 ? random() : 0;
      return (seam(slip, dt) * 6 + joint(slip, dt) * 2.4) * swell(t, 0.12, 1.15, 0.5);
    };
  },
};

/** Two soft beats, felt more than heard. */
const pulse: FieldSound = {
  seconds: 0.7,
  gain: 0.34,
  vary: 0.02,
  voice: () =>
    partials([
      [52, 0.9, 0.07, 0],
      [78, 0.3, 0.04, 0],
      [46, 0.6, 0.09, 0.24],
    ]),
};

/** A breath let out unevenly through closed teeth. */
const shiver: FieldSound = {
  seconds: 1.5,
  gain: 0.13,
  vary: 0.09,
  voice: () => {
    const random = noise(719);
    const mouth = ring(1450, 900);
    const throat = ring(620, 420);
    return (t, dt) => {
      const work = random();
      const shake = 0.6 + 0.4 * Math.sin(t * 58 + 4 * Math.sin(t * 7));
      return (mouth(work, dt) + throat(work, dt)) * 1.5 * shake * swell(t, 0.3, 1.45, 0.8);
    };
  },
};

/** What the explorer hears of themselves. Only the first of a run is captioned. */
export const bodySounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<AudioCueId, FieldSound>([
  [audioCueId('suit_creak'), { ...creak, caption: 'The suit creaks under the weight of water.' }],
  [audioCueId('suit_creak_on'), creak],
  [audioCueId('pulse'), { ...pulse, caption: 'Your own pulse, loud and slow.' }],
  [audioCueId('pulse_on'), pulse],
  [audioCueId('shiver'), { ...shiver, caption: 'Your breath shakes with cold.' }],
  [audioCueId('shiver_on'), shiver],
  [
    audioCueId('suit_vent'),
    {
      seconds: 1.6,
      gain: 0.2,
      caption: 'The suit hisses and seals itself.',
      voice: () => {
        const random = noise(733);
        const air = ring(2300, 1700);
        const clasp = ring(330, 40);
        return (t, dt) => {
          const work = random();
          return (
            air(work, dt) * 1.3 * swell(t, 0.05, 1.1, 0.8) +
            clasp(work * hit(t, 1.2, 0.006), dt) * 11
          );
        };
      },
    },
  ],
  // A small motor against the bone of the wrist, twice.
  [
    audioCueId('wrist_low'),
    {
      seconds: 0.5,
      gain: 0.24,
      caption: 'Your bracelet buzzes twice.',
      voice: () => {
        const cuff = ring(410, 90);
        let phase = 0;
        return (t, dt) => {
          phase += 148 * dt;
          const on = swell(t, 0.02, 0.17, 0.03) + swell(Math.max(0, t - 0.25), 0.02, 0.17, 0.03);
          const turn = Math.sin(TAU * phase);
          return (
            on * (0.6 * turn + 0.25 * Math.sin(TAU * phase * 2) + cuff(Math.sign(turn), dt) * 1.4)
          );
        };
      },
    },
  ],
]);

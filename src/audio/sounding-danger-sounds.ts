import { audioCueId, type AudioCueId } from '../contracts';
import { hit, noise, partials, ring, TAU, type FieldSound } from './field-sounds';

const { min, PI, sin } = Math;
const all: Readonly<Record<string, FieldSound>> = {
  // Breaking the surface with somewhere to breathe on the other side of it.
  sounding_gasp: {
    seconds: 1.9,
    gain: 0.24,
    caption: 'You break the surface, and there is air.',
    vary: 0.05,
    voice: () => {
      const random = noise(4177);
      const [splash, mouth, chest] = [ring(900, 700), ring(1450, 500), ring(420, 260)];
      const drip = partials([
        [1180, 0.16, 0.05, 1.05],
        [1420, 0.12, 0.05, 1.32],
        [990, 0.1, 0.06, 1.55],
      ]);
      return (t, dt) => {
        const work = random();
        const breath = t > 0.2 && t < 1.05 ? sin((PI * (t - 0.2)) / 0.85) ** 1.5 : 0;
        return (
          splash(work, dt) * hit(t, 0, 0.09) * 2.4 +
          breath * (mouth(work, dt) * 1.3 + chest(work, dt) * 0.9) +
          drip(t) * min(1, (1.9 - t) / 0.2)
        );
      };
    },
  },
  sounding_bladder: {
    seconds: 1.8,
    gain: 0.25,
    caption: 'A bladder empties into your mask.',
    vary: 0.07,
    voice: () => {
      const random = noise(4201);
      const [skin, air] = [ring(210, 90), ring(1100, 600)];
      const knock = ring(560, 60);
      return (t, dt) => {
        const work = random();
        const draw = sin(PI * min(1, t / 1.5)) ** 0.8;
        const flap = 0.65 + 0.35 * sin(TAU * (26 - 9 * t) * t);
        return (
          draw * (skin(work, dt) * 2.6 * flap + air(work, dt) * 0.8) * min(1, (1.8 - t) / 0.3) +
          knock(t > 1 && Math.abs(random()) < 18 * dt ? 1 : 0, dt) * 14 * min(1, (1.8 - t) / 0.3)
        );
      };
    },
  },
};

/** What the water and the rock do in the rooms under the trench. */
export const soundingDangerSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map(
  Object.entries(all).map(([name, sound]) => [audioCueId(name), sound]),
);

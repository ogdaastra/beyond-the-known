import { audioCueId, type AudioCueId } from '../contracts';
import { hit, noise, partials, ring, TAU, type FieldSound } from './field-sounds';

/** Homes that call from far away, the walk back to them, and the work done inside. */
export const homeSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<AudioCueId, FieldSound>([
  [
    // Two short notes through a small speaker, with the hiss of the distance around them.
    audioCueId('home_call'),
    {
      seconds: 1.5,
      gain: 0.2,
      caption: 'A home calls.',
      voice: () => {
        const random = noise(601);
        const air = ring(1500, 900);
        const notes = partials([
          [587, 0.3, 0.16, 0.08],
          [1174, 0.08, 0.1, 0.08],
          [784, 0.3, 0.3, 0.34],
          [1568, 0.07, 0.16, 0.34],
        ]);
        return (t, dt) => {
          const open = Math.min(1, t / 0.05) * Math.max(0, Math.min(1, (1.4 - t) / 0.5));
          return notes(t) + air(random(), dt) * 0.5 * open;
        };
      },
    },
  ],
  [
    // Steps that settle into a pace and fade, over one warm low note.
    audioCueId('way_home'),
    {
      seconds: 3,
      gain: 0.26,
      caption: 'Steady steps.',
      voice: () => {
        const random = noise(611);
        const ground = ring(120, 80);
        const grit = ring(900, 700);
        const steps = [0.1, 0.62, 1.12, 1.62, 2.12];
        return (t, dt) => {
          let blow = 0;
          for (const at of steps)
            if (t >= at && t < at + 0.2) blow = hit(t, at, 0.03) * (1 - at / 3.2);
          const step = random() * blow;
          const warm = Math.sin(TAU * 98 * t) * 0.16 + Math.sin(TAU * 147 * t) * 0.09;
          return (
            ground(step, dt) * 9 +
            grit(step, dt) * 2.4 +
            warm * Math.min(1, t / 0.8) * Math.max(0, Math.min(1, (2.95 - t) / 1.2))
          );
        };
      },
    },
  ],
]);

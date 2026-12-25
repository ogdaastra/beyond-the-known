import { audioCueId, type AudioCueId } from '../contracts';
import { ring, TAU, type FieldSound } from './field-sounds';

const swell = (t: number, attack: number, end: number, release: number) =>
  Math.min(1, t / attack) * Math.max(0, Math.min(1, (end - t) / release));

/** What the explorer wears. What they hear of themselves is recorded. */
export const bodySounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<AudioCueId, FieldSound>([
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

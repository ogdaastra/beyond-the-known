import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, crumbs, noise, ring, type FieldSound } from './field-sounds';
import { arch } from './wildlife-sounds';

/** Leaves and stems pushed aside, and falling back behind whoever pushed. */
const leavesPart: FieldSound = {
  seconds: 0.62,
  gain: 0.16,
  vary: 0.22,
  voice: () => {
    const random = noise(1301);
    const leaf = ring(2300, 1900);
    const stem = ring(900, 700);
    const ticks = crumbs(1302, 0.06, 70, 0.2);
    return (t, dt) => {
      const brush = arch(t, 0, 0.09, 0.3, 0.2) + 0.45 * arch(t, 0.26, 0.08, 0.6, 0.24);
      const rough = brush * (0.6 + 0.4 * Math.sin(TAU * 23 * t + 3 * Math.sin(TAU * 7 * t)));
      return (
        leaf(random() * rough, dt) * 2.2 + stem(random() * rough, dt) * 1.5 + ticks(t, dt) * 0.4
      );
    };
  },
};

/**
 * What the small life sounds like. None of it says anything that somebody would need to know, so
 * none of it has a caption.
 */
export const smallSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map([
  [audioCueId('leaves_part'), leavesPart],
]);

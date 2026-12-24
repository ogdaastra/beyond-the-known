import type { AudioCueId } from '../contracts';
import type { FieldSound } from './field-sounds';

/** Who lives in the rooms under the trench. */
export const soundingLifeSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<
  AudioCueId,
  FieldSound
>();

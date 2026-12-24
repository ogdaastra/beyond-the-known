import type { AudioCueId } from '../contracts';
import type { FieldSound } from './field-sounds';

/** What the water and the rock do in the rooms under the trench. */
export const soundingDangerSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<
  AudioCueId,
  FieldSound
>();

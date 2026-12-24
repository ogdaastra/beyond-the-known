import type { AudioCueId } from '../contracts';
import type { FieldSound } from './field-sounds';

/** What can be worked, and what can be heard, in the rooms under the trench. */
export const soundingWorksSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<
  AudioCueId,
  FieldSound
>();

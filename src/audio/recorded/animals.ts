import type { AudioCueId } from '../../contracts';
import type { Recorded } from './recording';

/** Everything alive. */
export const animalRecordings: ReadonlyMap<AudioCueId, Recorded> = new Map<AudioCueId, Recorded>(
  [],
);

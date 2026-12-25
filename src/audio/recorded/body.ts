import type { AudioCueId } from '../../contracts';
import type { Recorded } from './recording';

/** The explorer's own body, and the water round it. */
export const bodyRecordings: ReadonlyMap<AudioCueId, Recorded> = new Map<AudioCueId, Recorded>([]);

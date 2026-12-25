import type { AudioCueId } from '../../contracts';
import type { Recorded } from './recording';

/** Sea, weather, rock and caves. */
export const worldRecordings: ReadonlyMap<AudioCueId, Recorded> = new Map<AudioCueId, Recorded>([]);

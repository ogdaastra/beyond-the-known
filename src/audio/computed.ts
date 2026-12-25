import type { AudioCueId } from '../contracts';
import { farSounds } from './far-sounds';
import type { FieldSound } from './field-sounds';
import { homeSounds } from './home-sounds';
import { recorded } from './recorded';
import { soundingWorksSounds } from './sounding-works-sounds';

/** Every sound that is computed. What has a recording is never made here as well. */
export const computed: ReadonlyMap<AudioCueId, FieldSound> = new Map(
  [...homeSounds, ...farSounds, ...soundingWorksSounds].filter(([cue]) => !recorded.has(cue)),
);

/** Whether a sound is long enough to hold a frame up if it is not ready. */
const long = ({ seconds, carry }: FieldSound) => seconds >= 2 || !!carry;

/**
 * Everything to make before it is wanted: the longest to make first, then the rest. The worker that
 * makes them goes by their numbers in here.
 */
export const takes: readonly FieldSound[] = [
  ...new Map(
    [...[...computed.values()].filter(long), ...computed.values()].map((sound) => [
      sound.voice,
      sound,
    ]),
  ).values(),
];

import type { AudioCueId } from '../contracts';
import { again, type FieldSound } from './field-sounds';
import { basinSounds } from './basin-sounds';
import { citySounds } from './city-sounds';
import { farSounds } from './far-sounds';
import { homeSounds } from './home-sounds';
import { recorded } from './recorded';
import { signalSounds } from './signal-sounds';
import { smallSounds } from './small-sounds';
import { soundingDangerSounds } from './sounding-danger-sounds';
import { soundingWorksSounds } from './sounding-works-sounds';
import { waterSounds } from './water-sounds';
import { weatherSounds } from './weather-sounds';
import { wreckSounds } from './wreck-sounds';

/** What is heard so often, or so many times in a row, that one way of making it is not enough. */
const often: ReadonlySet<string> = new Set(['leaves_part']);
const ways = new Map<FieldSound['voice'], readonly FieldSound['voice'][]>();
/** Two more ways of each of those. Wherever it is heard, near or far, it is made in the same ones. */
function varied([cue, sound]: readonly [AudioCueId, FieldSound]): [AudioCueId, FieldSound] {
  if (sound.takes || !often.has(cue.replace(/_on$/, ''))) return [cue, sound];
  const takes = ways.get(sound.voice) ?? again(sound.voice, 2);
  ways.set(sound.voice, takes);
  return [cue, { ...sound, takes }];
}

const all: readonly (readonly [AudioCueId, FieldSound])[] = [
  ...signalSounds,
  ...homeSounds,
  ...waterSounds,
  ...weatherSounds,
  ...wreckSounds,
  ...basinSounds,
  ...citySounds,
  ...farSounds,
  ...soundingWorksSounds,
  ...soundingDangerSounds,
  ...smallSounds,
];

/** Every sound that is computed. What has a recording is never made here as well. */
export const computed: ReadonlyMap<AudioCueId, FieldSound> = new Map(
  all.filter(([cue]) => !recorded.has(cue)).map(varied),
);

/** Whether a sound is long enough to hold a frame up if it is not ready. */
const long = ({ seconds, carry }: FieldSound) => seconds >= 2 || !!carry;
/** One sound for each way that each of these can be made. */
const everyTake = (sounds: Iterable<FieldSound>): FieldSound[] =>
  [...sounds].flatMap((sound) =>
    [sound.voice, ...(sound.takes ?? [])].map((voice) => ({ ...sound, voice })),
  );

/**
 * Everything to make before it is wanted: the longest to make first, then the rest. The worker that
 * makes them goes by their numbers in here.
 */
export const takes: readonly FieldSound[] = [
  ...new Map(
    [...everyTake([...computed.values()].filter(long)), ...everyTake(computed.values())].map(
      (sound) => [sound.voice, sound],
    ),
  ).values(),
];

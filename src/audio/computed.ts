import type { AudioCueId } from '../contracts';
import { fieldSounds, type FieldSound } from './field-sounds';
import { atlasSounds } from './atlas-sounds';
import { basinSounds } from './basin-sounds';
import { bodySounds } from './body-sounds';
import { breathSounds } from './breath-sounds';
import { citySounds } from './city-sounds';
import { companySounds } from './company-sounds';
import { farSounds } from './far-sounds';
import { habitatSounds } from './habitat-sounds';
import { harvestSounds } from './harvest-sounds';
import { homeSounds } from './home-sounds';
import { landSounds } from './land-sounds';
import { darkSounds, roars } from './roars';
import { shipSounds } from './ship-sounds';
import { smallSounds } from './small-sounds';
import { giantLifeSounds } from './giant-life-sounds';
import { openLifeSounds } from './open-life-sounds';
import { soundingDangerSounds } from './sounding-danger-sounds';
import { soundingLifeSounds } from './sounding-life-sounds';
import { soundingWorksSounds } from './sounding-works-sounds';
import { stepSounds } from './step-sounds';
import { toolSounds } from './tool-sounds';
import { vehicleSounds } from './vehicle-sounds';
import { waterSounds } from './water-sounds';
import { weatherSounds } from './weather-sounds';
import { wreckSounds } from './wreck-sounds';
import { wildlifeSounds } from './wildlife-sounds';

/** Every sound that is computed rather than recorded. */
export const computed: ReadonlyMap<AudioCueId, FieldSound> = new Map([
  ...fieldSounds,
  ...harvestSounds,
  ...habitatSounds,
  ...homeSounds,
  ...vehicleSounds,
  ...waterSounds,
  ...weatherSounds,
  ...wreckSounds,
  ...bodySounds,
  ...breathSounds,
  ...stepSounds,
  ...toolSounds,
  ...wildlifeSounds,
  ...landSounds,
  ...companySounds,
  ...basinSounds,
  ...citySounds,
  ...farSounds,
  ...soundingLifeSounds,
  ...giantLifeSounds,
  ...openLifeSounds,
  ...roars,
  ...darkSounds,
  ...soundingWorksSounds,
  ...soundingDangerSounds,
  ...smallSounds,
  ...atlasSounds,
  ...shipSounds,
]);

/** Whether a sound is long enough to hold a frame up if it is not ready. */
const long = ({ seconds, carry }: FieldSound) => seconds >= 2 || !!carry;
/** One sound for each way that each of these can be made. */
const everyTake = (sounds: Iterable<FieldSound>): FieldSound[] =>
  [...sounds].flatMap((sound) =>
    [sound.voice, ...(sound.takes ?? [])].map((voice) => ({ ...sound, voice })),
  );

/**
 * Everything to make before it is wanted, in the order it is wanted in: the explorer's own at once,
 * then the longest to make, then the rest. The worker that makes them goes by their numbers in here.
 */
export const takes: readonly FieldSound[] = [
  ...new Map(
    [
      ...everyTake(stepSounds.values()),
      ...everyTake(breathSounds.values()),
      ...everyTake([...computed.values()].filter(long)),
      ...everyTake(computed.values()),
    ].map((sound) => [sound.voice, sound]),
  ).values(),
];

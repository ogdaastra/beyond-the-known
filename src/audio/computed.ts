import type { AudioCueId } from '../contracts';
import { again, fieldSounds, type FieldSound } from './field-sounds';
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
import { recorded } from './recorded';
import { darkSounds, roars } from './roars';
import { shipSounds } from './ship-sounds';
import { signalSounds } from './signal-sounds';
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

/** What is heard so often, or so many times in a row, that one way of making it is not enough. */
const often: ReadonlySet<string> = new Set([
  ...['gather_stone', 'gather_crystal', 'gather_plant', 'gather_grain', 'kit_move'],
  ...['break_rock', 'rock_fall', 'cut_seam', 'cut_metal', 'harvest_snip', 'tongs_work'],
  ...['latch_work', 'bolt_work', 'valve_turn', 'sample_draw', 'held_metal', 'held_stone'],
  ...['stroke_surface', 'stroke_under', 'suit_rustle', 'suit_creak', 'pant_in', 'pant_out'],
  ...['land_soft', 'hull_bump', 'hull_creak', 'shell_clap', 'small_patter', 'small_chirr'],
  ...['small_pip', 'leaves_part', 'shoal_rush', 'wick_trill', 'skirl_ask', 'skirl_alarm'],
  ...['stilt_step', 'sidler_ask', 'rasp_tick', 'rasp_grate', 'comber_dig', 'picker_patter'],
  ...['climber_step', 'grazer_crop', 'thatch_crop', 'hoop_step', 'fold_stop', 'warden_knock'],
]);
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

const made = (cues: readonly AudioCueId[]) => cues.flatMap((cue) => computed.get(cue) ?? []);

/**
 * Everything to make before it is wanted, in the order it is wanted in: the explorer's own at once,
 * then the longest to make, then the rest. The worker that makes them goes by their numbers in here.
 */
export const takes: readonly FieldSound[] = [
  ...new Map(
    [
      ...everyTake(made([...stepSounds.keys(), ...breathSounds.keys()])),
      ...everyTake([...computed.values()].filter(long)),
      ...everyTake(computed.values()),
    ].map((sound) => [sound.voice, sound]),
  ).values(),
];

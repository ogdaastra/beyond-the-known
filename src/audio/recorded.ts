import type { AudioCueId } from '../contracts';
import { animalRecordings } from './recorded/animals';
import { bellRecordings } from './recorded/bell';
import { bodyRecordings } from './recorded/body';
import { byHandRecordings } from './recorded/by-hand';
import { heftRecordings } from './recorded/heft';
import { recordRecordings } from './recorded/records';
import { sinkingRecordings } from './recorded/sinking';
import { toolRecordings } from './recorded/tools';
import { worldRecordings } from './recorded/world';
import type { Recorded } from './recorded/recording';

/**
 * Every cue that plays a recording. A cue in here is no longer computed, whatever else says so. The
 * explorer's own come first, because those are the first that anybody hears.
 */
export const recorded: ReadonlyMap<AudioCueId, Recorded> = new Map([
  ...bodyRecordings,
  ...byHandRecordings,
  ...heftRecordings,
  ...toolRecordings,
  ...bellRecordings,
  ...sinkingRecordings,
  ...recordRecordings,
  ...animalRecordings,
  ...worldRecordings,
]);

/** What to have ready before it is wanted, in order. */
export const early: readonly string[] = [
  ...new Set([...recorded.values()].flatMap(({ takes, late }) => (late ? [] : takes))),
];

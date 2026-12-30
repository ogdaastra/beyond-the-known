import type { AudioCueId } from '../../contracts';
import { cue, takes, type Recorded } from './recording';

/** It comes through the walls of the home that they stand in, and is seldom heard. */
const inside: Pick<Recorded, 'wet' | 'late' | 'carry'> = { wet: true, late: true, carry: 7 };

/** A whole home that lets go of the bottom of the sea, goes down and comes to rest. */
export const sinkingRecordings: ReadonlyMap<AudioCueId, Recorded> = new Map<AudioCueId, Recorded>([
  cue('plug_out', {
    ...{ takes: takes('tools/drain', 1), gain: 0.3, vary: 0.03, speed: 0.62, ...inside },
    caption: 'The plug comes out. Water rushes under the floor.',
  }),
  cue('cable_parts', {
    ...{ takes: takes('tools/bell-strand', 2), gain: 0.42, speed: 0.8, vary: 0.05, ...inside },
    caption: 'A cable parts.',
  }),
  cue('home_lifts', {
    ...{ takes: takes('tools/brooder-drag', 1), gain: 0.24, speed: 0.6, ...inside },
    caption: 'The legs drag over the sea bed, and come free.',
  }),
  cue('home_groan', {
    ...{ takes: takes('tools/girders', 3), gain: 0.26, speed: 0.55, vary: 0.07, ...inside },
    caption: 'The hull groans.',
  }),
  cue('home_creak', {
    ...{ takes: takes('tools/bell-creak', 3), gain: 0.15, speed: 0.6, vary: 0.06, ...inside },
    caption: 'The walls creak.',
  }),
  cue('home_struck', {
    ...{ takes: takes('tools/steel-doors', 2), gain: 0.3, speed: 0.55, ...inside },
    caption: 'Something hits the hull. Every light goes out.',
  }),
  cue('home_scrapes', {
    ...{ takes: takes('world/slide', 2), gain: 0.4, speed: 0.7, ...inside },
    caption: 'Rock scrapes along the wall.',
  }),
  cue('home_lands', {
    ...{ takes: takes('tools/ballast', 1), gain: 0.3, vary: 0.03, speed: 0.6, ...inside },
    caption: 'It hits the bottom.',
  }),
  cue('home_settles', {
    ...{ takes: takes('world/settle', 1), gain: 0.14, speed: 0.8, ...inside },
    caption: 'Everything settles.',
  }),
  cue('mug_lands', {
    ...{ takes: takes('body/plate', 8), gain: 0.2, speed: 0.92, vary: 0.08, late: true },
    caption: 'A mug falls off a table.',
  }),
]);

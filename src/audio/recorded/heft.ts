import type { AudioCueId } from '../../contracts';
import { cue, takes, type Recorded } from './recording';

/** What is heard of somebody who lifts heavy things, and climbs out of the sea with it in their suit. */
export const heftRecordings: ReadonlyMap<AudioCueId, Recorded> = new Map<AudioCueId, Recorded>([
  cue('heft_lift', { takes: takes('body/heft-lift', 3), gain: 0.09, vary: 0.04 }),
  cue('heft_lift_mask', {
    takes: takes('body/heft-lift-mask', 3),
    gain: 0.1,
    vary: 0.04,
    wet: true,
  }),
  cue('heft_set', {
    takes: takes('body/heft-set', 2),
    gain: 0.15,
    vary: 0.05,
    caption: 'Something heavy goes into the pack.',
  }),
  // Under a step that is heard as well, so neither of them has words.
  cue('step_heavy', { takes: takes('body/heft-step', 6), gain: 0.2, vary: 0.05 }),
  cue('step_squelch', { takes: takes('body/squelch', 6), gain: 0.15, vary: 0.06 }),
  cue('suit_pour', {
    takes: takes('body/pour-off', 2),
    gain: 0.12,
    vary: 0.04,
    caption: 'Water pours off the suit.',
  }),
]);

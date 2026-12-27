import type { AudioCueId } from '../../contracts';
import { cue, takes, type Recorded } from './recording';

/**
 * What is heard of hands at a pack, a bottle, a biscuit, a bandage and a suit. Of each of these jobs
 * one sound has words, the one that says what it is.
 */
export const byHandRecordings: ReadonlyMap<AudioCueId, Recorded> = new Map<AudioCueId, Recorded>([
  cue('hand_pack', { takes: takes('body/hand-pack', 3), gain: 0.11, vary: 0.05 }),
  // Drinking. Whatever goes on in their own mouth is no duller under water.
  cue('hand_uncork', {
    takes: takes('body/hand-uncork', 4),
    gain: 0.09,
    vary: 0.04,
    caption: 'A stopper comes out.',
  }),
  cue('hand_lid', { takes: takes('body/hand-lid', 2), gain: 0.1, vary: 0.05 }),
  cue('hand_gulp', { takes: takes('body/hand-gulp', 3), gain: 0.2, vary: 0.05, wet: true }),
  cue('hand_sip', { takes: takes('body/hand-sip', 3), gain: 0.17, vary: 0.05, wet: true }),
  cue('hand_ahh', { takes: takes('body/hand-ahh', 3), gain: 0.06, vary: 0.03, wet: true }),
  // Eating.
  cue('hand_wrapper', {
    takes: takes('tools/wrapper', 1),
    gain: 0.15,
    vary: 0.06,
    caption: 'A wrapper crackles.',
  }),
  cue('hand_bite', { takes: takes('body/hand-bite', 4), gain: 0.19, vary: 0.05, wet: true }),
  cue('hand_chew', { takes: takes('body/hand-chew', 2), gain: 0.13, vary: 0.06, wet: true }),
  // Air, and warmth.
  cue('hand_couple', { takes: takes('body/mask-lock', 1), gain: 0.11, vary: 0.04 }),
  cue('hand_flask', {
    takes: takes('tools/oxygen', 1),
    gain: 0.14,
    vary: 0.03,
    caption: 'Air hisses into the suit.',
  }),
  cue('hand_crack', {
    takes: takes('tools/crackle', 1),
    gain: 0.11,
    vary: 0.04,
    caption: 'A heat pack cracks and warms.',
  }),
  cue('hand_rub', { takes: takes('body/hand-rub', 2), gain: 0.13, vary: 0.06 }),
  // Wounds, and holes in a suit.
  cue('hand_tear', {
    takes: takes('body/hand-tear', 1),
    gain: 0.16,
    vary: 0.05,
    caption: 'A dressing is torn open.',
  }),
  cue('hand_pad', { takes: takes('body/hand-pad', 2), gain: 0.1, vary: 0.05 }),
  cue('hand_wind', { takes: takes('body/hand-wind', 4), gain: 0.2, vary: 0.05 }),
  cue('hand_peel', {
    takes: takes('tools/tape-rip', 1),
    gain: 0.14,
    vary: 0.04,
    caption: 'Tape comes off its backing.',
  }),
  cue('hand_dab', { takes: takes('body/mask-wipe', 2), gain: 0.08, vary: 0.05 }),
  // Another suit, one arm at a time.
  cue('suit_pull', { takes: takes('body/suit-pull', 3), gain: 0.15, vary: 0.05 }),
  cue('suit_zip', {
    takes: takes('body/suit-zip', 1),
    gain: 0.09,
    vary: 0.03,
    caption: 'The suit zips shut.',
  }),
  // Rinsing it under the hand shower of an airlock.
  cue('rinse_take', { takes: takes('tools/latch', 4), gain: 0.16, vary: 0.06 }),
  cue('rinse_on', {
    takes: takes('body/rinse-on', 1),
    gain: 0.1,
    vary: 0.03,
    caption: 'Fresh water sprays over the suit.',
  }),
  cue('rinse_spray', { takes: takes('body/rinse-spray', 4), gain: 0.1, vary: 0.02 }),
  cue('rinse_off', { takes: takes('body/rinse-off', 1), gain: 0.1, vary: 0.03 }),
  cue('suit_settle', { takes: takes('body/suit-settle', 1), gain: 0.08, vary: 0.05 }),
]);

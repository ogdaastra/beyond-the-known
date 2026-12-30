import type { AudioCueId } from '../../contracts';
import { cue, spoken, takes, type Recorded } from './recording';

/** Whatever they hear of it goes through glass and water, and it is all fetched when they climb in. */
const inside = { wet: true, late: true } as const;
/** What has hold of the glass, a hand from their face. */
const near: Pick<Recorded, 'wet' | 'late' | 'carry'> = { ...inside, carry: 5 };

/** The glass ball that hangs on a cable, its float, and what comes for it. */
export const bellRecordings: ReadonlyMap<AudioCueId, Recorded> = new Map<AudioCueId, Recorded>([
  ...spoken('bell_toll', 'A bell tolls over the water, slowly.', {
    ...{ takes: takes('tools/bell-toll', 4), gain: 0.2, speed: 0.78, vary: 0.02 },
    ...{ carry: 26, late: true },
  }),
  cue('bell_order', {
    ...{ takes: takes('tools/bell-order', 1), gain: 0.1, speed: 0.44, ...inside },
    caption: 'The telegraph rings up to the winch.',
  }),
  cue('bell_stop', {
    ...{ takes: takes('tools/lift-stop', 1), gain: 0.2, vary: 0.03, speed: 0.85, ...inside },
    caption: 'The winch stops.',
  }),
  cue('bell_knock', {
    ...{ takes: takes('tools/barrel', 4), gain: 0.26, speed: 0.85, vary: 0.05, ...inside },
    caption: 'The bell knocks against rock.',
  }),
  cue('bell_creak', {
    ...{ takes: takes('tools/bell-creak', 3), gain: 0.13, speed: 0.72, vary: 0.04, ...inside },
    caption: 'The cable creaks, a long way up.',
  }),
  cue('bell_strand', {
    ...{ takes: takes('tools/bell-strand', 2), gain: 0.4, ...inside },
    caption: 'A strand of the cable parts.',
  }),
  cue('bell_crack', {
    ...{ takes: takes('tools/crack-spar', 3), gain: 0.2, speed: 1.15, vary: 0.05, ...inside },
    caption: 'The glass cracks.',
  }),
  cue('bell_lead', {
    ...{ takes: takes('tools/ballast', 1), gain: 0.2, vary: 0.03, ...inside },
    caption: 'The lead drops away.',
  }),
  cue('bell_under', {
    ...{ takes: takes('body/plunge', 3), gain: 0.2, speed: 0.72, wet: true },
    caption: 'The water closes over the glass.',
  }),
  cue('bell_out', {
    ...{ takes: takes('body/surface', 3), gain: 0.2, speed: 0.75, wet: true },
    caption: 'Water runs off the glass.',
  }),
  // Their own breath, in a room no wider than their arms. No bubbles: the air stays in here.
  cue('bell_breath_in', { takes: takes('body/pant-in', 4), gain: 0.075, speed: 0.8, vary: 0.05 }),
  cue('bell_breath_out', { takes: takes('body/pant-out', 5), gain: 0.09, speed: 0.78, vary: 0.05 }),

  // She never says anything. All of this is what her arms do.
  cue('brooder_stops', {
    ...{ takes: takes('tools/brooder-stops', 1), gain: 0.3, carry: 40, ...inside },
    caption: 'The water stops rising. Something large moves, far below.',
  }),
  cue('brooder_lands', {
    ...{ takes: takes('tools/brooder-lands', 3), gain: 0.5, vary: 0.03, ...near },
    caption: 'Something takes hold of the glass.',
  }),
  cue('brooder_sucker', {
    ...{ takes: takes('tools/brooder-sucker', 6), gain: 0.36, vary: 0.08, ...near },
    caption: 'A sucker lets go of the glass, and takes hold again.',
  }),
  cue('brooder_squeak', {
    ...{ takes: takes('tools/brooder-squeak', 3), gain: 0.17, vary: 0.08, ...near },
    caption: 'Wet skin squeals on the glass.',
  }),
  cue('brooder_presses', {
    ...{ takes: takes('tools/brooder-presses', 1), gain: 0.32, ...near },
    caption: 'The glass creaks. It is holding tighter.',
  }),
  cue('brooder_lifts', {
    ...{ takes: takes('tools/brooder-lifts', 2), gain: 0.36, ...near },
    caption: 'One after another, the suckers let go.',
  }),
  cue('brooder_takes', {
    ...{ takes: takes('tools/brooder-takes', 1), gain: 0.5, ...inside },
    caption: 'It has you. The bell is going down.',
  }),
  cue('brooder_lays', {
    ...{ takes: takes('tools/brooder-lays', 1), gain: 0.34, carry: 8, ...inside },
    caption: 'The bell is set down, very gently.',
  }),
  cue('brooder_loses', {
    ...{ takes: takes('tools/brooder-loses', 1), gain: 0.42, ...inside },
    caption: 'All of it lets go at once.',
  }),
  cue('brooder_breathes', {
    ...{ takes: takes('tools/brooder-breathes', 1), gain: 0.26, carry: 40, ...inside },
    caption: 'Far below, the water starts to rise again.',
  }),
  cue('brooder_hearts', {
    ...{ takes: takes('animals/giant-heart', 3), gain: 0.11, speed: 1.9, carry: 3, vary: 0.1 },
    ...inside,
    caption: 'Hearts beat all round you, each in its own time.',
  }),
]);

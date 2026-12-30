import type { AudioCueId } from '../../contracts';
import type { Surface } from '../own-sounds';
import { cue, spoken, takes, type Recorded } from './recording';

/** Steps on each kind of ground. None of it is captioned: it only says "walking". */
const steps: Readonly<Record<Surface, readonly [ways: number, gain: number]>> = {
  stone: [10, 0.2],
  grit: [8, 0.28],
  sand: [8, 0.18],
  wet: [8, 0.2],
  shallows: [8, 0.42],
  deck: [8, 0.18],
  plate: [8, 0.16],
  rung: [7, 0.16],
  hold: [8, 0.42],
};

/** Air let go under water. The same bubbles, wherever they come up. */
const bubbles: Recorded = { takes: takes('body/bubbles', 6), gain: 0.23, vary: 0.05, wet: true };
/** Air drawn through the valve of a mask. */
const draw: Recorded = { takes: takes('body/draw', 6), gain: 0.11, vary: 0.04, wet: true };
const gasp = takes('body/gasp', 2);

/** The explorer's own body, and the water round it. */
export const bodyRecordings: ReadonlyMap<AudioCueId, Recorded> = new Map<AudioCueId, Recorded>([
  ...Object.entries(steps).map(([ground, [ways, gain]]) =>
    cue(`step_${ground}`, { takes: takes(`body/${ground}`, ways), gain, vary: 0.05 }),
  ),
  // Ground that is taken with bare hands, a fist and two boots.
  cue('sand_scoop', { takes: takes('body/sand-scoop', 4), gain: 0.3, vary: 0.06 }),
  cue('sand_pour', { takes: takes('body/sand-pour', 2), gain: 0.12, vary: 0.05 }),
  cue('salt_smash', { takes: takes('body/salt-smash', 3), gain: 0.32, vary: 0.05 }),
  cue('clay_stomp', { takes: takes('body/clay-stomp', 4), gain: 0.36, vary: 0.05 }),
  // Coming round in a bunk.
  cue('bunk_turns', { takes: takes('body/bunk-turns', 1), gain: 0.11, vary: 0.05 }),
  cue('bunk_creaks', { takes: takes('body/bunk-creaks', 2), gain: 0.15, vary: 0.05 }),
  cue('blanket', { takes: takes('body/blanket', 3), gain: 0.12, vary: 0.06 }),
  // The little effort of a jump. Behind the mask it stays in there with them.
  cue('jump_hup', { takes: takes('body/hup', 5), gain: 0.147, vary: 0.04 }),
  cue('jump_hup_mask', { takes: takes('body/hup-mask', 5), gain: 0.119, vary: 0.04 }),
  // A clam has their hand. Their mouth is behind the mask, and most of it is lost in their own bubbles.
  cue('trap_scream', {
    takes: takes('body/trap-scream', 3),
    gain: 0.38,
    caption: 'The shell clamps down on your hand. You scream into your mask.',
    vary: 0.03,
    wet: true,
  }),
  cue('trap_strain', { takes: takes('body/trap-strain', 2), gain: 0.24, vary: 0.04, wet: true }),
  cue('trap_grunt', { takes: takes('body/trap-grunt', 3), gain: 0.17, vary: 0.05, wet: true }),
  cue('land_soft', { takes: takes('body/land-soft', 4), gain: 0.15, vary: 0.05 }),
  cue('land_hard', { takes: takes('body/land-hard', 3), gain: 0.22, vary: 0.05 }),
  cue('suit_rustle', { takes: takes('body/rustle', 9), gain: 0.13, vary: 0.08 }),

  cue('stroke_surface', { takes: takes('body/stroke', 10), gain: 0.5, vary: 0.05 }),
  cue('stroke_under', { takes: takes('body/stroke-under', 6), gain: 0.24, vary: 0.08, wet: true }),
  cue('water_entry', {
    takes: takes('body/plunge', 3),
    gain: 0.38,
    caption: 'Underwater · bubbles.',
    wet: true,
  }),
  cue('water_surface', {
    takes: takes('body/surface', 3),
    gain: 0.19,
    caption: 'Surfacing · splash.',
    wet: true,
  }),
  cue('suit_run_off', { takes: takes('body/run-off', 2), gain: 0.14, vary: 0.05 }),
  cue('suit_drip', { takes: takes('body/drip', 10), gain: 0.11, vary: 0.12 }),
  cue('passage_echo', { ...bubbles, gain: 0.2, speed: 0.6, caption: 'Bubbles echo overhead.' }),
  cue('shelf_rattle', {
    takes: takes('body/rattle', 3),
    gain: 0.12,
    caption: 'A muffled rattle.',
  }),

  // Only the first breath of the first dive has words. After that it is always there.
  ...spoken('dive_out', 'Your breath leaves in a rush of bubbles.', bubbles),
  cue('dive_out_hard', { ...bubbles, takes: takes('body/bubbles-hard', 5), gain: 0.17 }),
  cue('dive_in', draw),
  cue('dive_in_hard', { ...draw, gain: 0.085, speed: 1.35 }),
  cue('pant_out', { takes: takes('body/pant-out', 5), gain: 0.19, vary: 0.05 }),
  cue('pant_in', { takes: takes('body/pant-in', 4), gain: 0.125, vary: 0.05 }),
  cue('sigh_out', { takes: takes('body/sigh', 3), gain: 0.11, vary: 0.04 }),
  cue('breath_recovery', {
    takes: gasp,
    gain: 0.2,
    caption: 'Catching breath · inhale.',
    // Leaves the splash clear.
    wait: 0.4,
    wet: true,
  }),
  cue('sounding_gasp', {
    takes: gasp,
    gain: 0.4,
    caption: 'You break the surface, and there is air.',
    wait: 0.2,
    wet: true,
  }),
  cue('sounding_bladder', {
    takes: takes('body/bladder', 2),
    gain: 0.21,
    caption: 'A bladder empties into your mask.',
    vary: 0.05,
    wet: true,
  }),
  ...spoken('shiver', 'Your breath shakes with cold.', {
    takes: takes('body/shiver', 2),
    gain: 0.14,
    vary: 0.04,
    speed: 1.3,
  }),

  ...spoken('pulse', 'Your own pulse, loud and slow.', {
    takes: takes('body/pulse', 5),
    gain: 0.3,
    wet: true,
  }),
  ...spoken('daze', 'You mumble something, and it makes no sense.', {
    takes: takes('body/daze', 6),
    gain: 0.2,
    vary: 0.04,
    wet: true,
  }),
  // A breath that they hold, until they let go of it or lose it.
  ...spoken('hold_in', 'You hold your breath. There is only your heart.', {
    takes: takes('body/hold-in', 3),
    gain: 0.2,
    vary: 0.03,
    wet: true,
  }),
  ...spoken('hold_heave', 'Your chest pulls for air.', {
    takes: takes('body/hold-heave', 5),
    gain: 0.17,
    vary: 0.06,
    wet: true,
  }),
  ...spoken('hold_out', 'You let your breath go.', {
    takes: takes('body/hold-out', 3),
    gain: 0.13,
    vary: 0.03,
    wet: true,
  }),
  ...spoken('hold_gasp', 'You gasp for air. Anything near will have heard that.', {
    takes: takes('body/hold-gasp', 3),
    gain: 0.3,
    vary: 0.03,
    wet: true,
  }),
  // The same one, once there is nothing left to be afraid of.
  ...spoken('hold_relief', 'You gasp for air.', {
    takes: takes('body/hold-gasp', 3),
    gain: 0.24,
    vary: 0.03,
    wet: true,
  }),
  // And one that is not there any more.
  ...spoken('air_empty', 'You breathe in, and nothing comes.', {
    takes: takes('body/air-empty', 2),
    gain: 0.2,
    vary: 0.03,
    wet: true,
  }),
  ...spoken('air_fight', 'Your throat shuts. Your body fights for air.', {
    takes: takes('body/air-fight', 5),
    gain: 0.2,
    vary: 0.05,
    wet: true,
  }),
  ...spoken('air_gasp', 'Air. You drag it in, and everything comes back.', {
    takes: takes('body/air-gasp', 2),
    gain: 0.28,
    vary: 0.03,
    wet: true,
  }),
  // Behind the mask it is the same whistle with a hand over it.
  ...spoken('whistle_rising', 'You whistle, and it goes up at the end.', {
    takes: takes('body/whistle-rising', 3),
    gain: 0.15,
    vary: 0.015,
  }),
  ...spoken('whistle_rising_mask', 'You whistle into your mask, and it goes up at the end.', {
    takes: takes('body/whistle-rising-mask', 3),
    gain: 0.17,
    vary: 0.015,
    wet: true,
  }),
  ...spoken('whistle_falling', 'You whistle long and low, and it goes down.', {
    takes: takes('body/whistle-falling', 2),
    gain: 0.12,
    vary: 0.015,
  }),
  ...spoken('whistle_falling_mask', 'You whistle long and low into your mask, and it goes down.', {
    takes: takes('body/whistle-falling-mask', 2),
    gain: 0.14,
    vary: 0.015,
    wet: true,
  }),
  // The same recordings, and not quite the same mouth.
  ...spoken('whistle_back', 'Somebody whistles back.', {
    takes: takes('body/whistle-rising-mask', 3),
    gain: 0.34,
    speed: 0.86,
    carry: 9,
    wet: true,
  }),
  ...spoken('whistle_back_low', 'Somebody whistles back.', {
    takes: takes('body/whistle-falling-mask', 2),
    gain: 0.3,
    speed: 0.86,
    carry: 9,
    wet: true,
  }),
  // Inside one ear, where water makes nothing any duller.
  ...spoken('ear_slosh', 'Water gurgles in your ears.', {
    takes: takes('body/ear-slosh', 6),
    gain: 0.36,
    vary: 0.06,
    wet: true,
  }),
  ...spoken('ear_drain', 'Water runs out of one ear.', {
    takes: takes('body/ear-drain', 3),
    gain: 0.2,
    wet: true,
  }),
  cue('ear_swallow', { takes: takes('body/ear-swallow', 3), gain: 0.09, wet: true }),
  cue('ear_dip', { takes: takes('body/ear-dip', 6), gain: 0.24, vary: 0.06, wet: true }),
  cue('ear_slap', { takes: takes('body/ear-slap', 6), gain: 0.2, vary: 0.06, wet: true }),
  ...spoken('swallow', 'You swallow.', { takes: takes('body/swallow', 3), gain: 0.16, wet: true }),
  // What gets out of them without a word. Behind the mask it stays in there with them.
  ...spoken('awe', 'It takes your breath away.', {
    takes: takes('body/awe', 5),
    gain: 0.13,
    vary: 0.03,
  }),
  // It is their own jaw, so water makes it no duller.
  ...spoken('teeth', 'Your teeth chatter.', {
    takes: takes('body/teeth', 5),
    gain: 0.3,
    vary: 0.04,
    wet: true,
  }),
  // What is hummed at home. The verses go in their order, and the tunes by the music they are from.
  ...[1, 2, 3].flatMap((verse) =>
    spoken(`hum_song_${String(verse)}`, 'You hum an old song to yourself.', {
      takes: [`body/hum-song-${String(verse)}`],
      gain: 0.075,
      late: true,
    }),
  ),
  ...[1, 2, 3, 4].flatMap((tune) =>
    spoken(`hum_tune_${String(tune)}`, 'You hum the tune that was just playing.', {
      takes: [`body/hum-tune-${String(tune)}`],
      gain: 0.075,
      late: true,
    }),
  ),
  ...spoken('awe_mask', 'It takes your breath away.', {
    takes: takes('body/awe-mask', 5),
    gain: 0.15,
    vary: 0.03,
    wet: true,
  }),
  ...spoken('shaken', 'Your breath shakes.', {
    takes: takes('body/shaken', 3),
    gain: 0.12,
    vary: 0.03,
  }),
  ...spoken('shaken_draw', 'Your breath shakes.', {
    takes: takes('body/shaken-draw', 3),
    gain: 0.12,
    vary: 0.03,
    wet: true,
  }),
  ...spoken('shaken_mask', 'Your breath shakes.', {
    takes: takes('body/shaken-mask', 3),
    gain: 0.16,
    vary: 0.03,
    wet: true,
  }),
  // Nobody hears it but them, so water makes it no duller.
  ...spoken('stomach', 'Your stomach growls.', {
    takes: takes('body/stomach', 5),
    gain: 0.12,
    vary: 0.05,
    wet: true,
  }),
  ...spoken('stomach_smell', 'Your stomach has smelled the food.', {
    takes: takes('body/stomach', 5),
    gain: 0.12,
    vary: 0.05,
    wet: true,
  }),
  cue('suit_shift', { takes: takes('body/shift', 8), gain: 0.09, vary: 0.06 }),
  ...spoken('suit_creak', 'The suit creaks under the weight of water.', {
    takes: takes('body/creak', 6),
    gain: 0.36,
    vary: 0.1,
  }),
  cue('suit_vent', {
    takes: takes('body/vent', 1),
    gain: 0.17,
    caption: 'The suit hisses and seals itself.',
    wet: true,
  }),

  // Their mask, on the way out of the water and back in.
  cue('mask_wipe', { takes: takes('body/mask-wipe', 2), gain: 0.2, vary: 0.05 }),
  ...spoken('mask_unlock', 'The tank lets go of your mask with a hiss.', {
    takes: takes('body/mask-unlock', 2),
    gain: 0.24,
    vary: 0.03,
  }),
  cue('mask_clips', { takes: takes('body/mask-clips', 2), gain: 0.1, vary: 0.05 }),
  cue('mask_off', { takes: takes('body/mask-off', 3), gain: 0.14, vary: 0.05 }),
  cue('mask_on', { takes: takes('body/mask-on', 2), gain: 0.14, vary: 0.05, wet: true }),
  cue('mask_lock', { takes: takes('body/mask-lock', 1), gain: 0.12, vary: 0.05, wet: true }),
  cue('way_home', { takes: ['body/way-home-1'], gain: 0.25, caption: 'Steady steps.', wet: true }),
]);

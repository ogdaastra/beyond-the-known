import { audioCueId, type AudioCueId } from '../contracts';

/** Each cue, with the uncaptioned one that repeats it. */
const both = (...names: readonly string[]): ReadonlySet<AudioCueId> =>
  new Set(names.flatMap((name) => [audioCueId(name), audioCueId(`${name}_on`)]));

/** The beat of the deep, which nothing may stand in the way of. */
export const beatCues: ReadonlySet<AudioCueId> = new Set(
  ['sounding_call', 'sounding_answer', 'sounding_echo'].map(audioCueId),
);

/** Mouths that open for the explorer alone. The world goes quiet before these, and stays quiet under them. */
export const roarCues = both(
  ...['stoop_roar', 'cleft_roar', 'warden_roar', 'latelight_scream', 'cinder_roar'],
  ...['hoop_roar', 'over_roar', 'giant_roar', 'giant_ward', 'under_groan', 'great_sigh'],
  'stranger_roar',
);

/** People, or so it seems. */
const strangerCues = [
  ...Array.from({ length: 24 }, (_, i) =>
    ['a', 'b', 'sag'].map((what) => `stranger_${String(i + 1)}_${what}`),
  ).flat(),
  ...[
    'stranger_many',
    'stranger_round',
    'stranger_pass',
    'stranger_shut',
    'stranger_inside',
    'stranger_open',
  ],
];

/** What the giants sing. While they do, everything else makes room. */
export const songCues = [
  ...['song_deep', 'song_hill', 'song_bus', 'song_hoop_1', 'song_hoop_2', 'song_hoop_3'],
  ...['song_over_1', 'song_over_2'],
] as const;

/** What the oldest of them sings by itself, and all that is heard of it after that. */
export const elderCues = [
  ...['elder_song', 'elder_far', 'elder_last', 'elder_falls', 'elder_lands', 'elder_calls'],
] as const;

/** What comes from the far side of the sea, at the one depth that lets it through. */
export const farCues = [
  ...['far_chain', 'far_bell', 'far_iron', 'far_pipes', 'far_stones', 'far_steel', 'far_breath'],
  ...['far_boil', 'far_giant', 'far_hoop', 'far_over', 'far_trill'],
] as const;

/** What her arms do on the glass of the bell, and on the rock beside it. */
const armCues = [
  ...['brooder_stops', 'brooder_lands', 'brooder_sucker', 'brooder_squeak', 'brooder_presses'],
  ...['brooder_lifts', 'brooder_takes', 'brooder_lays', 'brooder_loses', 'brooder_breathes'],
  'brooder_hearts',
] as const;

/** Whatever has to be heard, however quiet everything else is. */
export const loudCues: ReadonlySet<AudioCueId> = new Set([
  ...roarCues,
  ...both(
    ...['stoop_warn', 'stoop_rush', 'stoop_strike', 'cleft_warn', 'cleft_rush', 'cleft_strike'],
    ...['warden_knock', 'warden_rush', 'warden_strike', 'hoop_step', 'under_breath', 'under_rise'],
    ...['latelight_warn', 'latelight_rush', 'latelight_strike', 'over_shade', 'great_passes'],
    ...['cinder_warn', 'cinder_rush', 'cinder_strike', 'hunter_rush', 'shoal_rush'],
    ...['lampline_warn', 'lampline_sting'],
    ...armCues,
    ...['dark_moan', 'dark_warble', 'dark_groan', 'dark_swell', 'dark_knock'],
    ...songCues,
    ...elderCues,
    ...strangerCues,
  ),
  // The chime goes mad for something large, and a home shakes under the roar that hushed all the rest.
  ...['clanger_wild', 'pane_buzz', 'pane_buzz_on', 'ceiling_sand', 'ceiling_sand_on'].map(
    audioCueId,
  ),
  ...beatCues,
  ...farCues.map(audioCueId),
]);

/**
 * What a large body does by itself. The hush before a roar is when it is heard best, so it does not go
 * quiet with the world, but it warns nobody of anything.
 */
export const bodyCues = both('giant_heart');

/** What makes somebody jump. It can be asked to come more gently. */
export const suddenCues: ReadonlySet<AudioCueId> = new Set([
  ...roarCues,
  ...both(
    ...['stoop_rush', 'stoop_strike', 'cleft_rush', 'cleft_strike', 'warden_rush', 'warden_strike'],
    ...['latelight_rush', 'latelight_strike', 'cinder_rush', 'cinder_strike'],
    ...['hunter_rush', 'shoal_rush', 'lampline_sting', 'stranger_shut'],
  ),
  ...['thunder_near', 'trap_bite', 'trap_scream', 'wave_over'].map(audioCueId),
  ...['brooder_lands', 'brooder_takes', 'bell_strand'].map(audioCueId),
  ...['cable_parts', 'home_struck', 'home_lands'].map(audioCueId),
]);

/** What somebody has to know every time, and not only the first time that they hear it. */
export const dangerCues: ReadonlySet<AudioCueId> = new Set([
  ...suddenCues,
  ...both(
    'stoop_warn',
    'cleft_warn',
    'warden_knock',
    'latelight_warn',
    'cinder_warn',
    'lampline_warn',
  ),
  ...['clanger_wild', 'brooder_stops', 'brooder_presses', 'brooder_loses'].map(audioCueId),
]);

/** What leaves their own chest and throat. With water in their ears it booms in their head. */
export const innerCues = both(
  ...[
    'dive_in',
    'dive_in_hard',
    'dive_out',
    'dive_out_hard',
    'pant_in',
    'pant_out',
    'sigh_out',
    'swallow',
    'ear_swallow',
    'breath_recovery',
    'sounding_gasp',
    'shiver',
    'bell_breath_in',
    'bell_breath_out',
  ],
  ...[
    'hold_in',
    'hold_heave',
    'hold_out',
    'hold_gasp',
    'hold_relief',
    'awe',
    'shaken',
    'jump_hup',
    'daze',
  ],
  ...['air_empty', 'air_fight', 'air_gasp'],
  ...['whistle_rising', 'whistle_falling', 'stomach', 'stomach_smell', 'teeth', 'pulse'],
  ...['jump_hup_mask', 'awe_mask', 'shaken_mask', 'shaken_draw'],
  // Under water nothing ever stays in their ears, but whoever listens leaves their own breath behind.
  ...['dive_in', 'dive_in_hard', 'dive_out', 'dive_out_hard'],
);

/** Small voices. They know before anybody else does, and hold their breath. */
export const smallCues = both(
  ...['wick_trill', 'picker_patter', 'tagalong_hello', 'thatch_crop', 'drover_call', 'rise_murmur'],
  ...['hangback_low', 'sidler_ask', 'skate_push', 'comber_dig', 'water_hum', 'cleft_snap'],
  ...['sea_grunts', 'sea_toll', 'sea_pipes', 'sea_cracks', 'sea_drops'],
  'clearer_tug',
  ...['burble_warble', 'burble_ask', 'burble_glad', 'burble_peep'],
  ...['piggy_chirp', 'piggy_ask', 'piggy_glad', 'piggy_call', 'piggy_sad', 'egg_beat', 'egg_knock'],
  ...['trudge_go', 'trudge_steps', 'hangfire_back'],
  ...['cave_drop', 'stones_run', 'leaves_stir'],
  ...['burble_call', 'burble_shy', 'tagalong_call', 'drover_answer', 'wick_answer'],
  ...['water_answer', 'thatch_answer'],
  ...['copy_rising', 'copy_falling', 'copy_manta', 'copy_skimmer', 'copy_shutter'],
  ...['copy_cutter', 'copy_gulp'],
  ...['beat_crystal', 'beat_ore', 'beat_metal', 'beat_cave'],
);

/** Voices without a body. They are given a place only so that they come from somewhere. */
export const looseCues = both(
  ...['dark_moan', 'dark_warble', 'dark_groan', 'dark_swell', 'dark_knock'],
  ...['sea_grunts', 'sea_toll', 'sea_pipes', 'sea_cracks', 'sea_drops'],
  ...['whistle_back', 'whistle_back_low'],
  ...songCues,
  // Whoever calls is never seen.
  ...['elder_calls', 'piggy_far'],
);

/** What comes out of a mouth, and sounds of whoever it belongs to. Feet and fins have no throat. */
export const throatCues: ReadonlySet<AudioCueId> = new Set([
  ...roarCues,
  ...both(
    ...['burble_warble', 'burble_ask', 'burble_purr', 'burble_glad', 'burble_doze', 'burble_start'],
    ...['burble_peep', 'burble_call', 'burble_shy', 'tagalong_hello', 'tagalong_call'],
    ...['piggy_chirp', 'piggy_ask', 'piggy_glad', 'piggy_call', 'piggy_sad', 'piggy_start'],
    ...['piggy_purr', 'piggy_sleep', 'piggy_far'],
    ...['wick_trill', 'wick_answer', 'wick_flash', 'drover_call', 'drover_answer', 'sidler_ask'],
    ...['hangback_low', 'hangback_huff', 'thatch_close', 'thatch_answer', 'trudge_go'],
    ...['stoop_far', 'stoop_warn', 'cleft_warn', 'giant_far', 'giant_near', 'hoop_call'],
    ...['over_call', 'bulwark_snort', 'bulwark_rush', 'skirl_ask', 'skirl_alarm', 'kite_call'],
    ...['kite_panic', 'stilt_call', 'strider_start', 'ringer_note'],
  ),
]);

/** What a small one says to somebody it would like to know. It has a way of its own to say it. */
export const greetingCues = both(
  ...['burble_warble', 'burble_call', 'burble_glad', 'tagalong_hello', 'tagalong_call'],
  ...['sidler_ask', 'wick_trill', 'wick_answer', 'piggy_chirp', 'piggy_call', 'piggy_glad'],
);
/** The same, for a question. Whatever is said last goes up. */
export const askingCues = both('burble_ask', 'piggy_ask');

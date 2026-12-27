import type { AudioCueId } from '../../contracts';
import { cue, far, spoken, takes, type Recorded } from './recording';

/** What goes on for as long as somebody is in a region. It is chosen by the region, not by a hand. */
const bed = (take: string, gain: number, speed = 1): Recorded => ({
  takes: [`world/${take}-1`],
  gain,
  speed,
  loops: true,
  wet: true,
  late: true,
});

/** Under water it was dull already when it was cut. */
const deep = { wet: true, late: true } as const;

/** Sea, weather, rock and caves. */
export const worldRecordings: ReadonlyMap<AudioCueId, Recorded> = new Map<AudioCueId, Recorded>([
  // Every region has an air of its own, under the wind and the surf that all of them share.
  cue('range_hum', bed('steel-hum', 0.09)),
  cue('basin_air', bed('wind-light', 0.04, 0.82)),
  cue('shelf_water', bed('bed-shelf', 0.069)),
  cue('high_wind', bed('wind-howl', 0.041)),
  cue('trench_water', bed('bed-trench', 0.047, 0.8)),
  cue('red_wind', bed('wind-desert', 0.032)),
  cue('under_hill', bed('hall-breath', 0.025, 0.9)),
  cue('water_current', { ...bed('water-draw', 0.044, 0.9), caption: 'A low current hums.' }),

  cue('thunder_near', {
    ...{ takes: takes('world/thunder-near', 3), gain: 0.366, vary: 0.05, late: true },
    caption: 'Thunder rolls overhead.',
  }),
  cue('thunder_far', {
    ...{ takes: takes('world/thunder-far', 3), gain: 0.16, vary: 0.06, late: true },
    caption: 'Thunder mutters far off.',
  }),
  cue('thunder_below', {
    ...{ takes: takes('world/thunder-below', 2), gain: 0.34, vary: 0.08, ...deep },
    caption: 'A storm breaks far overhead.',
  }),

  // The waves of a storm, where they tip over, and one that goes over the explorer.
  ...spoken('wave_breaks', 'A wave breaks near you.', {
    ...{ takes: takes('world/sea-slap', 2), gain: 0.3, vary: 0.07, carry: 9, speed: 0.72 },
  }),
  cue('wave_over', {
    ...{ takes: takes('world/sea-burst', 1), gain: 0.46, vary: 0.05, speed: 0.78, wet: true },
    caption: 'A wave breaks over you.',
  }),

  // Things that lie far away, heard from the one depth that lets them through (far-calls.ts).
  cue('far_chain', { takes: takes('tools/anchor', 1), gain: 0.157, ...far }),
  cue('far_bell', { takes: takes('tools/ship-bell', 1), gain: 0.148, speed: 0.7, ...far }),
  cue('far_iron', { takes: takes('tools/girders', 3), gain: 0.216, speed: 0.75, ...far }),
  cue('far_pipes', { takes: takes('world/pipes', 2), gain: 0.288, ...far }),
  cue('far_stones', { takes: takes('world/toll', 4), gain: 0.47, speed: 0.7, ...far }),
  cue('far_steel', { takes: takes('world/steel-sings', 1), gain: 0.19, ...far }),
  cue('far_breath', { takes: takes('world/cave-breath', 3), gain: 0.4, ...far }),
  cue('far_boil', { takes: takes('world/boil', 1), gain: 0.213, ...far }),

  // Heard now and then in each of the seas, with nobody behind it.
  ...spoken('sea_toll', 'Stone settles on stone, and rings.', {
    ...{ takes: takes('world/toll', 4), gain: 0.229, vary: 0.06, carry: 14, speed: 0.7, ...deep },
  }),
  ...spoken('sea_pipes', 'Water breathes across something hollow.', {
    ...{ takes: takes('world/pipes', 2), gain: 0.22, vary: 0.06, carry: 14, ...deep },
  }),
  ...spoken('sea_cracks', 'The wall cracks, and gravel falls.', {
    ...{ takes: takes('world/gravel', 3), gain: 0.23, vary: 0.06, carry: 14, speed: 0.85, ...deep },
  }),
  ...spoken('sea_drops', 'A drop falls, and echoes.', {
    ...{ takes: takes('world/drops', 5), gain: 0.27, vary: 0.08, carry: 14, speed: 0.85, ...deep },
  }),
  ...spoken('basin_beat', 'A low swell comes up through the stone.', {
    ...{
      takes: takes('world/ground-swell', 1),
      gain: 0.31,
      vary: 0,
      carry: 24,
      speed: 0.3,
      ...deep,
    },
  }),
  ...spoken('cave_breath', 'The water in the cave draws a long breath.', {
    ...{ takes: takes('world/cave-breath', 3), gain: 0.38, vary: 0.05, carry: 11, late: true },
  }),
  ...spoken('crack_breath', 'Air sighs out of the rock.', {
    ...{ takes: takes('world/crack-breath', 2), gain: 0.18, vary: 0.04, carry: 9, late: true },
  }),
  // What rings by itself for a second after every beat: see `beat-answers.ts`. All of it is quiet.
  ...spoken('beat_crystal', 'A crystal rings, and nobody has touched it.', {
    ...{ takes: takes('world/beat-crystal', 5), gain: 0.15, vary: 0.01, carry: 8, wet: true },
  }),
  ...spoken('beat_ore', 'Something hard rings in the rock.', {
    ...{ takes: takes('world/beat-ore', 5), gain: 0.36, vary: 0.01, carry: 7, wet: true },
  }),
  ...spoken('beat_metal', 'Old metal clangs, with nobody near it.', {
    ...{ takes: takes('world/beat-metal', 4), gain: 0.28, vary: 0.02, carry: 10, wet: true },
  }),
  ...spoken('beat_cave', 'A cave hums.', {
    ...{ takes: takes('world/beat-cave', 3), gain: 0.55, vary: 0.02, carry: 16, wet: true },
  }),
  cue('leaves_part', { takes: takes('world/leaves-part', 4), gain: 0.21, vary: 0.1 }),

  // All round, and never the reason for anything: see `all-round.ts`.
  cue('cave_drop', { takes: takes('world/drops', 5), gain: 0.13, vary: 0.1, carry: 5, late: true }),
  cue('stones_run', {
    takes: takes('world/gravel', 3),
    gain: 0.07,
    vary: 0.1,
    carry: 8,
    late: true,
  }),
  cue('leaves_stir', { takes: takes('world/leaves-part', 4), gain: 0.11, vary: 0.12, carry: 4 }),

  // The old city, and what answers it from far below.
  cue('city_light', {
    ...{ takes: takes('world/tube-hum', 1), gain: 0.27, carry: 22, late: true },
    caption: 'A long tube hums, and stone slides open far below.',
  }),
  cue('city_vault', {
    takes: takes('world/slide', 1),
    gain: 0.25,
    carry: 22,
    speed: 0.8,
    late: true,
  }),
  ...spoken('city_beat', 'The ground rings, once.', {
    ...{
      takes: takes('world/ground-bell', 2),
      gain: 0.31,
      vary: 0,
      carry: 60,
      speed: 0.28,
      ...deep,
    },
  }),
  ...spoken('city_reeds', 'Reeds hold a soft chord in the wind.', {
    ...{ takes: takes('world/steel-sings', 1), gain: 0.22, vary: 0.03, carry: 9, speed: 1.6 },
    late: true,
  }),
  cue('late_answer', {
    ...{
      takes: takes('world/glass-bell', 2),
      gain: 0.4,
      vary: 0.01,
      carry: 16,
      speed: 0.46,
      ...deep,
    },
    caption: 'The beat again, thinner, from close by.',
  }),

  // The rooms under the trench.
  cue('sounding_slide', {
    ...{ takes: takes('world/slide', 2), gain: 0.34, vary: 0.06, carry: 14, ...deep },
  }),
  cue('sounding_creak', {
    ...{ takes: takes('world/creak', 4), gain: 0.24, vary: 0.08, carry: 18, speed: 0.62, ...deep },
  }),
  cue('sounding_pops', {
    ...{ takes: takes('world/pops', 3), gain: 0.52, vary: 0.1, carry: 9, ...deep },
  }),
  cue('sounding_crack', {
    ...{ takes: takes('world/rock-crack', 3), gain: 0.19, vary: 0.08, carry: 16, ...deep },
  }),
  cue('sounding_settle', { takes: takes('world/settle', 1), gain: 0.12, carry: 30, ...deep }),
  cue('sounding_draught', {
    ...{ takes: takes('world/draught', 1), gain: 0.17, carry: 24, wet: true },
    caption: 'A long, deep breath, drawn downwards.',
  }),
  cue('sounding_lift', {
    ...{ takes: takes('world/lift', 1), gain: 0.45, vary: 0.05, wet: true },
    caption: 'Warm water, climbing.',
  }),
  cue('sounding_boil_warn', {
    ...{ takes: takes('world/boil-warn', 1), gain: 0.12, carry: 30, wet: true },
    caption: 'A chimney rumbles, louder and faster.',
  }),
  cue('sounding_boil', {
    ...{ takes: takes('world/boil', 1), gain: 0.21, carry: 34, wet: true },
    caption: 'The chimney boils over.',
  }),
  cue('sounding_scald', {
    ...{ takes: takes('world/scald', 2), gain: 0.159, vary: 0.06, wet: true },
    caption: 'Boiling water hits the suit.',
  }),
  cue('sounding_sand', {
    ...{ takes: takes('world/sand-pour', 2), gain: 0.61, vary: 0.08, wet: true },
    caption: 'Sand pours over the helmet.',
  }),
]);

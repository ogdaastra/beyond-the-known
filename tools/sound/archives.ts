import type { Source } from './source';

type Origin = Omit<Source, 'cuts'>;

const SANCTUARY =
  'https://storage.googleapis.com/noaa-passive-bioacoustic/sanctsound/products/sound_clips/';

/**
 * Whales, seals and fish, heard through microphones on the bed of American marine sanctuaries. The
 * name says where, on which visit, who is calling and when: `HI01_01_humpbackwhalesong_2019...`.
 */
export function sanctuary(clip: string): Origin {
  const [site = '', visit = ''] = clip.toLowerCase().split('_');
  return {
    page: 'https://catalog.data.gov/dataset/sanctsound-raw-passive-acoustic-data',
    file: `${SANCTUARY}${site}/sanctsound_${site}_${visit}_sound_clips/data/SanctSound_${clip}.wav`,
    author: 'NOAA Office of National Marine Sanctuaries and U.S. Navy',
    licence: 'CC0',
  };
}

/** The computer and the folder that each tape is kept on. The front door sends every file here. */
const TAPES = {
  GOLD_TAPE_12_Animals: 'ia600700.us.archive.org/9',
  GOLD_TAPE_24_Body_Falls: 'ia601503.us.archive.org/30',
  GOLD_TAPE_39_Miscellaneous: 'ia601600.us.archive.org/10',
  GOLD_TAPE_53_54_Water: 'ia601604.us.archive.org/22',
  Red_Library_Animals_Dogs: 'ia600409.us.archive.org/4',
  Red_Library_Animals_Farm: 'ia601602.us.archive.org/33',
  Red_Library_Animals_Misc: 'ia601508.us.archive.org/6',
  Red_Library_Creaks: 'ia601609.us.archive.org/22',
  Red_Library_Tools: 'ia601605.us.archive.org/2',
  Red_Library_Water_1: 'ia601600.us.archive.org/12',
  Red_Library_Water_2: 'ia600800.us.archive.org/16',
  SSE_Library_ANIMALS: 'ia601607.us.archive.org/24',
  SSE_Library_BIRDS: 'ia601600.us.archive.org/7',
  SSE_Library_CREATURES: 'ia601607.us.archive.org/15',
  SSE_Library_DIRT_SAND: 'ia601603.us.archive.org/26',
  SSE_Library_HUMAN: 'ia601900.us.archive.org/5',
  SSE_Library_ROCKS: 'ia600806.us.archive.org/8',
  SSE_Library_WATER: 'ia601604.us.archive.org/4',
} as const;

/** The tapes that film students at the University of Southern California saved from the bin. */
export const tape = (item: keyof typeof TAPES, name: string): Origin => ({
  page: `https://archive.org/details/${item}`,
  file: `https://${TAPES[item]}/items/${item}/${name.split('/').map(encodeURIComponent).join('/')}.flac`,
  author: 'USC School of Cinematic Arts',
  licence: 'CC0',
});

/** Whiskey, asleep on somebody who had a telephone in the other hand. */
export const whiskey: Origin = {
  page: 'https://archive.org/details/purrs_202003',
  file: 'https://dn601704.us.archive.org/0/items/purrs_202003/Purrs.m4a',
  author: 'Jonathan I. Ezor',
  licence: 'Public domain',
};

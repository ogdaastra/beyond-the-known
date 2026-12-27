/** The notes that a player was recorded on, by their number on a keyboard: 60 is the C in the middle. */
export interface Player {
  /** The files are `music/<name>-1`, `music/<name>-2` and so on, one for each note, from low to high. */
  readonly name: string;
  readonly notes: readonly number[];
  /** Takes of each note, so that the same one is not heard twice in a row. */
  readonly takes?: number;
  /** It goes on for as long as it is wanted. Without this it is struck, and dies away. */
  readonly holds?: true;
}

/** Everybody who plays the music. `tools/sound/music.ts` cuts and tunes them. */
export const players = {
  basses: { name: 'basses', notes: [28, 31, 34, 38, 42, 45], holds: true },
  cellos: { name: 'cellos', notes: [36, 40, 43, 47, 50, 53, 57, 60], holds: true },
  violas: { name: 'violas', notes: [62, 65, 69], holds: true },
  violins: { name: 'violins', notes: [72, 76, 79, 83, 86], holds: true },
  /** Alone. */
  fiddle: { name: 'fiddle', notes: [55, 60, 64, 67, 72, 76, 79, 84, 88, 91], holds: true },
  flute: { name: 'flute', notes: [69, 72, 76, 81, 84, 88], holds: true },
  /** A church organ, on its softest pipes. */
  organ: { name: 'organ', notes: [57, 60, 63, 66, 69, 72, 75, 78, 81], holds: true },
  /** Struck chimes with a rubbed wine glass ringing on in them. */
  glass: {
    name: 'glass',
    notes: [40, 44, 48, 52, 55, 60, 64, 68, 72, 76, 80, 84, 88, 92, 96, 100, 104],
  },
  /** Bows that shake, for fear. */
  shaking: { name: 'shaking', notes: [69, 72, 76, 79, 83, 86], holds: true },
  /** Bows that bounce off the string. */
  bassbow: { name: 'bassbow', notes: [28, 31, 34, 38], takes: 2 },
  cellobow: { name: 'cellobow', notes: [36, 40, 43, 47, 50, 53, 57], takes: 2 },
  tubas: { name: 'tubas', notes: [34, 39, 41] },
  trombones: { name: 'trombones', notes: [46, 50, 53] },
  horns: { name: 'horns', notes: [50, 53, 57, 60] },
  /** A bass drum. These are not notes, but how hard it is struck: softly, well, and with all they have. */
  drum: { name: 'drum', notes: [0, 1, 2] },
  /** A drum as large as a table, struck with sticks, and with the flat of the hand. */
  sticks: { name: 'sticks', notes: [0, 1, 2] },
  palms: { name: 'palms', notes: [0, 1] },
} as const satisfies Readonly<Record<string, Player>>;

/** Seconds of a held note before the stretch that goes round, and after it, where nothing is played. */
export const LEAD = 1.3;
export const SPARE = 0.1;

export const hertzOf = (note: number): number => 440 * 2 ** ((note - 69) / 12);

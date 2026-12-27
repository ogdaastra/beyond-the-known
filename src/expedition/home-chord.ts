/** Hertz of the notes that a home can hum: G, A, B, D and E, the ones that the music and the Clanger have. */
const hertz = {
  ...{ E2: 82.41, G2: 98, A2: 110, B2: 123.47, D3: 146.83, E3: 164.81 },
  ...{ G3: 196, A3: 220, B3: 246.94, D4: 293.66 },
} as const;
type Name = keyof typeof hertz;

/**
 * One chord for each number of rooms, and round again after the last. Each shares most of its notes
 * with the one before, so that a home which grows still sounds like the same home.
 */
const chords: readonly (readonly Name[])[] = [
  ['G2', 'D3', 'B3'],
  ['G2', 'E3', 'B3'],
  ['E2', 'B2', 'G3', 'D4'],
  ['A2', 'E3', 'G3', 'D4'],
  ['G2', 'D3', 'A3', 'B3'],
  ['E2', 'B2', 'G3', 'A3'],
  ['A2', 'E3', 'A3', 'D4'],
  ['B2', 'E3', 'G3', 'D4'],
  ['G2', 'D3', 'E3', 'B3'],
  ['D3', 'G3', 'B3'],
  ['E2', 'B2', 'D3', 'G3'],
  ['A2', 'D3', 'G3', 'B3'],
];
/** How far along the list the next home of the same player begins. */
const APART = 5;
/** The deepest and the highest that a machine is ever tuned to, in hertz. */
const [LOW, HIGH] = [55, 1400];
/** Rooms hum no higher than this, and what stands in them hums in the octave over `MIDDLE`. */
const TOP = 250;
const MIDDLE = 190;

export interface Chord {
  /** What the rooms hum, one each, the lowest first. */
  readonly rooms: readonly number[];
  /** What the small machines in them hum, one each. */
  readonly works: readonly number[];
  /** The same notes in every octave, for a machine that has a pitch of its own. */
  readonly all: readonly number[];
}

const octaves = (note: number): number[] => {
  const found: number[] = [];
  for (let at = note / 8; at < HIGH; at *= 2) if (at > LOW) found.push(at);
  return found;
};

const known = chords.map((names): Chord => {
  const notes = names.map((name) => hertz[name]);
  const all = [...new Set(notes.flatMap(octaves).map((note) => Math.round(note * 10) / 10))];
  all.sort((a, b) => a - b);
  return {
    rooms: notes.filter((note) => note < TOP),
    // The highest first: a room by itself has the low end already.
    works: all.filter((note) => note > MIDDLE && note < 2 * MIDDLE).reverse(),
    all,
  };
});

/** What a home with so many rooms hums. It is the same whenever it has that many. */
export function chordOf(home: number, rooms: number): Chord {
  const chord = known[((home - 1) * APART + Math.max(1, rooms) - 1) % known.length];
  if (!chord) throw new Error(`No chord for ${String(rooms)} rooms`);
  return chord;
}

import { CALL_NOTES } from './call-notes';

/** Hertz of the lowest note that the deep calls. Its others are twice, three and four times that. */
export const ROOT = 82.41;
/** Seconds between two calls of the deep, and between two of the notes in one. */
export const BAR = 12;
const PULSE = CALL_NOTES[1] - CALL_NOTES[0];
/** So many notes fit between one call and the next. */
export const PULSES = 11;
/** Seconds of drawing breath at the start of each recording, before the first note is there. */
export const LEAD = 0.8;

/** Seconds after a call began at which its nth note falls due. It goes on into the next call. */
export const due = (pulse: number): number =>
  BAR * Math.floor(pulse / PULSES) + CALL_NOTES[0] + PULSE * (pulse % PULSES);

/** Whole numbers over the root, as everything down there is. */
const [E, FIS, G, A, B, C, D] = [1, 10 / 9, 6 / 5, 4 / 3, 3 / 2, 8 / 5, 16 / 9].map(
  (over) => over * ROOT,
) as [number, number, number, number, number, number, number];

export type Singer = 'hill' | 'bus' | 'hoop_1' | 'hoop_2' | 'hoop_3' | 'over_1' | 'over_2';

export interface Phrase {
  /** The pulse that each note falls on, and its hertz. */
  readonly notes: readonly (readonly [pulse: number, hertz: number])[];
  /** The calls of the deep after which it is sung, when they all do. The first of all is nobody's. */
  readonly joins: number;
}

/**
 * What each of the giants sings, and always has. Every phrase is whole by itself. They fit into each
 * other because all of them were made to stand on the same four notes, which come from below.
 *
 * There were three that flew. In the last chord nobody sings the third.
 */
export const phrases: Readonly<Record<Singer, Phrase>> = {
  hill: {
    joins: 1,
    notes: [
      [1, 2 * G],
      [4, 2 * E],
    ],
  },
  hoop_1: {
    joins: 2,
    notes: [
      [1, 2 * B],
      [3, 2 * G],
    ],
  },
  hoop_2: {
    joins: 3,
    notes: [
      [4, 4 * E],
      [6, 2 * C],
    ],
  },
  bus: {
    joins: 3,
    notes: [
      [4, C],
      [7, A],
      [9, D],
      [11, 2 * E],
    ],
  },
  hoop_3: {
    joins: 4,
    notes: [
      [8, 2 * A],
      [10, 2 * FIS],
    ],
  },
  over_1: {
    joins: 5,
    notes: [
      [7, 4 * E],
      [9, 4 * A],
      [11, 4 * B],
    ],
  },
  over_2: {
    joins: 6,
    notes: [
      [6, 4 * B],
      [9, 4 * D],
      [11, 8 * E],
    ],
  },
};
/** The last call after which anybody sings. The one after that is alone again. */
export const LAST = 6;

/** Seconds from a call to the start of a recording of what comes after it. */
export const enters = (singer: Singer): number => due(phrases[singer].notes[0]?.[0] ?? 0) - LEAD;

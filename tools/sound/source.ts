import type { Water } from '../../src/audio/gullet';

/** One stretch of a recording, or several takes of the same thing, that the game plays. */
export interface Cut {
  /** What it is, without its number: `stone` in `body` becomes `body/stone-1`, `body/stone-2`... */
  readonly name: string;
  /** From and to, in seconds of the source. One file each. */
  readonly at: readonly (readonly [from: number, to: number])[];
  /** Hertz. Nothing below the first, such as wind on the microphone, and nothing above the second. */
  readonly above?: number;
  readonly below?: number;
  /** A stretch with nothing in it but the hiss of the tape, in seconds, to take that hiss away. */
  readonly hiss?: readonly [from: number, to: number];
  /** It is an old record. Mends every tick of its needle, and does not touch what is under them. */
  readonly ticks?: true;
  /** Seconds to come in and to go out. */
  readonly fade?: readonly [number, number];
  /** Seconds that the end runs into the start, for something that goes on. */
  readonly loop?: number;
  /** Hertz of the one note to keep, as loud at the end as at the start. For ears that ring. */
  readonly tone?: number;
  /** Which microphone of two to take. Without it both are mixed, which blurs what only one is close to. */
  readonly side?: 0 | 1;
  /**
   * From 0 to 1, where 1 is the loudest a tape can hold. A single hit above this, such as one leaf
   * beside the microphone, is turned down for as long as it lasts, or a loop would be known by it.
   */
  readonly hits?: number;
  /** Seconds. Puts all of `at` into one file, equally loud, each at the start of so long a stretch. */
  readonly slot?: number;
  /** Only for something all round, such as rain. It takes twice the room. */
  readonly stereo?: true;
}

/** A recording that somebody made and gave away, and what is cut from it. */
export interface Source {
  /** The page that says who made it and that it is free. */
  readonly page: string;
  /** Where to download it, or where orlando put it. */
  readonly file: string;
  readonly author: string;
  readonly licence: 'CC0' | 'Public domain';
  readonly cuts: readonly Cut[];
}

/**
 * A reel of the film school of the University of Southern California, which gave its sound library
 * away. `folder` is the server and the folder that archive.org/metadata names for the item.
 */
export const usc = (folder: string, name: string, cuts: readonly Cut[]): Source => ({
  page: `https://archive.org/details/${folder.split('/').pop() ?? ''}`,
  file: `https://${folder}/${name.split('/').map(encodeURIComponent).join('/')}.flac`,
  author: 'USC Cinema sound archive',
  licence: 'CC0',
  cuts,
});

/**
 * From the library that Nicholas A. Judy recorded and gave away under the name The Designer's Choice.
 * `folder` is the server and the folder, as above, and `name` goes without the author at its end.
 */
export const judy = (folder: string, name: string, cuts: readonly Cut[]): Source => ({
  page: `https://archive.org/details/${folder.split('/').pop() ?? ''}`,
  file: `https://${folder}/${`${name}_Nicholas Judy_TDC`.split('/').map(encodeURIComponent).join('/')}.wav`,
  author: 'Nicholas A. Judy',
  licence: 'CC0',
  cuts,
});

/** What an animal that holds a note has to be slowed down to, all the way through, to sing others. */
export interface Tune {
  /** Hertz of the note that it holds in the recording, more or less. */
  readonly own: number;
  /** Seconds from the first note, and hertz. It slides from each to the next. */
  readonly notes: readonly (readonly [after: number, hertz: number])[];
  /** How much of its own wavering is left, from 0 to 1. Without any it would be a machine. */
  readonly sway?: number;
  /** How far it is kept from growing faint as it runs out of breath, from 0 to 1. */
  readonly even?: number;
  /** Seconds that it sounds for at the most. The tape may be longer. */
  readonly long?: number;
}

/** One recording among the several that make up a voice. */
export interface Layer extends Pick<Cut, 'above' | 'below' | 'hiss' | 'fade'> {
  readonly from: Omit<Source, 'cuts'>;
  /** From and to, in seconds of the source. */
  readonly at: readonly [from: number, to: number];
  /** Seconds into the voice at which it comes in. */
  readonly after?: number;
  /** How fast it goes: half is an octave lower and twice as long. Two of them are a slide. */
  readonly speed?: number | readonly [first: number, last: number];
  /** In place of `speed`: notes to hold, each until the next, and `after` is when the first is there. */
  readonly sung?: Tune;
  /** How loud it is beside the others. All of them are equally loud to begin with. */
  readonly level?: number;
}

/**
 * The voice of an animal that no microphone has ever been near. It is put together from animals that
 * have been recorded, slowed down and laid over each other, as it is done for films.
 */
export interface Blend {
  /** What it is, without its number, as in a `Cut`. */
  readonly name: string;
  /** One file each. */
  readonly takes: readonly (readonly Layer[])[];
  /** The room or the water that it is heard in, for something far away or very large. */
  readonly water?: Water;
  /** Hertz under which a small speaker plays nothing, and how much of what is there to keep. */
  readonly small?: readonly [hertz: number, keep: number, press?: number];
  /** For a hum that goes on: seconds that its end runs into its start, and the hertz of its note. */
  readonly round?: readonly [seconds: number, hertz: number];
}

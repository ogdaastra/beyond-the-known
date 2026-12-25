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
  /** Seconds to come in and to go out. */
  readonly fade?: readonly [number, number];
  /** Seconds that the end runs into the start, for something that goes on. */
  readonly loop?: number;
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

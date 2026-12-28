import type { Vec3 } from './math';

/** A piece of music that the player brought along themselves. */
export interface Song {
  readonly id: string;
  readonly name: string;
  /** How long it goes on for, or 0 if the file does not say. */
  readonly seconds: number;
  /** What it is multiplied by to be as loud as the tapes of the crew. */
  readonly level: number;
}

/** The songs of the player, which never leave this browser. They are in no save. */
export interface SongStore {
  /** In the order they were added. */
  list(): Promise<Song[]>;
  sound(id: string): Promise<Blob | undefined>;
  add(song: Song, sound: Blob): Promise<void>;
  remove(id: string): Promise<void>;
}

/** How a song came to its end: by itself, because it could not be played, or cut off. */
export type SongEnd = 'ended' | 'failed' | 'stopped';

/** The machine at home that plays them. */
export interface SongSpeaker {
  /** Null for a file that this browser cannot play. */
  measure(file: Blob): Promise<Pick<Song, 'seconds' | 'level'> | null>;
  /** `at` is where the machine stands. Once it says null, the machine is gone or has no power. */
  play(song: Song, sound: Blob, at: () => Vec3 | null, over: (how: SongEnd) => void): void;
  stop(): void;
}

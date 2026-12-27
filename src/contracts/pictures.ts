import type { Vec3 } from './math';

/**
 * Pictures that were taken, by their names. They lie beside the saves and not in them: every save is
 * read and checked as a whole, and a picture is as large as all the rest of it. What was heard with them
 * is kept in the same way.
 */
export interface PictureStore {
  read(name: string): Promise<Blob | undefined>;
  write(name: string, picture: Blob): Promise<void>;
  names(): Promise<string[]>;
  remove(names: readonly string[]): Promise<void>;
}

/** A photo on a wall that somebody stands before. */
export interface NearPhoto {
  readonly name: string;
  readonly sound: () => Promise<Blob | null>;
  /** Where it is from their eyes, in the directions of the world. */
  readonly from: Vec3;
  /** How close they are, from 0 for too far to hear it to 1. */
  readonly near: number;
}

/**
 * Pictures that were taken, by their names. They lie beside the saves and not in them: every save is
 * read and checked as a whole, and a picture is as large as all the rest of it.
 */
export interface PictureStore {
  read(name: string): Promise<Blob | undefined>;
  write(name: string, picture: Blob): Promise<void>;
  names(): Promise<string[]>;
  remove(names: readonly string[]): Promise<void>;
}

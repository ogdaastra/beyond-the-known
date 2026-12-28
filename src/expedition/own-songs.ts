import type { Song, SongSpeaker, SongStore, Vec3 } from '../contracts';

const KNOWN = /\.(mp3|m4a|aac|flac|ogg|oga|opus|wav|webm)$/i;
/** For the window in which the files are chosen. */
export const SONG_FILES = 'audio/*,.mp3,.m4a,.aac,.flac,.ogg,.oga,.opus,.wav';

/** What a file is called, without what only a computer wants to know. */
export function titleOf(file: string): string {
  const bare = file.replace(/\.[a-z0-9]{2,4}$/i, '');
  const title = bare
    .replace(/_/g, ' ')
    // The number of the track, as "03 - " or "03. ". "99 Luftballons" keeps its own.
    .replace(/^\d{1,3}(\.\s*|\s+-\s+)(?=\S)/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return title || file;
}

/** What came of the files that somebody brought. */
export interface Brought {
  readonly added: readonly Song[];
  /** Names of those that this browser cannot play. */
  readonly refused: readonly string[];
  /** There was no room left for one of them. */
  readonly full: boolean;
}

/** The player's own songs, and which of them is on. Holds nothing of how they sound. */
export class OwnSongs {
  songs: readonly Song[] = [];
  /** The one that is on now. */
  playing: Song | null = null;
  /** The last one could not be played. */
  failed: Song | null = null;
  /** Goes up whenever anything here is different, for whoever shows it. */
  version = 0;
  private at: () => Vec3 | null = () => null;
  /** Counts what was asked for, so that a song that was overtaken while it was read is never heard. */
  private asked = 0;
  private listed: Promise<void> | null = null;
  private adding: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly store: SongStore,
    private readonly speaker: SongSpeaker,
  ) {}

  /** Reads the list the first time that anybody wants to see it. */
  load(): Promise<void> {
    this.listed ??= this.store.list().then(
      (songs) => {
        this.songs = songs;
        this.version++;
      },
      () => {
        // Without any storage there is nothing to show, and it may be there the next time.
        this.listed = null;
      },
    );
    return this.listed;
  }

  /** One after the other, because each of them is measured as a whole. */
  add(files: readonly File[]): Promise<Brought> {
    const work = this.adding.then(() => this.bring(files));
    this.adding = work.catch(() => undefined);
    return work;
  }

  private async bring(files: readonly File[]): Promise<Brought> {
    await this.load();
    const [added, refused]: [Song[], string[]] = [[], []];
    for (const file of files) {
      const music = file.type.startsWith('audio/') || KNOWN.test(file.name);
      const measured = music ? await this.speaker.measure(file) : null;
      if (!measured) {
        refused.push(file.name);
        continue;
      }
      // The same file a second time is the same song.
      const id = `${String(file.size)}-${file.name}`;
      const song: Song = { id, name: titleOf(file.name), ...measured };
      if (!this.songs.some((one) => one.id === id)) {
        try {
          await this.store.add(song, file);
        } catch {
          return { added, refused, full: true };
        }
        this.songs = [...this.songs, song];
        this.version++;
      }
      added.push(song);
    }
    return { added, refused, full: false };
  }

  /** `at` is where the machine stands, for as long as it can play. */
  async play(song: Song, at: () => Vec3 | null): Promise<void> {
    this.at = at;
    const turn = ++this.asked;
    this.show(song);
    const sound = await this.store.sound(song.id).catch(() => undefined);
    if (turn !== this.asked) return;
    if (!sound) {
      this.fail(song);
      return;
    }
    this.speaker.play(song, sound, at, (how) => {
      if (turn !== this.asked) return;
      if (how === 'ended') void this.next();
      else if (how === 'failed') this.fail(song);
      else this.show(null);
    });
  }

  /** The one after it, and after the last one the first. */
  async next(): Promise<void> {
    const { songs, playing } = this;
    const last = songs.findIndex(({ id }) => id === playing?.id);
    const song = songs[(last + 1) % songs.length];
    if (song) await this.play(song, this.at);
    else this.stop();
  }

  stop(): void {
    this.asked++;
    this.speaker.stop();
    this.show(null);
  }

  /** Only the copy in here. The file it came from is not touched. */
  async remove(song: Song): Promise<void> {
    if (this.playing?.id === song.id) this.stop();
    await this.store.remove(song.id);
    this.songs = this.songs.filter(({ id }) => id !== song.id);
    this.version++;
  }

  private show(song: Song | null): void {
    this.playing = song;
    this.failed = null;
    this.version++;
  }
  private fail(song: Song): void {
    this.show(null);
    this.failed = song;
  }
}

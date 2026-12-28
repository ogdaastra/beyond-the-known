import type { Song, SongStore } from '../contracts';

interface Entry {
  readonly song: Song;
  readonly added: number;
}

/**
 * A database of its own, on this computer only. What there is to say about a song lies apart from its
 * sound, so that the list can be read without all of the music.
 */
export class IndexedSongs implements SongStore {
  constructor(private readonly name = 'beyond-the-known-songs') {}

  private async run<T>(
    mode: IDBTransactionMode,
    work: (songs: IDBObjectStore, sounds: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.name, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('songs');
        request.result.createObjectStore('sounds');
      };
      request.onerror = () => {
        reject(request.error ?? new Error('Storage unavailable'));
      };
      request.onsuccess = () => {
        resolve(request.result);
      };
    });
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(['songs', 'sounds'], mode);
        const request = work(tx.objectStore('songs'), tx.objectStore('sounds'));
        tx.oncomplete = () => {
          resolve(request.result);
        };
        tx.onabort = () => {
          reject(tx.error ?? new Error('Song not kept'));
        };
      });
    } finally {
      db.close();
    }
  }

  async list(): Promise<Song[]> {
    const all = await this.run('readonly', (songs) => songs.getAll() as IDBRequest<Entry[]>);
    return all.sort((a, b) => a.added - b.added).map(({ song }) => song);
  }
  sound(id: string): Promise<Blob | undefined> {
    return this.run('readonly', (_, sounds) => sounds.get(id) as IDBRequest<Blob | undefined>);
  }
  /** Both or neither of them, if there is no room left. */
  async add(song: Song, sound: Blob): Promise<void> {
    // The browser may clear out a site that never asked. Whoever says no still has their music for now.
    void navigator.storage.persist().catch(() => false);
    await this.run('readwrite', (songs, sounds) => {
      sounds.put(sound, song.id);
      return songs.put({ song, added: Date.now() } satisfies Entry, song.id);
    });
  }
  async remove(id: string): Promise<void> {
    await this.run('readwrite', (songs, sounds) => {
      sounds.delete(id);
      return songs.delete(id);
    });
  }
}

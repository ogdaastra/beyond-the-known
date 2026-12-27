import { z } from 'zod';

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

/** For tests, and for a browser that gives no storage. They last until the page is closed. */
export class MemoryPictures implements PictureStore {
  private readonly held = new Map<string, Blob>();
  read(name: string): Promise<Blob | undefined> {
    return Promise.resolve(this.held.get(name));
  }
  write(name: string, picture: Blob): Promise<void> {
    this.held.set(name, picture);
    return Promise.resolve();
  }
  names(): Promise<string[]> {
    return Promise.resolve([...this.held.keys()]);
  }
  remove(names: readonly string[]): Promise<void> {
    for (const name of names) this.held.delete(name);
    return Promise.resolve();
  }
}

/** A database of its own, so that an older build of the game never meets one it cannot open. */
export class IndexedPictures implements PictureStore {
  constructor(private readonly name = 'beyond-the-known-pictures') {}

  private async run<T>(
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => IDBRequest<T> | null,
  ): Promise<T | undefined> {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('pictures');
      request.onerror = () => {
        reject(request.error ?? new Error('Storage unavailable'));
      };
      request.onsuccess = () => {
        resolve(request.result);
      };
    });
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('pictures', mode);
        const request = work(tx.objectStore('pictures'));
        tx.oncomplete = () => {
          resolve(request?.result);
        };
        tx.onabort = () => {
          reject(tx.error ?? new Error('Picture not kept'));
        };
      });
    } finally {
      db.close();
    }
  }
  read(name: string): Promise<Blob | undefined> {
    return this.run('readonly', (store) => store.get(name) as IDBRequest<Blob | undefined>);
  }
  async write(name: string, picture: Blob): Promise<void> {
    await this.run('readwrite', (store) => store.put(picture, name));
  }
  async names(): Promise<string[]> {
    return ((await this.run('readonly', (store) => store.getAllKeys())) ?? []).map(String);
  }
  async remove(names: readonly string[]): Promise<void> {
    if (!names.length) return;
    await this.run('readwrite', (store) => {
      for (const name of names) store.delete(name);
      return null;
    });
  }
}

/** Letters and digits: when it was taken, and something that no other one has. */
export const pictureName = (now = Date.now(), chance = Math.random()): string =>
  `${now.toString(36)}-${Math.floor(chance * 36 ** 6)
    .toString(36)
    .padStart(6, '0')}`;
/** When a picture was taken, by its name. */
const takenAt = (name: string): number => parseInt(name.split('-')[0] ?? '', 36) || 0;

const rollSchema = z.object({
  sections: z.object({
    photos: z.object({ data: z.object({ photos: z.array(z.object({ picture: z.string() })) }) }),
  }),
});
/** The pictures that a save speaks of. */
function namesIn(save: unknown): string[] {
  const found = rollSchema.safeParse(save);
  return found.success
    ? found.data.sections.photos.data.photos.map(({ picture }) => picture)
    : [];
}

/** A picture may be in no save for this long: it was only just taken, or is on its way there. */
const FRESH = 6 * 3600 * 1000;

/**
 * Throw away what no save speaks of any more. Never done when a print is thrown away, because the
 * save from before that may still be loaded, and a copy of a save shares its pictures.
 */
export async function sweepPictures(
  store: PictureStore,
  saves: readonly string[],
  now = Date.now(),
): Promise<number> {
  const kept = new Set(saves.flatMap((json) => namesIn(JSON.parse(json))));
  const old = (await store.names()).filter(
    (name) => !kept.has(name) && now - takenAt(name) > FRESH,
  );
  await store.remove(old);
  return old.length;
}

const asText = (picture: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(reader.result as string);
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('Picture not readable'));
    };
    reader.readAsDataURL(picture);
  });
/** Nothing larger than this is a picture of ours, and nothing else than an image is. */
const MOST = 600_000;
const image = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/;

/** A save for a file, with its pictures in it. */
export async function packPictures(store: PictureStore, json: string): Promise<string> {
  const save = JSON.parse(json) as object;
  const pictures: Record<string, string> = {};
  for (const name of namesIn(save)) {
    const picture = await store.read(name).catch(() => undefined);
    if (picture) pictures[name] = await asText(picture);
  }
  return Object.keys(pictures).length ? JSON.stringify({ ...save, pictures }) : json;
}

/** Take the pictures out of a save from a file. Gives back the save without them. */
export async function unpackPictures(store: PictureStore, data: object): Promise<object> {
  if (!('pictures' in data)) return data;
  const { pictures, ...save } = data;
  const wanted = new Set(namesIn(save));
  const given = z.record(z.string(), z.string().max(MOST)).safeParse(pictures);
  for (const [name, text] of Object.entries(given.success ? given.data : {})) {
    const [, type, bytes] = image.exec(text) ?? [];
    if (!type || !bytes || !wanted.has(name)) continue;
    const raw = Uint8Array.from(atob(bytes), (letter) => letter.charCodeAt(0));
    await store.write(name, new Blob([raw], { type }));
  }
  return save;
}

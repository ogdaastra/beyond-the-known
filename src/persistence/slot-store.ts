import type { SaveSlotId } from '../contracts';

export interface SlotStore {
  read(slot: SaveSlotId): Promise<string | undefined>;
  all(): Promise<string[]>;
  remove(slot: SaveSlotId, previous: string | undefined): Promise<void>;
  write(slot: SaveSlotId, json: string, previous: string | undefined): Promise<void>;
}

export function checkRevision(current: unknown, previous: string | undefined): void {
  if (current !== previous) throw new Error('Save changed in another tab. Reload before saving.');
}

/** Keep connections short-lived so an open game never blocks a database upgrade. */
export class IndexedDBStore implements SlotStore {
  constructor(private readonly name = 'beyond-the-known') {}

  private async run<T>(
    mode: IDBTransactionMode,
    start: (store: IDBObjectStore) => IDBRequest<T>,
    afterRead?: (value: T, store: IDBObjectStore) => void,
  ): Promise<T> {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.name, 1);
      let blocked = false;
      request.onupgradeneeded = () => request.result.createObjectStore('slots');
      request.onerror = () => {
        reject(request.error ?? new Error('Storage unavailable'));
      };
      request.onblocked = () => {
        blocked = true;
        reject(new Error('Close other game tabs and retry.'));
      };
      request.onsuccess = () => {
        if (blocked) request.result.close();
        else resolve(request.result);
      };
    });
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction('slots', mode);
        const store = tx.objectStore('slots');
        const request = start(store);
        let failure: Error | undefined;
        request.onsuccess = () => {
          try {
            afterRead?.(request.result, store);
          } catch (error) {
            failure = error instanceof Error ? error : new Error(String(error));
            tx.abort();
          }
        };
        // A successful request may still roll back (quota, disk failure).
        tx.oncomplete = () => {
          resolve(request.result);
        };
        tx.onabort = () => {
          reject(failure ?? tx.error ?? new Error('Save transaction aborted'));
        };
      });
    } finally {
      db.close();
    }
  }

  read(slot: SaveSlotId): Promise<string | undefined> {
    return this.run('readonly', (store) => store.get(slot));
  }

  all(): Promise<string[]> {
    return this.run<string[]>('readonly', (store) => store.getAll() as IDBRequest<string[]>);
  }

  async remove(slot: SaveSlotId, previous: string | undefined): Promise<void> {
    await this.run<unknown>(
      'readwrite',
      (store) => store.get(slot),
      (current, store) => {
        checkRevision(current, previous);
        store.delete(slot);
      },
    );
  }

  async write(slot: SaveSlotId, json: string, previous: string | undefined): Promise<void> {
    await this.run<unknown>(
      'readwrite',
      (store) => store.get(slot),
      (current, store) => {
        checkRevision(current, previous);
        store.put(json, slot);
      },
    );
  }
}

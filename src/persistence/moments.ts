import type { Moment, SaveSlotId } from '../contracts';

/**
 * Where a moment is kept: the slot, when that game was begun, its play time in seconds, and for the
 * one that a rewind left behind the play time it went back to, or -1 for all the others.
 */
export type MomentKey = readonly [slot: SaveSlotId, born: string, seconds: number, since: number];
const ORDINARY = -1;

export interface MomentStore {
  keys(slot: SaveSlotId): Promise<MomentKey[]>;
  read(key: MomentKey): Promise<string | undefined>;
  /** All of it or nothing. */
  change(put: readonly [MomentKey, string][], gone: readonly MomentKey[]): Promise<void>;
}

/** How far back the menu offers to go, in seconds of play. */
const STEPS = [60, 180, 600];
/** Nothing older than this is kept. It leaves the furthest step something to find. */
const OLDEST = 720;

/** The further back, the fewer there are. Each length is a multiple of the one before. */
const apart = (age: number) => (age <= 90 ? 1 : age <= 240 ? 30 : 60);

/** What is not worth keeping any more, or belongs to another game that was in this slot. */
export function outdated(
  keys: readonly MomentKey[],
  born: string,
  now: number,
): readonly MomentKey[] {
  const kept = new Set<string>();
  return [...keys]
    .sort((a, b) => a[2] - b[2])
    .filter(([, begun, seconds, since]) => {
      if (begun !== born) return true;
      if (since !== ORDINARY) return now < since || now - since > OLDEST;
      const age = now - seconds;
      // Those that lie ahead were played after the save that has been loaded.
      if (age < 0 || age > OLDEST) return true;
      // The first in each stretch stays, so that the same ones stay whenever this is asked.
      const length = apart(age);
      const stretch = `${String(length)}:${String(Math.floor(seconds / length))}`;
      if (kept.has(stretch)) return true;
      kept.add(stretch);
      return false;
    });
}

/** One moment for each step back that there has been time for, and the way back from a rewind. */
export function choices(keys: readonly MomentKey[], born: string, now: number): readonly Moment[] {
  const mine = keys.filter((key) => key[1] === born).sort((a, b) => b[2] - a[2]);
  const past = mine.filter(([, , seconds, since]) => since === ORDINARY && seconds < now);
  const found = STEPS.map((step) => past.find(([, , seconds]) => now - seconds >= step)).filter(
    (key) => key !== undefined,
  );
  const oldest = past.at(-1);
  // Just after a start, the start is all that there is.
  if (!found.length && oldest) found.push(oldest);
  const left = mine.find(([, , , since]) => since !== ORDINARY && now >= since);
  return [
    ...[...new Set(found)].map(([, , seconds]) => ({ seconds, ago: now - seconds, undo: false })),
    ...(left ? [{ seconds: left[2], ago: now - left[2], undo: true }] : []),
  ];
}

export const momentKey = (
  slot: SaveSlotId,
  born: string,
  seconds: number,
  since = ORDINARY,
): MomentKey => [slot, born, seconds, since];
export const isUndo = ([, , , since]: MomentKey) => since !== ORDINARY;

/** For tests. They last until the page is closed. */
export class MemoryMoments implements MomentStore {
  private readonly held = new Map<string, string>();
  keys(slot: SaveSlotId): Promise<MomentKey[]> {
    const all = [...this.held.keys()].map((key) => JSON.parse(key) as MomentKey);
    return Promise.resolve(all.filter((key) => key[0] === slot));
  }
  read(key: MomentKey): Promise<string | undefined> {
    return Promise.resolve(this.held.get(JSON.stringify(key)));
  }
  change(put: readonly [MomentKey, string][], gone: readonly MomentKey[]): Promise<void> {
    for (const key of gone) this.held.delete(JSON.stringify(key));
    for (const [key, json] of put) this.held.set(JSON.stringify(key), json);
    return Promise.resolve();
  }
}

/** A database of its own, so that an older build of the game never meets one it cannot open. */
export class IndexedMoments implements MomentStore {
  constructor(private readonly name = 'beyond-the-known-moments') {}

  private async run<T>(
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => IDBRequest<T> | null,
  ): Promise<T | undefined> {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('moments');
      request.onerror = () => {
        reject(request.error ?? new Error('Storage unavailable'));
      };
      request.onsuccess = () => {
        resolve(request.result);
      };
    });
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('moments', mode);
        const request = work(tx.objectStore('moments'));
        tx.oncomplete = () => {
          resolve(request?.result);
        };
        tx.onabort = () => {
          reject(tx.error ?? new Error('Moment not kept'));
        };
      });
    } finally {
      db.close();
    }
  }
  async keys(slot: SaveSlotId): Promise<MomentKey[]> {
    // An array sorts after every string and number, so this is all that begins with the slot.
    const mine = IDBKeyRange.bound([slot], [slot, []]);
    const found = await this.run('readonly', (store) => store.getAllKeys(mine));
    return (found ?? []) as unknown as MomentKey[];
  }
  read(key: MomentKey): Promise<string | undefined> {
    return this.run('readonly', (store) => store.get([...key]) as IDBRequest<string | undefined>);
  }
  async change(put: readonly [MomentKey, string][], gone: readonly MomentKey[]): Promise<void> {
    if (!put.length && !gone.length) return;
    await this.run('readwrite', (store) => {
      for (const key of gone) store.delete([...key]);
      for (const [key, json] of put) store.put(json, [...key]);
      return null;
    });
  }
}

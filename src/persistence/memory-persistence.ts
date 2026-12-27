import type { SaveSlotId } from '../contracts';
import { MemoryMoments } from './moments';
import { Persistence, type PersistenceDeps } from './persistence';
import { checkRevision } from './slot-store';

export type MemoryPersistenceDeps = PersistenceDeps;

/** Test backend with the same serialisation and conflict checks as IndexedDB. */
export class MemoryPersistence extends Persistence {
  constructor(deps: MemoryPersistenceDeps) {
    const slots = new Map<SaveSlotId, string>();
    super(
      deps,
      {
        read: (slot) => Promise.resolve(slots.get(slot)),
        all: () => Promise.resolve([...slots.values()]),
        remove: (slot, previous) => {
          checkRevision(slots.get(slot), previous);
          slots.delete(slot);
          return Promise.resolve();
        },
        write: (slot, json, previous) => {
          checkRevision(slots.get(slot), previous);
          slots.set(slot, json);
          return Promise.resolve();
        },
      },
      new MemoryMoments(),
    );
  }
}

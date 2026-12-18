import type {
  EventBus,
  GameClock,
  PersistenceService,
  SaveEnvelope,
  SaveReason,
  SaveSectionProvider,
  SaveSlotId,
  SaveSlotSummary,
} from '../contracts';
import {
  buildEnvelope,
  parseEnvelope,
  restoreEnvelope,
  type AnySectionProvider,
} from './save-envelope';

export interface MemoryPersistenceDeps {
  readonly bus: EventBus;
  readonly clock: GameClock;
  readonly gameVersion: string;
  readonly now?: () => Date;
}

/**
 * In-memory PersistenceService (saves vanish on reload). M0 stand-in with the real envelope,
 * migration and import/export logic; Agent 6 adds the IndexedDB backend.
 */
export class MemoryPersistence implements PersistenceService {
  private readonly providers = new Map<string, AnySectionProvider>();
  private readonly slots = new Map<SaveSlotId, SaveEnvelope>();

  constructor(private readonly deps: MemoryPersistenceDeps) {}

  register<T>(provider: SaveSectionProvider<T>): void {
    if (this.providers.has(provider.key))
      throw new Error(`Save section "${provider.key}" registered twice`);
    this.providers.set(provider.key, provider);
  }

  save(slot: SaveSlotId, reason: SaveReason): Promise<void> {
    try {
      const envelope = buildEnvelope({
        slot,
        gameVersion: this.deps.gameVersion,
        playtimeSeconds: this.deps.clock.elapsed,
        now: (this.deps.now ?? (() => new Date()))(),
        ...(this.slots.get(slot) ? { createdAt: this.slots.get(slot)?.createdAt ?? '' } : {}),
        providers: [...this.providers.values()],
      });
      this.slots.set(slot, envelope);
      this.deps.bus.emit('save:completed', { slot, reason });
      return Promise.resolve();
    } catch (error) {
      this.deps.bus.emit('save:failed', { slot, error: String(error) });
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  }

  load(slot: SaveSlotId): Promise<boolean> {
    const envelope = this.slots.get(slot);
    if (!envelope) return Promise.resolve(false);
    restoreEnvelope(envelope, [...this.providers.values()]);
    this.deps.bus.emit('save:loaded', { slot });
    return Promise.resolve(true);
  }

  list(): Promise<readonly SaveSlotSummary[]> {
    return Promise.resolve(
      [...this.slots.values()].map((e) => ({
        slot: e.slot,
        updatedAt: e.updatedAt,
        playtimeSeconds: e.playtimeSeconds,
        gameVersion: e.gameVersion,
      })),
    );
  }

  remove(slot: SaveSlotId): Promise<void> {
    this.slots.delete(slot);
    return Promise.resolve();
  }

  exportSlot(slot: SaveSlotId): Promise<string> {
    const envelope = this.slots.get(slot);
    if (!envelope) return Promise.reject(new Error(`No save in slot "${slot}"`));
    return Promise.resolve(JSON.stringify(envelope, null, 2));
  }

  importSave(json: string): Promise<SaveEnvelope> {
    try {
      const envelope = parseEnvelope(JSON.parse(json));
      this.slots.set(envelope.slot, envelope);
      return Promise.resolve(envelope);
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  }
}

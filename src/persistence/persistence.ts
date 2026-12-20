import type {
  EventBus,
  GameClock,
  PersistenceService,
  SaveEnvelope,
  SaveReason,
  SaveSection,
  SaveSectionProvider,
  SaveSlotId,
  SaveSlotSummary,
} from '../contracts';
import {
  buildEnvelope,
  parseEnvelope,
  prepareRestore,
  type AnySectionProvider,
} from './save-envelope';

import { IndexedDBStore, type SlotStore } from './slot-store';

export interface PersistenceDeps {
  readonly bus: EventBus;
  readonly clock: GameClock;
  readonly gameVersion: string;
  readonly restoreElapsed?: (seconds: number) => void;
  /** Hold the player still while loading terrain, through the atomic restore. */
  readonly withPlayerRestore?: (section: SaveSection, apply: () => void) => Promise<void>;
  readonly now?: () => Date;
}

export class Persistence implements PersistenceService {
  private readonly providers = new Map<string, AnySectionProvider>();
  private readonly revisions = new Map<SaveSlotId, string | undefined>();
  private tail = Promise.resolve();

  constructor(
    private readonly deps: PersistenceDeps,
    private readonly store: SlotStore = new IndexedDBStore(),
  ) {}

  register<T>(provider: SaveSectionProvider<T>): void {
    if (this.providers.has(provider.key))
      throw new Error(`Save section "${provider.key}" registered twice`);
    this.providers.set(provider.key, provider);
  }

  /** Keep requests in order, including reads immediately following an autosave. */
  private queue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.tail.then(operation);
    this.tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private async write(
    slot: SaveSlotId,
    envelope: SaveEnvelope,
    current: string | undefined,
  ): Promise<void> {
    const json = JSON.stringify(envelope);
    const previous = this.revisions.has(slot) ? this.revisions.get(slot) : current;
    await this.store.write(slot, json, previous);
    this.revisions.set(slot, json);
  }

  /** Inspect only this slot and pin the exact version the player is about to replace. */
  preview(slot: SaveSlotId, applySettings = true): Promise<SaveSlotSummary | undefined> {
    return this.queue(async () => {
      const json = await this.store.read(slot);
      const saved = json === undefined ? undefined : parseEnvelope(JSON.parse(json));
      if (saved) {
        if (saved.slot !== slot) throw new Error('Wrong save slot');
        const settings = this.providers.get('settings');
        if (settings && applySettings) prepareRestore(saved, [settings])();
      }
      this.revisions.set(slot, json);
      return saved;
    });
  }

  /** Called at the title before loading the previous world. Never delete then write. */
  startNew(slot: SaveSlotId): Promise<void> {
    return this.queue(async () => {
      if (!this.revisions.has(slot)) throw new Error('Preview required');
      const providers = [...this.providers.values()];
      const fresh = buildEnvelope({
        slot,
        gameVersion: this.deps.gameVersion,
        playtimeSeconds: 0,
        now: this.deps.now?.() ?? new Date(),
        providers,
      });
      prepareRestore(fresh, providers);
      await this.write(slot, fresh, this.revisions.get(slot));
      this.deps.bus.emit('save:completed', { slot, reason: 'checkpoint' });
    });
  }

  save(slot: SaveSlotId, reason: SaveReason): Promise<void> {
    return this.queue(async () => {
      try {
        const json = await this.store.read(slot);
        const previous = json === undefined ? undefined : parseEnvelope(JSON.parse(json));
        const providers = [...this.providers.values()];
        if (previous) prepareRestore(previous, providers);
        const envelope = buildEnvelope({
          slot,
          gameVersion: this.deps.gameVersion,
          playtimeSeconds: this.deps.clock.elapsed,
          now: this.deps.now?.() ?? new Date(),
          ...(previous && { createdAt: previous.createdAt }),
          providers,
        });
        // A build without an optional provider must retain its section.
        const next = { ...envelope, sections: { ...previous?.sections, ...envelope.sections } };
        prepareRestore(next, providers);
        await this.write(slot, next, json);
        this.deps.bus.emit('save:completed', { slot, reason });
      } catch (error) {
        this.deps.bus.emit('save:failed', { slot, error: String(error) });
        throw error;
      }
    });
  }

  load(slot: SaveSlotId): Promise<boolean> {
    return this.queue(async () => {
      const json = await this.store.read(slot);
      if (json === undefined) {
        this.revisions.set(slot, undefined);
        return false;
      }
      const envelope = parseEnvelope(JSON.parse(json));
      if (envelope.slot !== slot) throw new Error('Wrong save slot');
      const apply = prepareRestore(envelope, [...this.providers.values()]);
      const player = envelope.sections.player;
      if (player && this.providers.has('player') && this.deps.withPlayerRestore)
        await this.deps.withPlayerRestore(player, apply);
      else apply();
      this.revisions.set(slot, json);
      this.deps.restoreElapsed?.(envelope.playtimeSeconds);
      this.deps.bus.emit('save:loaded', { slot });
      return true;
    });
  }

  list(): Promise<readonly SaveSlotSummary[]> {
    return this.queue(async () =>
      (await this.store.all()).map((json) => {
        const { slot, updatedAt, playtimeSeconds, gameVersion } = parseEnvelope(JSON.parse(json));
        return { slot, updatedAt, playtimeSeconds, gameVersion };
      }),
    );
  }

  /** Copy exactly the snapshot shown at the title. The destination must still be empty. */
  copyToEmpty(source: SaveSlotId, target: SaveSlotId): Promise<void> {
    return this.queue(async () => {
      const json = this.revisions.get(source);
      if (!json || source === target) throw new Error('Select a saved game');
      const saved = parseEnvelope(JSON.parse(json));
      prepareRestore(saved, [...this.providers.values()]);
      const now = (this.deps.now?.() ?? new Date()).toISOString();
      const copy = JSON.stringify({ ...saved, slot: target, createdAt: now, updatedAt: now });
      await this.store.write(target, copy, undefined);
      this.revisions.set(target, copy);
    });
  }

  remove(slot: SaveSlotId): Promise<void> {
    return this.queue(async () => {
      const previous = this.revisions.has(slot)
        ? this.revisions.get(slot)
        : await this.store.read(slot);
      await this.store.remove(slot, previous);
      this.revisions.set(slot, undefined);
    });
  }

  exportSlot(slot: SaveSlotId): Promise<string> {
    return this.queue(async () => {
      const json = await this.store.read(slot);
      if (json === undefined) throw new Error('No save yet');
      return json;
    });
  }

  importSave(json: string): Promise<SaveEnvelope> {
    return this.queue(async () => {
      const envelope = parseEnvelope(JSON.parse(json));
      prepareRestore(envelope, [...this.providers.values()]);
      await this.write(envelope.slot, envelope, await this.store.read(envelope.slot));
      return envelope;
    });
  }
}

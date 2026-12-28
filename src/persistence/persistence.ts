import type {
  EventBus,
  GameClock,
  Moment,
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
  summarise,
  type AnySectionProvider,
} from './save-envelope';

import {
  choices,
  IndexedMoments,
  isUndo,
  momentKey,
  outdated,
  type MomentKey,
  type MomentStore,
} from './moments';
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
  /** When the game in each slot was begun, which tells its moments from those of another. */
  private readonly births = new Map<SaveSlotId, string>();
  private tail = Promise.resolve();

  constructor(
    private readonly deps: PersistenceDeps,
    private readonly store: SlotStore = new IndexedDBStore(),
    private readonly past: MomentStore = new IndexedMoments(),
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
    this.births.set(slot, envelope.createdAt);
  }

  /** Whatever is wrong with the moments must never be in the way of the save itself. */
  private async forget(slot: SaveSlotId): Promise<void> {
    try {
      await this.past.change([], await this.past.keys(slot));
    } catch {
      // Without its save, nothing can go back to them.
    }
  }

  /** Inspect only this slot and pin the exact version the player is about to replace. */
  preview(slot: SaveSlotId, applySettings = true): Promise<SaveSlotSummary | undefined> {
    return this.queue(async () => {
      const json = await this.store.read(slot);
      // Even one that cannot be read may be replaced, or taken away as a file.
      this.revisions.set(slot, json);
      const saved = json === undefined ? undefined : parseEnvelope(JSON.parse(json));
      if (saved) {
        if (saved.slot !== slot) throw new Error('Wrong save slot');
        const settings = this.providers.get('settings');
        if (settings && applySettings) prepareRestore(saved, [settings])();
      }
      return saved && summarise(saved);
    });
  }

  /** The version of a save that a preview showed, for `pin` in the game that is loaded after it. */
  seen(slot: SaveSlotId): string | undefined {
    return this.revisions.get(slot);
  }

  /** Takes over what the title has shown. A new game replaces that version, and no newer one. */
  pin(slot: SaveSlotId, seen: string | undefined): void {
    this.revisions.set(slot, seen);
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
      await this.forget(slot);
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
      this.births.set(slot, envelope.createdAt);
      this.deps.restoreElapsed?.(envelope.playtimeSeconds);
      this.deps.bus.emit('save:loaded', { slot });
      return true;
    });
  }

  /** Every save that can be read. One that cannot is no reason to keep quiet about the others. */
  list(): Promise<readonly SaveSlotSummary[]> {
    return this.queue(async () =>
      (await this.store.all()).flatMap((json) => {
        try {
          return [summarise(parseEnvelope(JSON.parse(json)))];
        } catch {
          return [];
        }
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
      this.births.delete(slot);
      await this.forget(slot);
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
      await this.forget(envelope.slot);
      return envelope;
    });
  }

  private capture(slot: SaveSlotId, createdAt: string): SaveEnvelope {
    return buildEnvelope({
      slot,
      gameVersion: this.deps.gameVersion,
      playtimeSeconds: this.deps.clock.elapsed,
      now: this.deps.now?.() ?? new Date(),
      createdAt,
      providers: [...this.providers.values()],
    });
  }

  /** Nothing is checked here, because it runs during play. That is done if it is ever wanted. */
  async remember(slot: SaveSlotId): Promise<void> {
    const born = this.births.get(slot);
    if (born === undefined) return;
    const now = this.capture(slot, born);
    const json = JSON.stringify(now);
    await this.queue(async () => {
      // The slot may have been given to another game while this one waited.
      if (this.births.get(slot) !== born) return;
      const key = momentKey(slot, born, now.playtimeSeconds);
      const keys = [...(await this.past.keys(slot)), key];
      const gone = outdated(keys, born, now.playtimeSeconds);
      await this.past.change(
        [[key, json]],
        gone.filter((old) => old !== key),
      );
    });
  }

  moments(slot: SaveSlotId): Promise<readonly Moment[]> {
    return this.queue(async () => {
      const born = this.births.get(slot);
      if (born === undefined) return [];
      return choices(await this.past.keys(slot), born, this.deps.clock.elapsed);
    });
  }

  rewind(slot: SaveSlotId, to: Moment): Promise<number> {
    return this.queue(async () => {
      const json = await this.store.read(slot);
      if (json === undefined) throw new Error('No save to rewind');
      const saved = parseEnvelope(JSON.parse(json));
      const born = saved.createdAt;
      const keys = (await this.past.keys(slot)).filter((key) => key[1] === born);
      const providers = [...this.providers.values()];
      const settings = this.providers.get('settings');
      const wanted = keys
        .filter((key) => isUndo(key) === to.undo && key[2] <= to.seconds)
        .sort((a, b) => b[2] - a[2]);
      for (const key of wanted) {
        const next = await this.sound(key, saved, providers, settings);
        if (!next) continue;
        const [, , seconds, since] = key;
        // What came after it did not happen, and after an undo neither did what came of the rewind.
        const from = to.undo ? since : seconds;
        const gone = keys.filter((old) => isUndo(old) || old[2] > from);
        const left = to.undo ? undefined : this.leave(slot, born, seconds);
        await this.write(slot, next, json);
        // Those that lie ahead of the save are never offered, even if this fails.
        await this.past.change(left ? [left] : [], gone).catch(() => undefined);
        return seconds;
      }
      throw new Error('No moment can be read');
    });
  }

  /** A moment as a save that can be loaded, or null. The settings are not part of the journey. */
  private async sound(
    key: MomentKey,
    saved: SaveEnvelope,
    providers: readonly AnySectionProvider[],
    settings: AnySectionProvider | undefined,
  ): Promise<SaveEnvelope | null> {
    try {
      const then = parseEnvelope(JSON.parse((await this.past.read(key)) ?? 'null'));
      const next: SaveEnvelope = {
        ...then,
        updatedAt: (this.deps.now?.() ?? new Date()).toISOString(),
        sections: {
          ...saved.sections,
          ...then.sections,
          ...(settings && {
            settings: { version: settings.version, data: settings.capture() as unknown },
          }),
        },
      };
      prepareRestore(next, providers);
      return next;
    } catch {
      return null;
    }
  }

  /** The game as it is now, to come back to. A game too broken for that is not worth keeping. */
  private leave(slot: SaveSlotId, born: string, since: number): [MomentKey, string] | undefined {
    try {
      const now = this.capture(slot, born);
      return [momentKey(slot, born, now.playtimeSeconds, since), JSON.stringify(now)];
    } catch {
      return undefined;
    }
  }
}

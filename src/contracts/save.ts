/**
 * Save format (envelope version 1).
 *
 * A save is an envelope of independent, versioned SECTIONS. Each system that persists state
 * owns exactly one section and its migrations, so agents never edit each other's save code.
 * Saves are stored locally (IndexedDB) and can be exported/imported as JSON files.
 */
import type { SaveSlotId } from './ids';

export const SAVE_FORMAT = 'beyond-the-known-save' as const;
export const SAVE_ENVELOPE_VERSION = 1 as const;

/** Section keys are stable forever, like content IDs. */
export type SaveSectionKey =
  | 'player'
  | 'discovery'
  | 'findings'
  | 'world'
  | 'puzzles'
  | 'settings'
  | 'expedition'
  | 'survival'
  | 'music'
  | 'outing'
  | 'first_breath'
  | 'first_controls'
  | 'lines'
  | 'bellows'
  | 'dreams'
  | 'bonds'
  | 'repertoire'
  | 'lessons'
  | 'last-night'
  | 'familiars'
  | 'night_bus'
  | 'lost'
  | 'photos'
  | 'roof_air'
  | 'suits'
  | 'handprints'
  | 'swum'
  | 'close_calls'
  | 'bell'
  | 'standing_sea'
  | 'worn_ground'
  | 'raising';

export interface SaveSection {
  readonly version: number;
  readonly data: unknown;
}

export interface SaveEnvelope {
  readonly format: typeof SAVE_FORMAT;
  readonly envelopeVersion: typeof SAVE_ENVELOPE_VERSION;
  readonly gameVersion: string;
  readonly slot: SaveSlotId;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly playtimeSeconds: number;
  readonly sections: Readonly<Partial<Record<SaveSectionKey, SaveSection>>>;
}

/** Upgrades a section's data from `from` to `from + 1`. Migrations are never deleted. */
export interface SaveMigration {
  readonly from: number;
  migrate(data: unknown): unknown;
}

/**
 * Implemented by each system that persists state, and registered with the PersistenceService.
 * `restore` must accept data produced by `capture` at the current `version`; older versions
 * are upgraded through `migrations` first.
 */
export interface SaveSectionProvider<T> {
  readonly key: SaveSectionKey;
  readonly version: number;
  readonly migrations: readonly SaveMigration[];
  capture(): T;
  restore(data: T): void;
  /** Return to a new game's state. Called when a save predates this section. */
  reset?(): void;
  /** Validate data after migration; throw on malformed data. */
  parse(data: unknown): T;
}

export interface SaveSlotSummary {
  readonly slot: SaveSlotId;
  readonly updatedAt: string;
  readonly playtimeSeconds: number;
  readonly gameVersion: string;
  /** Permanent death: it ends with the explorer. */
  readonly oneLife: boolean;
}

/** A moment of the last minutes of play that somebody can go back to. */
export interface Moment {
  /** Play time then, and how much of it has gone by since. Seconds. */
  readonly seconds: number;
  readonly ago: number;
  /** What the last rewind left behind, so this one takes it back. */
  readonly undo: boolean;
}

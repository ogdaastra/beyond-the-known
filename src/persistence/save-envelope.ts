import { z } from 'zod';
import {
  SAVE_ENVELOPE_VERSION,
  SAVE_FORMAT,
  stableIdSchema,
  type SaveEnvelope,
  type SaveSection,
  type SaveSectionKey,
  type SaveSectionProvider,
  type SaveSlotId,
  type SaveSlotSummary,
} from '../contracts';

const sectionSchema = z.object({ version: z.number().int().min(1), data: z.unknown() });

const envelopeSchema = z.object({
  format: z.literal(SAVE_FORMAT),
  envelopeVersion: z.literal(SAVE_ENVELOPE_VERSION),
  gameVersion: z.string(),
  slot: stableIdSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  playtimeSeconds: z.number().min(0),
  sections: z.record(z.string(), sectionSchema),
});

// Providers are heterogeneous; each one validates its own data in `parse`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- intentional erasure of T
export type AnySectionProvider = SaveSectionProvider<any>;

export interface BuildEnvelopeArgs {
  readonly slot: SaveSlotId;
  readonly gameVersion: string;
  readonly playtimeSeconds: number;
  readonly now: Date;
  readonly createdAt?: string;
  readonly providers: readonly AnySectionProvider[];
}

export function buildEnvelope(args: BuildEnvelopeArgs): SaveEnvelope {
  const sections: Partial<Record<SaveSectionKey, SaveSection>> = {};
  for (const provider of args.providers) {
    sections[provider.key] = { version: provider.version, data: provider.capture() as unknown };
  }
  const now = args.now.toISOString();
  return {
    format: SAVE_FORMAT,
    envelopeVersion: SAVE_ENVELOPE_VERSION,
    gameVersion: args.gameVersion,
    slot: args.slot,
    createdAt: args.createdAt ?? now,
    updatedAt: now,
    playtimeSeconds: args.playtimeSeconds,
    sections,
  };
}

/** Validates untrusted JSON (an imported file, or IndexedDB contents) as a save envelope. */
export function parseEnvelope(value: unknown): SaveEnvelope {
  return envelopeSchema.parse(value) as SaveEnvelope;
}

/** What a menu shows of a save without loading it. */
export function summarise(envelope: SaveEnvelope): SaveSlotSummary {
  const { slot, updatedAt, playtimeSeconds, gameVersion, sections } = envelope;
  const body = z.object({ oneLife: z.literal(true) }).safeParse(sections.survival?.data);
  return { slot, updatedAt, playtimeSeconds, gameVersion, oneLife: body.success };
}

/** Runs a section's migrations, one version at a time, up to the provider's current version. */
export function migrateSection(provider: AnySectionProvider, section: SaveSection): unknown {
  if (section.version > provider.version) {
    throw new Error(
      `Save section "${provider.key}" is version ${section.version}, newer than this game supports (${provider.version})`,
    );
  }
  let data = section.data;
  for (let version = section.version; version < provider.version; version += 1) {
    const migration = provider.migrations.find((m) => m.from === version);
    if (!migration)
      throw new Error(`Save section "${provider.key}" has no migration from version ${version}`);
    data = migration.migrate(data);
  }
  return data;
}

export interface RestoreResult {
  readonly restored: readonly SaveSectionKey[];
  /** Registered sections absent from the save (e.g. a system added after the save was made). */
  readonly missing: readonly SaveSectionKey[];
}

/** Migrates and parses EVERY section before restoring ANY, so a bad save changes nothing. */
export function prepareRestore(
  envelope: SaveEnvelope,
  providers: readonly AnySectionProvider[],
): () => RestoreResult {
  const ready: { provider: AnySectionProvider; data: unknown }[] = [];
  const missing: SaveSectionKey[] = [];
  const absent: AnySectionProvider[] = [];
  for (const provider of providers) {
    const section = envelope.sections[provider.key];
    if (!section) {
      missing.push(provider.key);
      absent.push(provider);
      continue;
    }
    ready.push({ provider, data: provider.parse(migrateSection(provider, section)) as unknown });
  }
  return () => {
    const snapshots = ready.map(({ provider }) => structuredClone(provider.capture()) as unknown);
    let index = 0;
    try {
      for (const { provider, data } of ready) {
        index++;
        provider.restore(data);
      }
    } catch (error) {
      // Even a provider that threw midway may already have mutated its state.
      for (let i = index - 1; i >= 0; i--) ready[i]?.provider.restore(snapshots[i]);
      throw error;
    }
    // Never carry this session's belongings into a save made before they existed.
    for (const provider of absent) provider.reset?.();
    return { restored: ready.map((r) => r.provider.key), missing };
  };
}

export function restoreEnvelope(
  envelope: SaveEnvelope,
  providers: readonly AnySectionProvider[],
): RestoreResult {
  return prepareRestore(envelope, providers)();
}

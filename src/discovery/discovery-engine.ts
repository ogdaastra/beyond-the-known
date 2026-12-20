import { z } from 'zod';
import {
  discoveryId,
  insightId,
  stableIdSchema,
  type ContentService,
  type DiscoveryId,
  type DiscoveryRecord,
  type DiscoveryService,
  type EventBus,
  type GameClock,
  type GameEventMap,
  type InsightId,
  type InsightRecord,
  type InsightTriggerKind,
  type PuzzleId,
  type SaveSectionProvider,
} from '../contracts';

export interface DiscoveryEngineDeps {
  readonly content: ContentService;
  readonly bus: EventBus;
  readonly clock: GameClock;
}

const discoverySaveV1 = z.object({
  discoveries: z.array(z.object({ discovery: stableIdSchema, playtimeSeconds: z.number() })),
  insights: z.array(
    z.object({
      insight: stableIdSchema,
      via: z.enum(['connection', 'solution', 'observation']),
      playtimeSeconds: z.number(),
    }),
  ),
});
export type DiscoverySaveV1 = z.infer<typeof discoverySaveV1>;

/**
 * Records evidence and earned understanding. M0 reference implementation of the
 * DiscoveryService contract; Agent 5 owns it from here.
 *
 * Evidence is recorded when observed. Insights are earned only when the player demonstrates
 * them (a matching journal connection, or solving the puzzle the insight explains).
 */
export class DiscoveryEngine implements DiscoveryService {
  private readonly discoveries = new Map<DiscoveryId, DiscoveryRecord>();
  private readonly insights = new Map<InsightId, InsightRecord>();

  constructor(private readonly deps: DiscoveryEngineDeps) {}

  record(id: DiscoveryId): boolean {
    const definition = this.deps.content.discovery(id);
    if (!definition || definition.deprecated === true) {
      console.warn(`[discovery] unknown or deprecated discovery "${id}"`);
      return false;
    }
    if (this.discoveries.has(id)) return false;
    if (!definition.prerequisites.every((p) => this.discoveries.has(discoveryId(p)))) return false;

    const record: DiscoveryRecord = { discovery: id, playtimeSeconds: this.deps.clock.elapsed };
    this.discoveries.set(id, record);
    this.deps.bus.emit('discovery:recorded', {
      discovery: id,
      region: definition.region as GameEventMap['discovery:recorded']['region'],
      playtimeSeconds: record.playtimeSeconds,
    });

    for (const insight of this.deps.content.bundle.insights) {
      if (insight.deprecated === true) continue;
      if (insight.earnedBy.some((t) => t.kind === 'observation' && t.discovery === id)) {
        this.earn(insightId(insight.id), 'observation');
      }
    }
    return true;
  }

  isRecorded(id: DiscoveryId): boolean {
    return this.discoveries.has(id);
  }

  recordedDiscoveries(): readonly DiscoveryRecord[] {
    return [...this.discoveries.values()];
  }

  proposeConnection(discoveries: readonly DiscoveryId[]): InsightId | null {
    const proposed = new Set<string>(discoveries);
    if (proposed.size < 2 || ![...proposed].every((d) => this.discoveries.has(d as DiscoveryId))) {
      return null;
    }
    let result: InsightId | null = null;
    for (const insight of this.deps.content.bundle.insights) {
      const id = insightId(insight.id);
      if (insight.deprecated === true || this.insights.has(id)) continue;
      const matches = insight.earnedBy.some(
        (t) =>
          t.kind === 'connection' &&
          t.discoveries.length === proposed.size &&
          t.discoveries.every((d) => proposed.has(d)),
      );
      if (matches) {
        this.earn(id, 'connection');
        result = id;
        break;
      }
    }
    this.deps.bus.emit('discovery:connection-attempted', { count: proposed.size, insight: result });
    return result;
  }

  notifyPuzzleSolved(puzzle: PuzzleId): readonly InsightId[] {
    const earned: InsightId[] = [];
    for (const insight of this.deps.content.bundle.insights) {
      const id = insightId(insight.id);
      if (this.insights.has(id) || insight.deprecated === true) continue;
      if (insight.earnedBy.some((t) => t.kind === 'solution' && t.puzzle === puzzle)) {
        this.earn(id, 'solution');
        earned.push(id);
      }
    }
    return earned;
  }

  hasInsight(id: InsightId): boolean {
    return this.insights.has(id);
  }

  earnedInsights(): readonly InsightRecord[] {
    return [...this.insights.values()];
  }

  saveProvider(): SaveSectionProvider<DiscoverySaveV1> {
    return {
      key: 'discovery',
      version: 1,
      migrations: [],
      capture: () => ({
        discoveries: this.recordedDiscoveries().map((r) => ({ ...r })),
        insights: this.earnedInsights().map((r) => ({ ...r })),
      }),
      restore: (raw) => {
        const data = discoverySaveV1.parse(raw);
        // Restoring never emits events: nothing is newly discovered by loading a save.
        this.discoveries.clear();
        this.insights.clear();
        for (const r of data.discoveries) {
          const id = discoveryId(r.discovery);
          this.discoveries.set(id, { discovery: id, playtimeSeconds: r.playtimeSeconds });
        }
        for (const r of data.insights) {
          const id = insightId(r.insight);
          this.insights.set(id, { insight: id, via: r.via, playtimeSeconds: r.playtimeSeconds });
        }
      },
      parse: (data) => discoverySaveV1.parse(data),
    };
  }

  private earn(id: InsightId, via: InsightTriggerKind): void {
    if (this.insights.has(id)) return;
    const record: InsightRecord = { insight: id, via, playtimeSeconds: this.deps.clock.elapsed };
    this.insights.set(id, record);
    this.deps.bus.emit('insight:earned', {
      insight: id,
      via,
      playtimeSeconds: record.playtimeSeconds,
    });
  }
}

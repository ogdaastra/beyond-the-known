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
 * Records evidence and earned understanding. Implements the DiscoveryService contract.
 *
 * Evidence is recorded when observed, in any order. An insight is earned once enough of what belongs
 * together has been found, or the puzzle that it explains has been solved.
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

    for (const { insight, via } of this.dawning()) this.earn(insight, via);
    return true;
  }

  isRecorded(id: DiscoveryId): boolean {
    return this.discoveries.has(id);
  }

  recordedDiscoveries(): readonly DiscoveryRecord[] {
    return [...this.discoveries.values()];
  }

  /** What the evidence in hand now adds up to, and was not understood before. */
  private dawning() {
    const known = (id: string) => this.discoveries.has(discoveryId(id));
    const found: { insight: InsightId; via: InsightTriggerKind }[] = [];
    for (const { id, deprecated, earnedBy } of this.deps.content.bundle.insights) {
      if (deprecated === true || this.insights.has(insightId(id))) continue;
      const trigger = earnedBy.find(
        (each) =>
          (each.kind === 'observation' && known(each.discovery)) ||
          (each.kind === 'connection' &&
            each.discoveries.filter(known).length >= (each.needs ?? each.discoveries.length)),
      );
      if (trigger) found.push({ insight: insightId(id), via: trigger.kind });
    }
    return found;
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
        // Older saves waited for somebody to tick the right boxes. What they hold is understood now.
        const latest = data.discoveries.reduce((most, r) => Math.max(most, r.playtimeSeconds), 0);
        for (const { insight, via } of this.dawning())
          this.insights.set(insight, { insight, via, playtimeSeconds: latest });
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

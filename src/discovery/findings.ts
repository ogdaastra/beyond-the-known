import { z } from 'zod';
import {
  discoveryId,
  regionId,
  SYSTEM_ORDER,
  type ContentService,
  type DepthBandDefinition,
  type DiscoveryDefinition,
  type DiscoveryRecord,
  type DiscoveryService,
  type EventBus,
  type Finding,
  type FindingCategory,
  type FindingsService,
  type GameSystem,
  type SaveSectionProvider,
  type Unsubscribe,
} from '../contracts';

const saved = z.object({
  deepest: z.number().min(0),
  seen: z.array(z.string()),
});
type State = z.infer<typeof saved>;

const sections: Record<Exclude<DiscoveryDefinition['type'], 'organism'>, FindingCategory> = {
  signal: 'signal',
  structure: 'architecture',
  symbol: 'inscription',
  record: 'inscription',
  artifact: 'artefact',
  phenomenon: 'phenomenon',
  location: 'place',
};
export const categoryOf = ({ type, living }: Pick<DiscoveryDefinition, 'type' | 'living'>) =>
  type === 'organism' ? (living ?? 'fauna') : sections[type];

const manner = {
  scan: 'scanned',
  listen: 'heard',
  read: 'read',
  proximity: 'seen',
  interact: 'seen',
} as const;

/** Metres of sea over a find, or null for one on land or one that swims about. */
export const depthOf = ({ location }: Pick<DiscoveryDefinition, 'location'>) =>
  location && location.position[1] < 0 ? -location.position[1] : null;

interface Deps {
  readonly content: Pick<ContentService, 'bundle' | 'discovery' | 'insight' | 'region'>;
  readonly discovery: Pick<
    DiscoveryService,
    'recordedDiscoveries' | 'isRecorded' | 'earnedInsights'
  >;
  readonly bus: EventBus;
  /** How deep what the player wears bears the water. */
  readonly reach: () => number;
}

/**
 * Sorts what has been found for whoever shows it. It holds no order of its own:
 * depth alone decides what is in reach.
 */
export class Findings implements FindingsService, GameSystem {
  readonly id = 'findings';
  readonly order = SYSTEM_ORDER.discovery;
  private readonly layers: readonly DepthBandDefinition[];
  private readonly off: Unsubscribe[] = [];
  private seen = new Set<string>();
  private deepest = 0;
  /** The save is older than this record, so nothing in it is news. */
  private old = false;

  constructor(private readonly deps: Deps) {
    this.layers = deps.content.bundle.story?.[0]?.depths ?? [];
  }

  init() {
    const { bus, content, discovery } = this.deps;
    this.off.push(
      bus.on('discovery:recorded', ({ discovery: id }) => {
        const def = content.discovery(id);
        if (!def) return;
        bus.emit('findings:added', {
          entry: 'finding',
          id,
          title: def.title,
          ...this.kin(def),
          category: categoryOf(def),
          how: manner[def.trigger],
        });
      }),
      bus.on('insight:earned', ({ insight }) => {
        const title = content.insight(insight)?.title;
        if (title)
          bus.emit('findings:added', {
            entry: 'realisation',
            id: insight,
            title,
            how: 'understood',
          });
      }),
      bus.on('player:dive-changed', ({ depth }) => {
        this.sink(depth);
      }),
      bus.on('vehicle:instruments', (now) => {
        if (now) this.sink(now.depth);
      }),
      bus.on('save:loaded', () => {
        if (!this.old) return;
        this.old = false;
        this.seen = new Set(discovery.recordedDiscoveries().map((record) => record.discovery));
        this.deepest = this.known().reduce((most, { depth }) => Math.max(most, depth ?? 0), 0);
      }),
    );
  }

  dispose() {
    for (const stop of this.off.splice(0)) stop();
  }

  entries(): readonly Finding[] {
    const { content, discovery } = this.deps;
    const earned = discovery
      .earnedInsights()
      .flatMap(({ insight }) => content.insight(insight) ?? []);
    return this.known().map(({ def, depth, record }) => ({
      id: def.id,
      category: categoryOf(def),
      title: def.title,
      ...this.kin(def),
      text: def.observation,
      ...(def.storyMoment && { story: def.storyMoment.body }),
      notes: earned.flatMap(({ recontextualizes }) =>
        recontextualizes.flatMap(({ discovery: id, annotation }) =>
          id === def.id ? annotation : [],
        ),
      ),
      insights: earned
        .filter(({ supportedBy }) => supportedBy.includes(def.id))
        .map(({ id, title, statement }) => ({ id, title, text: statement })),
      place: content.region(regionId(def.region))?.name ?? 'Unknown region',
      depth: depth === null ? null : Math.round(depth),
      seconds: record.playtimeSeconds,
      fresh: !this.seen.has(def.id),
    }));
  }

  depths() {
    const known = this.known();
    return {
      deepest: Math.round(this.deepest),
      reach: this.deps.reach(),
      bands: this.layers.map(({ id, name, from, to }) => ({
        id,
        name,
        from,
        to,
        reached: this.deepest > from,
        found: known.filter(({ depth }) => depth !== null && depth >= from && depth < to).length,
      })),
    };
  }

  markSeen(id: string) {
    if (this.deps.discovery.isRecorded(discoveryId(id))) this.seen.add(id);
  }

  saveProvider(): SaveSectionProvider<State> {
    return {
      key: 'findings',
      version: 1,
      migrations: [],
      capture: () => ({ deepest: this.deepest, seen: [...this.seen] }),
      restore: (raw) => {
        const { deepest, seen } = saved.parse(raw);
        this.deepest = deepest;
        this.seen = new Set(seen);
        this.old = false;
      },
      reset: () => {
        this.deepest = 0;
        this.seen.clear();
        this.old = true;
      },
      parse: (raw) => saved.parse(raw),
    };
  }

  /** What a living thing is called by science, or whose trace this is once that animal was found. */
  private kin({ species, trace }: DiscoveryDefinition): { species?: string } {
    if (species) return { species };
    if (!trace) return {};
    const { content, discovery } = this.deps;
    const id = discoveryId(trace);
    const from = discovery.isRecorded(id) ? content.discovery(id) : undefined;
    return { species: from?.species ? `${from.title}, ${from.species}` : 'Not identified yet' };
  }

  /** Oldest first. Content that has since been taken out is left out. */
  private known() {
    return this.deps.discovery.recordedDiscoveries().flatMap((record: DiscoveryRecord) => {
      const def = this.deps.content.discovery(record.discovery);
      return def ? { def, record, depth: depthOf(def) } : [];
    });
  }

  private sink(depth: number) {
    if (depth <= this.deepest) return;
    const before = this.deepest;
    this.deepest = depth;
    for (const { id, name, from } of this.layers)
      // The first is where everybody starts.
      if (from > 0 && before <= from && depth > from)
        this.deps.bus.emit('findings:added', {
          entry: 'depth',
          id,
          title: name,
          how: 'seen',
        });
  }
}

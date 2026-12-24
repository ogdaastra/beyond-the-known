import {
  discoveryId,
  regionId,
  type ContentService,
  type DiscoveryService,
  type EventBus,
  type Finding,
  type FindingCategory,
  type FindingsService,
} from './contracts';
const map: Record<string, FindingCategory> = {
  organism: 'fauna',
  structure: 'architecture',
  phenomenon: 'phenomenon',
  artifact: 'artefact',
  symbol: 'inscription',
  signal: 'signal',
  record: 'signal',
  location: 'place',
};
export function standIn(
  content: ContentService,
  discovery: DiscoveryService,
  bus: EventBus,
): FindingsService {
  const seen = new Set<string>();
  const cat = (t: string, title: string): FindingCategory =>
    t === 'organism' && /weed|plant|fern|cup|kelp|fan|moss/i.test(title)
      ? 'flora'
      : (map[t] ?? 'place');
  bus.on('discovery:recorded', ({ discovery: id }) => {
    const d = content.discovery(id);
    if (d)
      bus.emit('findings:added', {
        entry: 'finding',
        id,
        title: d.title,
        category: cat(d.type, d.title),
        story: !!d.storyMoment,
        how:
          d.trigger === 'listen'
            ? 'heard'
            : d.trigger === 'read'
              ? 'read'
              : d.trigger === 'scan'
                ? 'scanned'
                : 'seen',
      });
  });
  const entries = (): Finding[] =>
    discovery.recordedDiscoveries().flatMap((r) => {
      const d = content.discovery(discoveryId(r.discovery));
      if (!d) return [];
      return [
        {
          id: d.id,
          category: cat(d.type, d.title),
          title: d.title,
          text: d.observation,
          story: d.storyMoment?.body,
          caption: d.storyMoment?.caption,
          notes: [],
          region: content.region(regionId(d.region))?.name ?? '',
          depth: d.location ? Math.max(0, -d.location.position[1]) : null,
          seconds: r.playtimeSeconds,
          threads: ['a'],
          fresh: !seen.has(d.id),
        },
      ];
    });
  return {
    entries,
    threads: () => {
      const e = entries();
      return e.length
        ? [
            {
              id: 'a',
              title: 'The pulse',
              question: 'What makes the sound under the basin, and why does it never stop?',
              state: 'open',
              entries: e.map(({ id }) => id).slice(0, 3),
              leads: [
                { text: 'Something answers it from the sea bed.', depth: 24, reachable: true },
                { text: 'It is louder below the shelf.', depth: 90, reachable: false },
              ],
              realisations: [],
            },
          ]
        : [];
    },
    depths: () => ({
      deepest: 21,
      reach: 28,
      bands: [
        { id: '1', name: 'Sunlit shelf', from: 0, to: 30, reached: true, found: 4 },
        { id: '2', name: 'Twilight', from: 30, to: 90, reached: false, found: 0 },
        { id: '3', name: 'x', from: 90, to: 250, reached: false, found: 0 },
      ],
    }),
    markSeen: (id) => {
      seen.add(id);
    },
  };
}

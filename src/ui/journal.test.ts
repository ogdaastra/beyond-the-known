import { it, expect } from 'vitest';
import { discoveryId, insightId } from '../contracts';
import { parseContent, createContentService } from '../core/content';
import discoveries from '../../content/_mock/discoveries/mock_discoveries.json';
import insights from '../../content/_mock/insights/mock_insights.json';
import regions from '../../content/_mock/regions/mock_regions.json';
import { journalPages } from './journal';

const { bundle } = parseContent(
  [
    { path: 'content/_mock/discoveries/mock.json', data: discoveries },
    { path: 'content/_mock/insights/mock.json', data: insights },
    { path: 'content/_mock/regions/mock.json', data: regions },
  ],
  'mock',
);
const content = createContentService(bundle);

it('groups records by region and omits missing definitions and unearned insights', () => {
  const pages = journalPages(content, {
    recordedDiscoveries: () =>
      ['mock_signal_a', 'mock_signal_b', 'retired', 'mock_symbol_a'].map((id) => ({
        discovery: discoveryId(id),
        playtimeSeconds: 0,
      })),
    earnedInsights: () => [],
  });
  expect(pages.regions.map((group) => [group.name, group.entries.length])).toEqual([
    ['Test Range', 2],
    ['Test Pool', 1],
  ]);
  expect(pages.regions[0]?.entries[0]).toEqual({
    id: 'mock_signal_a',
    type: discoveries[0]?.type,
    annotations: [],
    title: discoveries[0]?.title,
    text: discoveries[0]?.observation,
  });
  expect(pages.insights).toEqual([]);
});

it('limits insights to earned title and statement', () => {
  const pages = journalPages(content, {
    recordedDiscoveries: () => [],
    earnedInsights: () => [
      { insight: insightId('mock_insight_shared_rhythm'), via: 'connection', playtimeSeconds: 1 },
    ],
  });
  expect(pages.insights).toEqual([{ title: insights[0]?.title, text: insights[0]?.statement }]);
});

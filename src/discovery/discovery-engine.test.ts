import { describe, expect, it } from 'vitest';
import {
  discoveryId,
  insightId,
  puzzleId,
  insightDefinitionSchema,
  type GameEventMap,
  type InsightDefinition,
} from '../contracts';
import { SimulationClock, TypedEventBus, createContentService, parseContent } from '../core';
import mockDiscoveries from '../../content/_mock/discoveries/mock_discoveries.json';
import mockInsights from '../../content/_mock/insights/mock_insights.json';
import mockPatterns from '../../content/_mock/patterns/mock_patterns.json';
import mockPuzzles from '../../content/_mock/puzzles/mock_puzzles.json';
import mockRegions from '../../content/_mock/regions/mock_regions.json';
import { DiscoveryEngine } from './discovery-engine';

function setup(extra: InsightDefinition[] = []) {
  const { bundle, issues } = parseContent(
    [
      { path: 'content/_mock/regions/r.json', data: mockRegions },
      { path: 'content/_mock/discoveries/d.json', data: mockDiscoveries },
      { path: 'content/_mock/patterns/p.json', data: mockPatterns },
      { path: 'content/_mock/insights/i.json', data: mockInsights },
      { path: 'content/_mock/puzzles/z.json', data: mockPuzzles },
    ],
    'mock',
  );
  expect(issues).toEqual([]);
  const bus = new TypedEventBus<GameEventMap>();
  const events: string[] = [];
  bus.on('discovery:recorded', (e) => events.push(`recorded:${e.discovery}`));
  bus.on('insight:earned', (e) => events.push(`insight:${e.insight}:${e.via}`));
  const engine = new DiscoveryEngine({
    content: createContentService({ ...bundle, insights: [...bundle.insights, ...extra] }),
    bus,
    clock: new SimulationClock(),
  });
  return { engine, events, bus };
}

const signalA = discoveryId('mock_signal_a');
const symbolA = discoveryId('mock_symbol_a');
const signalB = discoveryId('mock_signal_b');
const rhythm = insightId('mock_insight_shared_rhythm');

describe('DiscoveryEngine', () => {
  it('records evidence once and emits an event', () => {
    const { engine, events } = setup();
    expect(engine.record(signalA)).toBe(true);
    expect(engine.record(signalA)).toBe(false);
    expect(events).toEqual(['recorded:mock_signal_a']);
  });

  it('respects prerequisites', () => {
    const { engine } = setup();
    expect(engine.record(signalB)).toBe(false);
    engine.record(signalA);
    expect(engine.record(signalB)).toBe(true);
  });

  it('does not grant insights for merely collecting evidence', () => {
    const { engine } = setup();
    engine.record(signalA);
    engine.record(symbolA);
    expect(engine.hasInsight(rhythm)).toBe(false);
  });

  it('grants an insight when the player makes the right connection', () => {
    const { engine, events } = setup();
    engine.record(signalA);
    engine.record(symbolA);
    expect(engine.proposeConnection([signalA])).toBeNull();
    expect(engine.proposeConnection([symbolA, signalA])).toBe(rhythm);
    expect(events).toContain('insight:mock_insight_shared_rhythm:connection');
  });

  it('refuses connections involving unrecorded evidence', () => {
    const { engine } = setup();
    engine.record(signalA);
    expect(engine.proposeConnection([signalA, symbolA])).toBeNull();
  });

  it('grants an insight to a player who solves the puzzle with no evidence at all', () => {
    const { engine } = setup();
    expect(engine.notifyPuzzleSolved(puzzleId('mock_door_a'))).toEqual([rhythm]);
    expect(engine.earnedInsights()[0]?.via).toBe('solution');
  });

  it('round-trips through its save section without emitting events', () => {
    const { engine } = setup();
    engine.record(signalA);
    engine.notifyPuzzleSolved(puzzleId('mock_door_a'));
    const saved = engine.saveProvider().capture();

    const fresh = setup();
    const provider = fresh.engine.saveProvider();
    provider.restore(provider.parse(JSON.parse(JSON.stringify(saved))));
    expect(fresh.engine.isRecorded(signalA)).toBe(true);
    expect(fresh.engine.hasInsight(rhythm)).toBe(true);
    expect(fresh.events).toEqual([]);
  });
});

it('rejects invalid discovery and insight IDs before replacing any records', () => {
  const { engine } = setup();
  engine.record(signalA);
  engine.notifyPuzzleSolved(puzzleId('mock_door_a'));
  const provider = engine.saveProvider();
  const saved = provider.capture();
  for (const invalid of [
    { ...saved, discoveries: [{ discovery: 'bad__id', playtimeSeconds: 0 }] },
    {
      ...saved,
      insights: [{ insight: 'x'.repeat(65), via: 'solution' as const, playtimeSeconds: 0 }],
    },
  ]) {
    expect(() => provider.parse(invalid)).toThrow();
    expect(() => {
      provider.restore(invalid);
    }).toThrow();
    expect(provider.capture()).toEqual(saved);
  }
});

it('reports only eligible attempts after resolving them, with no partial-match hints', () => {
  const { engine, bus } = setup();
  const attempts: GameEventMap['discovery:connection-attempted'][] = [];
  const order: string[] = [];
  bus.on('discovery:connection-attempted', (event) => {
    attempts.push(event);
    order.push('attempt');
  });
  bus.on('insight:earned', () => {
    order.push('earned');
  });
  engine.record(signalA);
  engine.proposeConnection([signalA, signalA]);
  engine.proposeConnection([signalA, symbolA]);
  expect(attempts).toEqual([]);
  engine.record(symbolA);
  engine.record(signalB);
  order.length = 0;
  engine.proposeConnection([signalA, symbolA, signalB]);
  engine.proposeConnection([symbolA, signalA, symbolA]);
  engine.proposeConnection([signalA, symbolA]);
  expect(order).toEqual(['attempt', 'earned', 'attempt', 'attempt']);
  expect(attempts).toEqual([
    { count: 3, insight: null },
    { count: 2, insight: rhythm },
    { count: 2, insight: null },
  ]);
  const provider = engine.saveProvider();
  provider.restore(provider.capture());
  expect(attempts).toHaveLength(3);
});

it('uses the same active-content rule for observation, solution and connection', () => {
  const make = (id: string, deprecated: boolean) =>
    insightDefinitionSchema.parse({
      ...mockInsights[0],
      id,
      deprecated,
      earnedBy: [
        { kind: 'observation', discovery: signalA },
        { kind: 'solution', puzzle: 'mock_door_a' },
        { kind: 'connection', discoveries: [signalA, symbolA] },
      ],
    });
  const { engine, events } = setup([make('retired', true), make('active', false)]);
  expect(engine.record(signalA)).toBe(true);
  expect(engine.earnedInsights().map((r) => r.via)).toEqual(['observation']);
  expect(engine.hasInsight(insightId('active'))).toBe(true);
  engine.record(symbolA);
  engine.proposeConnection([signalA, symbolA]);
  engine.notifyPuzzleSolved(puzzleId('mock_door_a'));
  expect(events.filter((e) => e.startsWith('insight:active:'))).toHaveLength(1);
  expect(engine.hasInsight(insightId('retired'))).toBe(false);
});

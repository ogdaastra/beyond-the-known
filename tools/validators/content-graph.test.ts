import { describe, expect, it } from 'vitest';
import {
  discoveryDefinitionSchema,
  emptyContentBundle,
  insightDefinitionSchema,
  patternDefinitionSchema,
  puzzleDefinitionSchema,
  regionDefinitionSchema,
  type ContentBundle,
} from '../../src/contracts';
import { validateContentGraph } from './content-graph';

const region = regionDefinitionSchema.parse({
  schemaVersion: 1,
  id: 'region_a',
  name: 'Region A',
  biome: 'plain',
  bounds: { min: [0, 0, 0], max: [10, 10, 10] },
});

function discovery(id: string, extra: Record<string, unknown> = {}) {
  return discoveryDefinitionSchema.parse({
    schemaVersion: 1,
    id,
    region: 'region_a',
    type: 'signal',
    title: id,
    observation: 'observed',
    trigger: 'scan',
    reveals: ['pattern_a'],
    spoilerTier: 0,
    ...extra,
  });
}

const pattern = patternDefinitionSchema.parse({
  schemaVersion: 1,
  id: 'pattern_a',
  description: 'p',
  spoilerTier: 0,
});

function bundle(partial: Partial<ContentBundle>): ContentBundle {
  return { ...emptyContentBundle(), regions: [region], patterns: [pattern], ...partial };
}

const codes = (issues: readonly { code: string }[]) => issues.map((i) => i.code);

describe('validateContentGraph', () => {
  it('accepts a consistent graph', () => {
    const report = validateContentGraph(
      bundle({
        discoveries: [discovery('d_one'), discovery('d_two', { prerequisites: ['d_one'] })],
      }),
    );
    expect(report.errors).toEqual([]);
    expect([...report.reachableDiscoveries].sort()).toEqual(['d_one', 'd_two']);
  });

  it('detects duplicate IDs across kinds', () => {
    const report = validateContentGraph(bundle({ discoveries: [discovery('region_a')] }));
    expect(codes(report.errors)).toContain('duplicate-id');
  });

  it('detects missing references', () => {
    const report = validateContentGraph(
      bundle({
        discoveries: [discovery('d_one', { relatedDiscoveries: ['nope'], region: 'nowhere' })],
      }),
    );
    expect(codes(report.errors).filter((c) => c === 'missing-reference')).toHaveLength(2);
  });

  it('detects prerequisite cycles and the unreachable discoveries they cause', () => {
    const report = validateContentGraph(
      bundle({
        discoveries: [
          discovery('d_one', { prerequisites: ['d_two'] }),
          discovery('d_two', { prerequisites: ['d_one'] }),
          discovery('d_three', { prerequisites: ['d_two'] }),
        ],
      }),
    );
    expect(codes(report.errors)).toContain('prerequisite-cycle');
    expect(
      report.errors
        .filter((e) => e.code === 'unreachable-discovery')
        .map((e) => e.id)
        .sort(),
    ).toEqual(['d_one', 'd_three', 'd_two']);
  });

  it('detects insights that can never be earned', () => {
    const insight = insightDefinitionSchema.parse({
      schemaVersion: 1,
      id: 'i_one',
      title: 'I',
      statement: 's',
      supportedBy: ['d_one'],
      earnedBy: [{ kind: 'connection', discoveries: ['d_one', 'd_locked'] }],
      spoilerTier: 1,
    });
    const report = validateContentGraph(
      bundle({
        discoveries: [discovery('d_one'), discovery('d_locked', { prerequisites: ['d_locked'] })],
        insights: [insight],
      }),
    );
    expect(codes(report.errors)).toContain('unreachable-insight');
    expect(codes(report.errors)).toContain('self-prerequisite');
  });

  it('accepts an insight reachable through a puzzle solution even if a connection is blocked', () => {
    const puzzle = puzzleDefinitionSchema.parse({
      schemaVersion: 1,
      id: 'puzzle_one',
      region: 'region_a',
      mechanism: 'm',
      spoilerTier: 1,
    });
    const insight = insightDefinitionSchema.parse({
      schemaVersion: 1,
      id: 'i_one',
      title: 'I',
      statement: 's',
      supportedBy: ['d_one'],
      earnedBy: [
        { kind: 'connection', discoveries: ['d_one', 'missing_thing'] },
        { kind: 'solution', puzzle: 'puzzle_one' },
      ],
      spoilerTier: 1,
    });
    const report = validateContentGraph(
      bundle({
        discoveries: [discovery('d_one'), discovery('d_two')],
        puzzles: [puzzle],
        insights: [insight],
      }),
    );
    expect(report.reachableInsights.has('i_one')).toBe(true);
    expect(codes(report.errors)).toEqual(['missing-reference']);
  });

  it('warns about lonely patterns and isolated discoveries', () => {
    const report = validateContentGraph(
      bundle({ discoveries: [discovery('d_one'), discovery('d_two', { reveals: [] })] }),
    );
    expect(codes(report.warnings)).toEqual(
      expect.arrayContaining(['lonely-pattern', 'isolated-discovery']),
    );
  });
});

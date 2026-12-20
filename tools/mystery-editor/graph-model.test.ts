import { describe, expect, it } from 'vitest';
import { emptyContentBundle, type ContentBundle } from '../../src/contracts';
import { validateContentGraph } from '../validators/content-graph';
import { buildMysteryGraph, filterMysteryGraph } from './graph-model';

function sampleBundle(): ContentBundle {
  return {
    ...emptyContentBundle(),
    regions: [
      {
        schemaVersion: 1,
        id: 'reg_a',
        name: 'Region A',
        biome: 'coast',
        bounds: { min: [-64, -16, -64], max: [64, 64, 64] },
        adjacent: [],
      },
    ],
    discoveries: [
      {
        schemaVersion: 1,
        id: 'disc_a',
        region: 'reg_a',
        type: 'signal',
        title: 'Signal A',
        observation: 'Observed a steady pulse.',
        trigger: 'listen',
        relatedDiscoveries: ['disc_b'],
        reveals: ['pat_a'],
        prerequisites: [],
        spoilerTier: 0,
      },
      {
        schemaVersion: 1,
        id: 'disc_b',
        region: 'reg_a',
        type: 'structure',
        title: 'Structure B',
        observation: 'Observed carved notches.',
        trigger: 'scan',
        relatedDiscoveries: ['disc_a'],
        reveals: ['pat_a'],
        prerequisites: ['disc_a'],
        spoilerTier: 1,
      },
    ],
    patterns: [
      {
        schemaVersion: 1,
        id: 'pat_a',
        description: 'Shared pulse pattern.',
        spoilerTier: 1,
      },
    ],
    puzzles: [
      {
        schemaVersion: 1,
        id: 'puz_a',
        region: 'reg_a',
        mechanism: 'Three pillars align.',
        explainedBy: ['ins_rev'],
        spoilerTier: 1,
      },
    ],
    insights: [
      {
        schemaVersion: 1,
        id: 'ins_rev',
        title: 'Revelation A',
        statement: 'The pulse and notches share a ratio.',
        supportedBy: ['disc_a', 'disc_b'],
        earnedBy: [
          { kind: 'connection', discoveries: ['disc_a', 'disc_b'] },
          { kind: 'solution', puzzle: 'puz_a' },
        ],
        recontextualizes: [
          { discovery: 'disc_a', annotation: 'The pulse originates from the pillar conduit.' },
        ],
        spoilerTier: 2,
      },
    ],
  };
}

describe('buildMysteryGraph', () => {
  it('encodes all four node kinds, revelation flag and all six edge kinds', () => {
    const bundle = sampleBundle();
    const report = validateContentGraph(bundle);
    const layout = buildMysteryGraph(bundle, report);

    expect(layout.nodes).toHaveLength(5);
    expect(layout.nodes.find((n) => n.id === 'ins_rev')?.isRevelation).toBe(true);
    expect(layout.nodes.find((n) => n.id === 'disc_a')?.isRevelation).toBe(false);

    const edgeKinds = new Set(layout.edges.map((e) => e.kind));
    expect(edgeKinds).toEqual(
      new Set([
        'prerequisite',
        'reveals',
        'supportedBy',
        'earnedBy',
        'recontextualizes',
        'explainedBy',
      ]),
    );
  });

  it('filters nodes and prunes dangling edges', () => {
    const bundle = sampleBundle();
    const layout = buildMysteryGraph(bundle, validateContentGraph(bundle));

    const tier0Only = filterMysteryGraph(layout, {
      regions: null,
      kinds: null,
      tiers: new Set([0]),
      showDeprecated: true,
      issuesOnly: false,
    });

    expect(tier0Only.nodes.map((n) => n.id)).toEqual(['disc_a']);
    expect(tier0Only.edges).toHaveLength(0);
  });

  it('lays out a 250-node graph well inside the 50 ms M3 acceptance budget', () => {
    const discoveries = Array.from({ length: 200 }, (_, i) => ({
      schemaVersion: 1 as const,
      id: `disc_${String(i)}`,
      region: 'reg_a',
      type: 'structure' as const,
      title: `Entry ${String(i)}`,
      observation: 'Neutral observation.',
      trigger: 'scan' as const,
      relatedDiscoveries: [],
      reveals: [`pat_${String(i % 20)}`],
      prerequisites: i > 0 && i % 10 === 0 ? [`disc_${String(i - 1)}`] : [],
      spoilerTier: (i % 4) as 0 | 1 | 2 | 3,
    }));
    const patterns = Array.from({ length: 20 }, (_, i) => ({
      schemaVersion: 1 as const,
      id: `pat_${String(i)}`,
      description: 'Pattern description.',
      spoilerTier: 1 as const,
    }));
    const puzzles = Array.from({ length: 10 }, (_, i) => ({
      schemaVersion: 1 as const,
      id: `puz_${String(i)}`,
      region: 'reg_a',
      mechanism: 'Mechanism description.',
      explainedBy: [`ins_${String(i)}`],
      spoilerTier: 1 as const,
    }));
    const insights = Array.from({ length: 20 }, (_, i) => ({
      schemaVersion: 1 as const,
      id: `ins_${String(i)}`,
      title: `Insight ${String(i)}`,
      statement: 'Realisation text.',
      supportedBy: [`disc_${String(i * 2)}`, `disc_${String(i * 2 + 1)}`],
      earnedBy: [
        {
          kind: 'connection' as const,
          discoveries: [`disc_${String(i * 2)}`, `disc_${String(i * 2 + 1)}`],
        },
      ],
      recontextualizes:
        i % 5 === 0 ? [{ discovery: `disc_${String(i)}`, annotation: 'Updated meaning.' }] : [],
      spoilerTier: 2 as const,
    }));

    const bundle: ContentBundle = {
      ...emptyContentBundle(),
      regions: [
        {
          schemaVersion: 1,
          id: 'reg_a',
          name: 'Region A',
          biome: 'coast',
          bounds: { min: [-64, -16, -64], max: [64, 64, 64] },
          adjacent: [],
        },
      ],
      discoveries,
      patterns,
      puzzles,
      insights,
    };

    const start = performance.now();
    const report = validateContentGraph(bundle);
    const layout = buildMysteryGraph(bundle, report);
    const elapsed = performance.now() - start;

    expect(layout.nodes).toHaveLength(250);
    expect(report.errors).toHaveLength(0);
    expect(elapsed).toBeLessThan(50);
  });

  it('annotates validator overlay counts, cycle edges, and newly added edges', () => {
    const base = sampleBundle();
    const baseLayout = buildMysteryGraph(base, validateContentGraph(base));
    const baselineEdgeKeys = new Set(baseLayout.edges.map((e) => e.key));

    // Introduce a prerequisite cycle (disc_a <-> disc_b) and remove one pattern reveal to trigger lonely-pattern.
    const edited: ContentBundle = {
      ...base,
      discoveries: base.discoveries.map((d) =>
        d.id === 'disc_a'
          ? { ...d, prerequisites: ['disc_b'] }
          : d.id === 'disc_b'
            ? { ...d, reveals: [] }
            : d,
      ),
    };

    const report = validateContentGraph(edited);
    const layout = buildMysteryGraph(edited, report, { baselineEdgeKeys });

    const discA = layout.nodes.find((n) => n.id === 'disc_a');
    const patA = layout.nodes.find((n) => n.id === 'pat_a');
    expect(discA?.errorCount).toBeGreaterThan(0);
    expect(discA?.primaryIssueCode).toBe('prerequisite-cycle');
    expect(patA?.warningCount).toBe(1);
    expect(patA?.primaryIssueCode).toBe('lonely-pattern');

    const cycleEdges = layout.edges.filter((e) => e.isCycle);
    expect(cycleEdges.length).toBe(2);

    const addedEdges = layout.edges.filter((e) => e.isAdded);
    expect(addedEdges.map((e) => `${e.from}->${e.to}`)).toEqual(['disc_b->disc_a']);
  });

  it('filters nodes by case-insensitive ID, region or badge query (T-M3-A3-21)', () => {
    const bundle = sampleBundle();
    const layout = buildMysteryGraph(bundle, validateContentGraph(bundle));

    const byId = filterMysteryGraph(layout, {
      regions: null,
      kinds: null,
      tiers: null,
      showDeprecated: true,
      issuesOnly: false,
      query: 'DISC_B',
    });
    expect(byId.nodes.map((n) => n.id)).toEqual(['disc_b']);

    const byTrigger = filterMysteryGraph(layout, {
      regions: null,
      kinds: null,
      tiers: null,
      showDeprecated: true,
      issuesOnly: false,
      query: 'listen',
    });
    expect(byTrigger.nodes.map((n) => n.id)).toEqual(['disc_a']);
  });
});

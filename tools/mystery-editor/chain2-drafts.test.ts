import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { discoveryId, insightId, puzzleId, type ContentBundle } from '../../src/contracts';
import {
  SimulationClock,
  TypedEventBus,
  createContentService,
  parseContent,
  type ContentFile,
} from '../../src/core';
import { DiscoveryEngine } from '../../src/discovery';
import { validateContentGraph } from '../validators/content-graph';
import { listFiles, repoRoot } from '../validators/fs-utils';
import { M5_PROPOSED_REGIONS } from './m5-regions.test';

const DRAFT_DIR = 'docs/lore/drafts/chain2_silent_city';

const DRAFT_KINDS = [
  'discoveries',
  'patterns',
  'insights',
  'puzzles',
  'creatures',
  'structures',
] as const;

const US_SPELLING_RULES: readonly { pattern: RegExp; hint: string }[] = [
  { pattern: /\btoward\b/i, hint: 'use British English "towards"' },
  { pattern: /\bmeters?\b/i, hint: 'use British English "metre(s)"' },
  { pattern: /\bkilometers?\b/i, hint: 'use British English "kilometre(s)"' },
  { pattern: /\bcolors?\b|\bcolored\b/i, hint: 'use British English "colour(ed)"' },
  { pattern: /\bcenters?\b/i, hint: 'use British English "centre(s)"' },
  { pattern: /\btravelers?\b/i, hint: 'use British English "traveller(s)"' },
  { pattern: /\bstabiliz(?:e|ed|ing)\b/i, hint: 'use British English "stabilis-"' },
  { pattern: /\bharmoniz(?:e|ed|ing)\b/i, hint: 'use British English "harmonis-"' },
  { pattern: /\brecontextualiz(?:e|ed|ing)\b/i, hint: 'use British English "recontextualis-"' },
];

const CONCLUSIVE_RULES: readonly { pattern: RegExp; hint: string }[] = [
  { pattern: /\bproves?\b/i, hint: 'avoid concluding "proves"; describe observable evidence' },
  { pattern: /\bmeans?\s+that\b/i, hint: 'avoid stating what evidence means in observations' },
  { pattern: /\bmust\s+have\s+been\b/i, hint: 'avoid speculative conclusions' },
  {
    pattern: /\b(built|designed|engineered|made)\s+to\b/i,
    hint: 'avoid stating purpose in observations',
  },
  { pattern: /\bin\s+order\s+to\b/i, hint: 'avoid explaining intent in observations' },
  { pattern: /\b(clearly|obviously|undoubtedly)\b/i, hint: 'avoid editorial adverbs' },
  { pattern: /\bancient\s+builders?\b/i, hint: 'do not name builders in raw observations' },
];

function loadCombinedChain1And2(): { bundle: ContentBundle; issues: readonly unknown[] } {
  const mainFiles: ContentFile[] = listFiles(
    'content',
    (p) => p.endsWith('.json') && !p.startsWith('content/regions/'),
  ).map((path) => ({
    path,
    data: JSON.parse(readFileSync(join(repoRoot, path), 'utf8')) as unknown,
  }));

  const regionFiles: ContentFile[] = M5_PROPOSED_REGIONS.map((region) => ({
    path: `content/regions/${region.id}.json`,
    data: region,
  }));

  const draftFiles: ContentFile[] = DRAFT_KINDS.map((kind) => ({
    path: `content/${kind}/silent_city.json`,
    data: JSON.parse(readFileSync(join(repoRoot, DRAFT_DIR, `${kind}.json`), 'utf8')) as unknown,
  }));

  return parseContent([...regionFiles, ...mainFiles, ...draftFiles], 'main');
}

describe('Chain 2 Silent City content drafts (T-M5-A3-02)', () => {
  it('parses cleanly against v1 schemas and passes validateContentGraph strictly (0 errors, 0 warnings)', () => {
    const { bundle, issues } = loadCombinedChain1And2();
    expect(issues).toEqual([]);

    expect(bundle.regions).toHaveLength(6);
    expect(bundle.discoveries.filter((d) => d.region === 'silent_city')).toHaveLength(18);
    expect(bundle.discoveries).toHaveLength(53);
    expect(bundle.patterns).toHaveLength(10);
    expect(bundle.insights).toHaveLength(9);
    expect(bundle.puzzles).toHaveLength(4);
    expect(bundle.creatures).toHaveLength(9);
    expect(bundle.structures).toHaveLength(17);

    const report = validateContentGraph(bundle);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(report.reachableDiscoveries.size).toBe(53);
    expect(report.reachableInsights.size).toBe(9);
  });

  it('keeps every Silent City discovery and structure inside silent_city D-020 bounds', () => {
    const { bundle } = loadCombinedChain1And2();
    const city = bundle.regions.find((r) => r.id === 'silent_city');
    expect(city).toBeDefined();
    if (!city) return;
    const { min, max } = city.bounds;

    for (const d of bundle.discoveries.filter((entry) => entry.region === 'silent_city')) {
      expect(d.location, `${d.id} has location`).toBeDefined();
      if (!d.location) continue;
      const [x, y, z] = d.location.position;
      expect(x, `${d.id} X inside silent_city`).toBeGreaterThanOrEqual(min[0]);
      expect(x, `${d.id} X inside silent_city`).toBeLessThanOrEqual(max[0]);
      expect(y, `${d.id} Y inside silent_city`).toBeGreaterThanOrEqual(min[1]);
      expect(y, `${d.id} Y inside silent_city`).toBeLessThanOrEqual(max[1]);
      expect(z, `${d.id} Z inside silent_city`).toBeGreaterThanOrEqual(min[2]);
      expect(z, `${d.id} Z inside silent_city`).toBeLessThanOrEqual(max[2]);
    }

    for (const s of bundle.structures.filter((entry) => entry.region === 'silent_city')) {
      expect(s.position, `${s.id} has position`).toBeDefined();
      if (!s.position) continue;
      const [x, y, z] = s.position;
      expect(x, `${s.id} X inside silent_city`).toBeGreaterThanOrEqual(min[0]);
      expect(x, `${s.id} X inside silent_city`).toBeLessThanOrEqual(max[0]);
      expect(y, `${s.id} Y inside silent_city`).toBeGreaterThanOrEqual(min[1]);
      expect(y, `${s.id} Y inside silent_city`).toBeLessThanOrEqual(max[1]);
      expect(z, `${s.id} Z inside silent_city`).toBeGreaterThanOrEqual(min[2]);
      expect(z, `${s.id} Z inside silent_city`).toBeLessThanOrEqual(max[2]);
    }
  });

  it('maintains symmetric within-region relatedDiscoveries and globally unique insight connection sets', () => {
    const { bundle } = loadCombinedChain1And2();
    const cityDiscoveries = new Map(
      bundle.discoveries.filter((d) => d.region === 'silent_city').map((d) => [d.id, d]),
    );

    for (const d of cityDiscoveries.values()) {
      for (const rel of d.relatedDiscoveries) {
        const peer = cityDiscoveries.get(rel);
        if (!peer) continue; // Cross-region link into live M4 content; reciprocated on M5 promotion.
        expect(
          peer.relatedDiscoveries,
          `${d.id} -> ${rel} should be symmetric inside silent_city`,
        ).toContain(d.id);
      }
    }

    const seenConnections = new Map<string, string>();
    for (const ins of bundle.insights) {
      const support = new Set(ins.supportedBy);
      for (const trig of ins.earnedBy) {
        if (trig.kind !== 'connection') continue;
        for (const id of trig.discoveries) {
          expect(support.has(id), `${ins.id}: connection member ${id} must be in supportedBy`).toBe(
            true,
          );
        }
        const key = [...trig.discoveries].sort().join('|');
        const owner = seenConnections.get(key);
        expect(owner, `connection [${key}] collides between ${owner ?? ''} and ${ins.id}`).toBe(
          undefined,
        );
        seenConnections.set(key, ins.id);
      }
    }
  });

  it('earns every Chain 2 insight route in DiscoveryEngine and round-trips save/restore', () => {
    const { bundle } = loadCombinedChain1And2();
    const content = createContentService(bundle);
    const chain2InsightIds = [
      'ins_no_one_lived_here',
      'ins_city_structural_harness',
      'ins_crust_thickening_eras',
      'ins_external_constant_drift',
    ];

    // Verify depth-1 prerequisite on city_steady_fundamental_bar.
    const prereqCheck = new DiscoveryEngine({
      content,
      bus: new TypedEventBus(),
      clock: new SimulationClock(),
    });
    expect(prereqCheck.record(discoveryId('city_steady_fundamental_bar'))).toBe(false);
    expect(prereqCheck.record(discoveryId('basin_subterranean_hum'))).toBe(true);
    expect(prereqCheck.record(discoveryId('city_steady_fundamental_bar'))).toBe(true);

    for (const targetId of chain2InsightIds) {
      const def = bundle.insights.find((i) => i.id === targetId);
      expect(def).toBeDefined();
      if (!def) continue;

      for (const trig of def.earnedBy) {
        const engine = new DiscoveryEngine({
          content,
          bus: new TypedEventBus(),
          clock: new SimulationClock(),
        });

        if (trig.kind === 'connection') {
          engine.record(discoveryId('basin_subterranean_hum'));
          for (const d of trig.discoveries) {
            expect(engine.record(discoveryId(d))).toBe(true);
          }
          expect(engine.proposeConnection(trig.discoveries.map((d) => discoveryId(d)))).toBe(
            insightId(targetId),
          );
        } else if (trig.kind === 'solution') {
          expect(engine.notifyPuzzleSolved(puzzleId(trig.puzzle))).toContain(insightId(targetId));
        }

        expect(engine.hasInsight(insightId(targetId))).toBe(true);

        if (targetId === 'ins_city_structural_harness') {
          expect(def.recontextualizes.map((r) => r.discovery)).toEqual(['basin_compact_horizon']);
          const captured = engine.saveProvider().capture();
          const restored = new DiscoveryEngine({
            content,
            bus: new TypedEventBus(),
            clock: new SimulationClock(),
          });
          restored.saveProvider().restore(captured);
          expect(restored.hasInsight(insightId(targetId))).toBe(true);
        }
      }
    }
  });

  it('uses British English and Pillar 2 neutral observations across all Chain 2 texts', () => {
    const { bundle } = loadCombinedChain1And2();
    const cityDiscoveries = bundle.discoveries.filter((d) => d.region === 'silent_city');
    const cityInsights = bundle.insights.filter((i) =>
      [
        'ins_no_one_lived_here',
        'ins_city_structural_harness',
        'ins_crust_thickening_eras',
        'ins_external_constant_drift',
      ].includes(i.id),
    );

    const allTexts: { id: string; field: string; text: string }[] = [];
    for (const d of cityDiscoveries) {
      allTexts.push({ id: d.id, field: 'title', text: d.title });
      allTexts.push({ id: d.id, field: 'observation', text: d.observation });
      expect(d.observation.trim().endsWith('.'), `${d.id} ends with full stop`).toBe(true);
      expect(d.observation.length, `${d.id} stays concise`).toBeLessThanOrEqual(340);
      for (const rule of CONCLUSIVE_RULES) {
        expect(rule.pattern.test(d.observation), `${d.id}: ${rule.hint}`).toBe(false);
      }
    }
    for (const ins of cityInsights) {
      allTexts.push({ id: ins.id, field: 'title', text: ins.title });
      allTexts.push({ id: ins.id, field: 'statement', text: ins.statement });
      for (const recon of ins.recontextualizes) {
        allTexts.push({
          id: `${ins.id}->${recon.discovery}`,
          field: 'annotation',
          text: recon.annotation,
        });
      }
    }

    for (const entry of allTexts) {
      for (const rule of US_SPELLING_RULES) {
        expect(rule.pattern.test(entry.text), `${entry.id}.${entry.field}: ${rule.hint}`).toBe(
          false,
        );
      }
    }
  });
});

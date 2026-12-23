import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { discoveryId, insightId, puzzleId } from '../../src/contracts';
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

function loadMainBundle() {
  const files: ContentFile[] = listFiles('content', (p) => p.endsWith('.json')).map((path) => ({
    path,
    data: JSON.parse(readFileSync(join(repoRoot, path), 'utf8')) as unknown,
  }));
  return parseContent(files, 'main');
}

describe('the story', () => {
  it('passes schema and strict mystery-graph validation with zero errors or warnings', () => {
    const { bundle, issues } = loadMainBundle();
    expect(issues).toEqual([]);
    const report = validateContentGraph(bundle);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
  });

  it('maintains symmetric relatedDiscoveries links across the main content bundle', () => {
    const { bundle } = loadMainBundle();
    const byId = new Map(bundle.discoveries.map((d) => [d.id, d]));
    for (const d of bundle.discoveries) {
      for (const related of d.relatedDiscoveries) {
        const peer = byId.get(related);
        expect(peer, `${d.id} related discovery ${related} exists`).toBeDefined();
        expect(
          peer?.relatedDiscoveries.includes(d.id),
          `${related} should reciprocally reference ${d.id}`,
        ).toBe(true);
      }
    }
  });

  it('allows earning every insight via each authored connection and solution route', () => {
    const { bundle } = loadMainBundle();
    const content = createContentService(bundle);
    const discById = new Map(bundle.discoveries.map((d) => [d.id, d]));

    const recordWithPrereqs = (engine: DiscoveryEngine, id: string): void => {
      if (engine.isRecorded(discoveryId(id))) return;
      const def = discById.get(id);
      expect(def, `discovery ${id} exists`).toBeDefined();
      for (const pre of def?.prerequisites ?? []) recordWithPrereqs(engine, pre);
      expect(engine.record(discoveryId(id)), `record ${id}`).toBe(true);
    };

    expect(bundle.discoveries.length).toBeGreaterThanOrEqual(29);
    expect(bundle.puzzles.length).toBeGreaterThanOrEqual(2);
    expect(bundle.insights.length).toBeGreaterThanOrEqual(5);

    const rev1 = bundle.insights.find((i) => i.id === 'ins_rev1_downward_instrument');
    expect(rev1, 'First Revelation exists').toBeDefined();
    expect(rev1?.recontextualizes).toHaveLength(5);
    for (const recon of rev1?.recontextualizes ?? []) {
      expect(discById.get(recon.discovery)?.region).toBe('arrival_basin');
    }

    for (const def of bundle.insights) {
      if (def.deprecated) continue;
      for (const trigger of def.earnedBy) {
        const engine = new DiscoveryEngine({
          content,
          bus: new TypedEventBus(),
          clock: new SimulationClock(),
        });
        if (trigger.kind === 'connection') {
          for (const d of trigger.discoveries) recordWithPrereqs(engine, d);
          expect(engine.proposeConnection(trigger.discoveries.map((d) => discoveryId(d)))).toBe(
            insightId(def.id),
          );
        } else if (trigger.kind === 'solution') {
          // Knowledge-free: the puzzle solution works with zero prior discoveries/insights.
          expect(engine.notifyPuzzleSolved(puzzleId(trigger.puzzle))).toContain(insightId(def.id));
        }
        expect(engine.hasInsight(insightId(def.id))).toBe(true);
      }
    }
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseContent, type ContentFile } from '../../src/core';
import { validateContentGraph } from '../validators/content-graph';
import { listFiles, repoRoot } from '../validators/fs-utils';

const US_SPELLING =
  /\b(toward|meters?|kilometers?|colors?|colored|centers?|travelers?|stabiliz\w+|harmoniz\w+|recontextualiz\w+)\b/i;

const CONCLUSIVE_PHRASING =
  /\b(proves?|means?\s+that|must\s+have\s+been|(?:built|designed|engineered|made)\s+to|in\s+order\s+to|clearly|obviously|undoubtedly|ancient\s+builders?)\b/i;

function loadMainBundle() {
  const files: ContentFile[] = listFiles('content', (p) => p.endsWith('.json')).map((path) => ({
    path,
    data: JSON.parse(readFileSync(join(repoRoot, path), 'utf8')) as unknown,
  }));
  return parseContent(files, 'main');
}

describe('Chain 1 story slice opening and goal lines (T-M3-A3-23, T-M3-A3-25)', () => {
  it('passes schema and strict mystery-graph validation with zero errors or warnings', () => {
    const { bundle, issues } = loadMainBundle();
    expect(issues).toEqual([]);
    const report = validateContentGraph(bundle);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
  });

  it('provides an opening sequence, arrival cards, 4 chapters and ordered goal lines across both slice regions', () => {
    const { bundle } = loadMainBundle();
    const slice = (bundle.story ?? []).find((s) => s.id === 'story_chain1_slice');
    expect(slice).toBeDefined();
    if (!slice) return;

    expect(slice.opening.beats.length).toBeGreaterThanOrEqual(3);
    expect(slice.arrivalCards.map((c) => c.region)).toEqual(['arrival_basin', 'submerged_ruins']);
    expect(slice.chapters.map((c) => c.number)).toEqual([1, 2, 3, 4]);
    expect(slice.goals.length).toBeGreaterThanOrEqual(8);

    // Orders are strictly sequential starting at 1 and firstGoal is the first step.
    expect(slice.goals.map((g) => g.order)).toEqual(slice.goals.map((_, i) => i + 1));
    expect(slice.opening.firstGoal).toBe(slice.goals[0]?.id);
  });

  it('keeps opening beats and goal lines in British English and free of conclusions (Pillar 2)', () => {
    const { bundle } = loadMainBundle();
    const slice = (bundle.story ?? []).find((s) => s.id === 'story_chain1_slice');
    expect(slice).toBeDefined();
    if (!slice) return;

    for (const beat of slice.opening.beats) {
      expect(US_SPELLING.test(beat.text), `${beat.id} British English`).toBe(false);
      expect(CONCLUSIVE_PHRASING.test(beat.text), `${beat.id} observation only`).toBe(false);
    }

    for (const goal of slice.goals) {
      expect(US_SPELLING.test(goal.prompt), `${goal.id}.prompt British English`).toBe(false);
      expect(CONCLUSIVE_PHRASING.test(goal.prompt), `${goal.id}.prompt no conclusion`).toBe(false);
      if (goal.detail) {
        expect(US_SPELLING.test(goal.detail), `${goal.id}.detail British English`).toBe(false);
        expect(CONCLUSIVE_PHRASING.test(goal.detail), `${goal.id}.detail no conclusion`).toBe(
          false,
        );
      }
    }
  });

  it('places at least 15 grounded story moments across both regions covering read, listen and witness (T-M3-A3-24)', () => {
    const { bundle } = loadMainBundle();
    const moments = bundle.discoveries.filter((d) => !d.deprecated && d.storyMoment);
    expect(moments.length).toBeGreaterThanOrEqual(15);

    const byRegion = new Map<string, number>();
    const byKind = new Map<string, number>();
    const orders: number[] = [];

    for (const d of moments) {
      expect(d.location, `${d.id} story moment must be grounded with a location`).toBeDefined();
      const sm = d.storyMoment;
      if (!sm) continue;
      byRegion.set(d.region, (byRegion.get(d.region) ?? 0) + 1);
      byKind.set(sm.kind, (byKind.get(sm.kind) ?? 0) + 1);
      orders.push(sm.order);
      expect(US_SPELLING.test(sm.body), `${d.id}.storyMoment.body British English`).toBe(false);
      expect(CONCLUSIVE_PHRASING.test(sm.body), `${d.id}.storyMoment.body observation only`).toBe(
        false,
      );
      expect(sm.body.trim().endsWith('.'), `${d.id}.storyMoment.body ends with full stop`).toBe(
        true,
      );
    }

    expect(byRegion.get('arrival_basin') ?? 0).toBeGreaterThanOrEqual(8);
    expect(byRegion.get('submerged_ruins') ?? 0).toBeGreaterThanOrEqual(7);
    expect(byKind.get('read') ?? 0).toBeGreaterThanOrEqual(3);
    expect(byKind.get('listen') ?? 0).toBeGreaterThanOrEqual(4);
    expect(byKind.get('witness') ?? 0).toBeGreaterThanOrEqual(6);

    orders.sort((a, b) => a - b);
    expect(orders).toEqual(orders.map((_, i) => i + 1));
  });

  it('binds equipment grants strictly to physical discoveries across all three capabilities (T-M3-A3-28)', () => {
    const { bundle } = loadMainBundle();
    const slice = (bundle.story ?? []).find((s) => s.id === 'story_chain1_slice');
    expect(slice).toBeDefined();
    if (!slice) return;

    const liveDiscoveries = new Set(
      bundle.discoveries.filter((d) => !d.deprecated).map((d) => d.id),
    );
    expect(slice.equipmentGrants.length).toBeGreaterThanOrEqual(3);
    expect(new Set(slice.equipmentGrants.map((g) => g.capability))).toEqual(
      new Set(['signal_range', 'dive_depth', 'dive_light']),
    );
    for (const grant of slice.equipmentGrants) {
      expect(liveDiscoveries.has(grant.discovery), `${grant.id} must bind a live discovery`).toBe(
        true,
      );
      expect(US_SPELLING.test(grant.description), `${grant.id}.description British English`).toBe(
        false,
      );
      expect(
        CONCLUSIVE_PHRASING.test(grant.description),
        `${grant.id}.description no conclusion`,
      ).toBe(false);
    }
  });

  it('stages the first revelation at the second-region sluice with beats and Arrival Basin recontextualisations (T-M3-A3-26)', () => {
    const { bundle } = loadMainBundle();
    const slice = (bundle.story ?? []).find((s) => s.id === 'story_chain1_slice');
    expect(slice?.revelation).toBeDefined();
    const rev = slice?.revelation;
    if (!rev) return;

    expect(rev.region).toBe('submerged_ruins');
    expect(rev.insight).toBe('ins_rev1_downward_instrument');
    expect(rev.puzzle).toBe('puz_ruins_resonance_sluice');
    expect(rev.beats.length).toBeGreaterThanOrEqual(3);
    for (const beat of rev.beats) {
      expect(US_SPELLING.test(beat.text), `${beat.id} British English`).toBe(false);
    }

    const insight = bundle.insights.find((i) => i.id === rev.insight);
    expect(insight).toBeDefined();
    expect(insight?.recontextualizes.length).toBeGreaterThanOrEqual(5);
    expect(insight?.earnedBy.length).toBeGreaterThanOrEqual(9);
  });

  it('assigns every live slice discovery to a valid chapter matching its story moment (T-M3-A3-27)', () => {
    const { bundle } = loadMainBundle();
    const slice = (bundle.story ?? []).find((s) => s.id === 'story_chain1_slice');
    expect(slice).toBeDefined();
    if (!slice) return;

    const validChapters = new Set(slice.chapters.map((c) => c.number));
    const sliceRegions = new Set(slice.regions);
    const active = bundle.discoveries.filter((d) => !d.deprecated && sliceRegions.has(d.region));
    expect(active.length).toBeGreaterThanOrEqual(29);

    for (const d of active) {
      expect(d.chapter, `${d.id} must be assigned a chapter`).toBeDefined();
      if (d.chapter !== undefined) {
        expect(validChapters.has(d.chapter), `${d.id} chapter ${String(d.chapter)} exists`).toBe(
          true,
        );
      }
      if (d.storyMoment) {
        expect(d.chapter, `${d.id} chapter matches storyMoment.chapter`).toBe(
          d.storyMoment.chapter,
        );
      }
    }
  });
});

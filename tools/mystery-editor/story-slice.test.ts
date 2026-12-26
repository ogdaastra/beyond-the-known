import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { discoveryId, insightId } from '../../src/contracts';
import {
  createContentService,
  parseContent,
  SimulationClock,
  TypedEventBus,
  type ContentFile,
} from '../../src/core';
import { DiscoveryEngine } from '../../src/discovery';
import { marks } from '../../src/world/marks';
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

describe('Chain 1 story slice opening and questions', () => {
  it('passes schema and strict mystery-graph validation with zero errors or warnings', () => {
    const { bundle, issues } = loadMainBundle();
    expect(issues).toEqual([]);
    const report = validateContentGraph(bundle);
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
  });

  it('asks open questions that share no order, over layers of the sea', () => {
    const { bundle } = loadMainBundle();
    const slice = bundle.story?.[0];
    expect(slice?.opening.beats.length).toBeGreaterThanOrEqual(3);
    expect(slice?.threads.length).toBeGreaterThanOrEqual(10);
    // Bare suit, pressure suit, trench suit, fathom suit, and one more for each way further down.
    expect(slice?.depths.map(({ to }) => to)).toEqual([28, 50, 140, 330, 560, 690, 820]);
    // Nothing has to be found before anything else can be.
    expect(bundle.discoveries.filter((d) => d.prerequisites.length)).toEqual([]);
    // Whatever tells part of the story belongs to one of the questions.
    const known = new Set(
      slice?.threads.flatMap(({ leads, also }) => [...leads.map((l) => l.discovery), ...also]),
    );
    const loose = bundle.discoveries.filter(
      (d) => !d.deprecated && d.storyMoment && !known.has(d.id),
    );
    expect(loose.map((d) => d.id)).toEqual([]);
  });

  it('shows that they took turns within reach of a bare suit, in any order', () => {
    const { bundle } = loadMainBundle();
    const content = createContentService(bundle);
    const engine = () =>
      new DiscoveryEngine({ content, bus: new TypedEventBus(), clock: new SimulationClock() });
    const turns = insightId('ins_taken_in_turns');
    const near = bundle.insights
      .find(({ id }) => id === turns)
      ?.supportedBy.filter((id) => {
        const y = content.discovery(discoveryId(id))?.location?.position[1] ?? 0;
        return y < 0 && y > -28;
      });
    expect(near).toHaveLength(3);
    for (const first of near ?? [])
      for (const then of near ?? []) {
        if (first === then) continue;
        const found = engine();
        found.record(discoveryId(first));
        expect(found.hasInsight(turns)).toBe(false);
        found.record(discoveryId(then));
        expect(found.hasInsight(turns)).toBe(true);
      }
    // Somebody whose save is older has worked it out from what they found further down.
    const old = engine();
    const found = (discovery: string) => ({ discovery, playtimeSeconds: 60 });
    old.saveProvider().restore({
      discoveries: [found('expanse_watch_tally'), found('city_vault_ledger')],
      insights: [{ insight: 'ins_no_one_lived_here', via: 'connection', playtimeSeconds: 60 }],
    });
    expect(old.hasInsight(turns)).toBe(true);
    expect(old.hasInsight(insightId('ins_no_one_lived_here'))).toBe(true);
    // The tally further down is in rows of fifteen, one stroke for each of them.
    expect(Object.keys(marks)).toHaveLength(15);
  });

  it('keeps opening beats and questions in British English and free of conclusions (Pillar 2)', () => {
    const { bundle } = loadMainBundle();
    const slice = (bundle.story ?? []).find((s) => s.id === 'story_chain1_slice');
    expect(slice).toBeDefined();
    if (!slice) return;

    for (const beat of slice.opening.beats) {
      expect(US_SPELLING.test(beat.text), `${beat.id} British English`).toBe(false);
      expect(CONCLUSIVE_PHRASING.test(beat.text), `${beat.id} observation only`).toBe(false);
    }

    for (const { id, title, question, leads } of slice.threads)
      for (const text of [title, question, ...leads.map((lead) => lead.text)]) {
        expect(US_SPELLING.test(text), `${id} British English: ${text}`).toBe(false);
        expect(CONCLUSIVE_PHRASING.test(text), `${id} no conclusion: ${text}`).toBe(false);
      }
  });

  it('places at least 15 grounded story moments across both regions covering read, listen and witness', () => {
    const { bundle } = loadMainBundle();
    const moments = bundle.discoveries.filter((d) => !d.deprecated && d.storyMoment);
    expect(moments.length).toBeGreaterThanOrEqual(15);

    const byRegion = new Map<string, number>();
    const byKind = new Map<string, number>();

    for (const d of moments) {
      expect(d.location, `${d.id} story moment must be grounded with a location`).toBeDefined();
      const sm = d.storyMoment;
      if (!sm) continue;
      byRegion.set(d.region, (byRegion.get(d.region) ?? 0) + 1);
      byKind.set(sm.kind, (byKind.get(sm.kind) ?? 0) + 1);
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
  });

  it('binds equipment grants strictly to physical discoveries across all three capabilities', () => {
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
      for (const id of grant.discoveries)
        expect(liveDiscoveries.has(id), `${grant.id} must bind live discoveries`).toBe(true);
      expect(US_SPELLING.test(grant.description), `${grant.id}.description British English`).toBe(
        false,
      );
      expect(
        CONCLUSIVE_PHRASING.test(grant.description),
        `${grant.id}.description no conclusion`,
      ).toBe(false);
    }
  });

  it('stages the first revelation at the second-region sluice with beats and Arrival Basin recontextualisations', () => {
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
  });
});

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
});

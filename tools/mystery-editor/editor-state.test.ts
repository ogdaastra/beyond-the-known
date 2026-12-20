import { describe, expect, it } from 'vitest';
import type { ContentFile } from '../../src/core/content';
import { MysteryEditorState } from './editor-state';

function fixtureFiles(): ContentFile[] {
  return [
    {
      path: 'content/regions/reg_a.json',
      data: {
        schemaVersion: 1,
        id: 'reg_a',
        name: 'Region A',
        biome: 'coast',
        bounds: { min: [-64, -16, -64], max: [64, 64, 64] },
        adjacent: [],
      },
    },
    {
      path: 'content/discoveries/reg_a.json',
      data: [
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
        {
          schemaVersion: 1,
          id: 'disc_c',
          region: 'reg_a',
          type: 'location',
          title: 'Ridge C',
          observation: 'Observed stepped rock strata.',
          trigger: 'scan',
          relatedDiscoveries: [],
          reveals: ['pat_a'],
          prerequisites: [],
          spoilerTier: 0,
        },
      ],
    },
    {
      path: 'content/patterns/core.json',
      data: [
        {
          schemaVersion: 1,
          id: 'pat_a',
          description: 'Shared pulse pattern.',
          spoilerTier: 1,
        },
      ],
    },
    {
      path: 'content/puzzles/reg_a.json',
      data: {
        schemaVersion: 1,
        id: 'puz_a',
        region: 'reg_a',
        mechanism: 'Three pillars align.',
        explainedBy: ['ins_rev'],
        spoilerTier: 1,
      },
    },
    {
      path: 'content/insights/reg_a.json',
      data: {
        schemaVersion: 1,
        id: 'ins_rev',
        title: 'Insight A',
        statement: 'The pulse and notches share a ratio.',
        supportedBy: ['disc_a', 'disc_b'],
        earnedBy: [{ kind: 'connection', discoveries: ['disc_a', 'disc_b'] }],
        recontextualizes: [
          { discovery: 'disc_a', annotation: 'The pulse originates from the conduit.' },
        ],
        spoilerTier: 2,
      },
    },
  ];
}

describe('MysteryEditorState', () => {
  it('starts clean with zero dirty files and strict-clean validator status', () => {
    const editor = new MysteryEditorState(fixtureFiles(), 'main');

    expect(editor.schemaIssues).toHaveLength(0);
    expect(editor.dirtyFiles()).toHaveLength(0);
    expect(editor.canUndo).toBe(false);
    expect(editor.canRedo).toBe(false);
    expect(editor.sourcePathOf('disc_a')).toBe('content/discoveries/reg_a.json');
    expect(editor.sourcePathOf('puz_a')).toBe('content/puzzles/reg_a.json');
    expect(editor.validatorDelta()).toEqual({
      baselineErrors: 0,
      baselineWarnings: 0,
      currentErrors: 0,
      currentWarnings: 0,
      errorDelta: 0,
      warningDelta: 0,
    });
  });

  it('detects a newly introduced prerequisite cycle in validatorDelta and clears it on undo', () => {
    const editor = new MysteryEditorState(fixtureFiles(), 'main');

    // disc_b already depends on disc_a; making disc_a depend on disc_b creates a cycle.
    expect(editor.addDiscoveryPrerequisite('disc_a', 'disc_b')).toBe(true);
    expect(editor.dirtyFiles().map((f) => f.path)).toEqual(['content/discoveries/reg_a.json']);
    expect(editor.report.errors.some((e) => e.code === 'prerequisite-cycle')).toBe(true);
    expect(editor.validatorDelta().errorDelta).toBeGreaterThan(0);

    // Undo restores clean state and clears dirty files.
    expect(editor.undo()).toBe(true);
    expect(editor.dirtyFiles()).toHaveLength(0);
    expect(editor.report.errors).toHaveLength(0);
    expect(editor.validatorDelta().errorDelta).toBe(0);

    // Redo reapplies the edit cleanly.
    expect(editor.redo()).toBe(true);
    expect(editor.report.errors.some((e) => e.code === 'prerequisite-cycle')).toBe(true);

    // Revert restores baseline cleanly and pushes onto undo history.
    expect(editor.revertAll()).toBe(true);
    expect(editor.dirtyFiles()).toHaveLength(0);
    expect(editor.canUndo).toBe(true);
  });

  it('edits discovery patterns, symmetric/asymmetric related links, and reflects lonely-pattern warnings', () => {
    const editor = new MysteryEditorState(fixtureFiles(), 'main');

    expect(editor.removeDiscoveryPattern('disc_b', 'pat_a')).toBe(true);
    expect(editor.removeDiscoveryPattern('disc_c', 'pat_a')).toBe(true);
    expect(editor.report.warnings.some((w) => w.code === 'lonely-pattern')).toBe(true);
    expect(editor.report.warnings.some((w) => w.code === 'isolated-discovery')).toBe(true);
    expect(editor.validatorDelta().warningDelta).toBe(2);

    expect(editor.addDiscoveryPattern('disc_b', 'pat_a')).toBe(true);
    expect(editor.report.warnings.some((w) => w.code === 'lonely-pattern')).toBe(false);
    expect(editor.validatorDelta().warningDelta).toBe(1);

    // Symmetric related link updates both entries.
    expect(editor.addDiscoveryRelated('disc_a', 'disc_c', true)).toBe(true);
    const discA = editor.bundle.discoveries.find((d) => d.id === 'disc_a');
    const discC = editor.bundle.discoveries.find((d) => d.id === 'disc_c');
    expect(discA?.relatedDiscoveries).toContain('disc_c');
    expect(discC?.relatedDiscoveries).toContain('disc_a');

    // Asymmetric removal removes only one direction.
    expect(editor.removeDiscoveryRelated('disc_a', 'disc_c', false)).toBe(true);
    const discAAfter = editor.bundle.discoveries.find((d) => d.id === 'disc_a');
    const discCAfter = editor.bundle.discoveries.find((d) => d.id === 'disc_c');
    expect(discAAfter?.relatedDiscoveries).not.toContain('disc_c');
    expect(discCAfter?.relatedDiscoveries).toContain('disc_a');

    // Self-related link is rejected.
    expect(editor.addDiscoveryRelated('disc_a', 'disc_a', true)).toBe(false);
  });

  it('edits puzzle and insight links while enforcing schema floors and preserving file shape', () => {
    const editor = new MysteryEditorState(fixtureFiles(), 'main');

    // Puzzle explainedBy (non-gating, D-006)
    expect(editor.removePuzzleExplainedBy('puz_a', 'ins_rev')).toBe(true);
    expect(editor.bundle.puzzles[0]?.explainedBy).toEqual([]);
    expect(editor.addPuzzleExplainedBy('puz_a', 'ins_rev')).toBe(true);
    expect(editor.bundle.puzzles[0]?.explainedBy).toEqual(['ins_rev']);

    // Insight supportedBy (cannot drop last member)
    expect(editor.addInsightSupportedBy('ins_rev', 'disc_c')).toBe(true);
    expect(editor.removeInsightSupportedBy('ins_rev', 'disc_b')).toBe(true);
    expect(editor.removeInsightSupportedBy('ins_rev', 'disc_c')).toBe(true);
    expect(editor.removeInsightSupportedBy('ins_rev', 'disc_a')).toBe(false);

    // Insight triggers (cannot drop last trigger)
    expect(editor.removeInsightTrigger('ins_rev', 0)).toBe(false);
    expect(editor.addInsightTrigger('ins_rev', { kind: 'solution', puzzle: 'puz_a' })).toBe(true);
    expect(editor.addInsightTrigger('ins_rev', { kind: 'solution', puzzle: 'puz_a' })).toBe(false);
    expect(editor.removeInsightTrigger('ins_rev', 1)).toBe(true);

    // Insight recontextualizes upsert + update + remove
    expect(editor.upsertInsightRecontextualizes('ins_rev', 'disc_c', 'New meaning.')).toBe(true);
    expect(editor.upsertInsightRecontextualizes('ins_rev', 'disc_c', 'Updated meaning.')).toBe(
      true,
    );
    expect(
      editor.bundle.insights[0]?.recontextualizes.find((r) => r.discovery === 'disc_c')?.annotation,
    ).toBe('Updated meaning.');
    expect(editor.removeInsightRecontextualizes('ins_rev', 'disc_c')).toBe(true);

    // Single-object insight file preserves object shape in prepareWriteBack()
    const prepared = editor.prepareWriteBack();
    expect(prepared.ok).toBe(true);
    if (prepared.ok) {
      const insightFile = prepared.files.find((f) => f.path === 'content/insights/reg_a.json');
      expect(insightFile).toBeDefined();
      const parsed = JSON.parse(insightFile?.json ?? 'null') as unknown;
      expect(Array.isArray(parsed)).toBe(false);
    }

    // markSaved() resets dirty files and baseline report
    editor.markSaved();
    expect(editor.dirtyFiles()).toHaveLength(0);
  });

  it('blocks prepareWriteBack when a file contains schema-invalid data', () => {
    const files = fixtureFiles();
    const first = files[1];
    if (first && Array.isArray(first.data)) {
      const broken = first.data[0] as Record<string, unknown>;
      broken['spoilerTier'] = 99;
    }
    const editor = new MysteryEditorState(files, 'main');
    expect(editor.addDiscoveryPrerequisite('disc_c', 'disc_a')).toBe(true);

    const prepared = editor.prepareWriteBack();
    expect(prepared.ok).toBe(false);
    if (!prepared.ok) {
      expect(prepared.errors.some((e) => e.includes('content/discoveries/reg_a.json'))).toBe(true);
    }
  });

  it('edits discovery and insight wording in place with undo/redo and repairs asymmetric links (T-M3-A3-21)', () => {
    const editor = new MysteryEditorState(fixtureFiles(), 'main');

    expect(
      editor.updateDiscoveryText('disc_a', {
        title: 'Refined Signal A',
        observation: 'Observed a steady twelve-second pulse.',
      }),
    ).toBe(true);
    expect(editor.bundle.discoveries.find((d) => d.id === 'disc_a')?.title).toBe(
      'Refined Signal A',
    );
    expect(editor.updateDiscoveryText('disc_a', { title: '   ' })).toBe(false);

    expect(
      editor.updateInsightText('ins_rev', {
        statement: 'The pulse and carved notches share a single ratio.',
      }),
    ).toBe(true);
    expect(editor.bundle.insights.find((i) => i.id === 'ins_rev')?.statement).toContain(
      'single ratio',
    );

    // Introduce an asymmetric link and repair it in one undoable batch.
    expect(editor.addDiscoveryRelated('disc_a', 'disc_c', false)).toBe(true);
    expect(
      editor.bundle.discoveries.find((d) => d.id === 'disc_c')?.relatedDiscoveries,
    ).not.toContain('disc_a');

    expect(editor.fixAllAsymmetricLinks()).toBe(1);
    expect(editor.bundle.discoveries.find((d) => d.id === 'disc_c')?.relatedDiscoveries).toContain(
      'disc_a',
    );
    expect(editor.fixAllAsymmetricLinks()).toBe(0);

    expect(editor.prepareWriteBack().ok).toBe(true);
    expect(editor.undo()).toBe(true);
    expect(
      editor.bundle.discoveries.find((d) => d.id === 'disc_c')?.relatedDiscoveries,
    ).not.toContain('disc_a');
  });
});

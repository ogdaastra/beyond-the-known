import { describe, expect, it } from 'vitest';
import { emptyContentBundle, type ContentBundle } from '../../src/contracts';
import { validateContentGraph } from '../validators/content-graph';
import {
  auditAuthoringHygiene,
  buildCoordinatorMarkdownReport,
  buildStructuralSummary,
  maskSpoilerText,
} from './summary';

describe('mystery-editor structural summary (D-012)', () => {
  it('reports structural counts and validator codes without leaking lore text', () => {
    const secretObservation = 'TOP_SECRET_OBSERVATION_TEXT';
    const secretStatement = 'TOP_SECRET_REVELATION_STATEMENT';
    const secretMechanism = 'TOP_SECRET_MECHANISM_SOLUTION';
    const secretAnnotation = 'TOP_SECRET_RECONTEXT_ANNOTATION';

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
      discoveries: [
        {
          schemaVersion: 1,
          id: 'disc_one',
          region: 'reg_a',
          type: 'signal',
          title: 'Secret Title',
          observation: secretObservation,
          trigger: 'listen',
          relatedDiscoveries: [],
          reveals: ['pat_lonely'],
          prerequisites: [],
          spoilerTier: 2,
        },
      ],
      patterns: [
        {
          schemaVersion: 1,
          id: 'pat_lonely',
          description: 'TOP_SECRET_PATTERN_DESC',
          spoilerTier: 2,
        },
      ],
      puzzles: [
        {
          schemaVersion: 1,
          id: 'puz_one',
          region: 'reg_a',
          mechanism: secretMechanism,
          explainedBy: ['ins_one'],
          spoilerTier: 2,
        },
      ],
      insights: [
        {
          schemaVersion: 1,
          id: 'ins_one',
          title: 'Secret Insight',
          statement: secretStatement,
          supportedBy: ['disc_one'],
          earnedBy: [{ kind: 'solution', puzzle: 'puz_one' }],
          recontextualizes: [{ discovery: 'disc_one', annotation: secretAnnotation }],
          spoilerTier: 3,
        },
      ],
    };

    const report = validateContentGraph(bundle);
    const summary = buildStructuralSummary('main', bundle, report);
    const md = buildCoordinatorMarkdownReport('main', bundle, report);

    expect(summary).toContain('discoveries 1');
    expect(summary).toContain('Revelations: 1 (1 recontextualisation edge(s))');
    expect(summary).toContain('lonely-pattern (pat_lonely)');

    expect(md).toContain('### Content health report');
    expect(md).toContain('discoveries `1`');
    expect(md).toContain('Authoring hygiene:');

    for (const output of [summary, md]) {
      expect(output).not.toContain(secretObservation);
      expect(output).not.toContain(secretStatement);
      expect(output).not.toContain(secretMechanism);
      expect(output).not.toContain(secretAnnotation);
      expect(output).not.toContain('TOP_SECRET_PATTERN_DESC');
    }
  });

  it('masks tier 1+ text in spoiler-safe mode while keeping tier 0 visible', () => {
    expect(maskSpoilerText('Visible intro', 0, true)).toBe('Visible intro');
    expect(maskSpoilerText('Hidden spoiler', 1, true)).toContain('Hidden in spoiler-safe mode');
    expect(maskSpoilerText('Full spoiler', 3, false)).toBe('Full spoiler');
  });

  it('audits asymmetric links, duplicate connection sets and style drift (T-M3-A3-21)', () => {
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
      discoveries: [
        {
          schemaVersion: 1,
          id: 'disc_a',
          region: 'reg_a',
          type: 'signal',
          title: 'A',
          observation: 'This meter reading proves it toward the center',
          trigger: 'listen',
          relatedDiscoveries: ['disc_b'],
          reveals: [],
          prerequisites: [],
          spoilerTier: 0,
        },
        {
          schemaVersion: 1,
          id: 'disc_b',
          region: 'reg_a',
          type: 'signal',
          title: 'B',
          observation: 'Clean neutral British observation.',
          trigger: 'scan',
          relatedDiscoveries: [],
          reveals: [],
          prerequisites: [],
          spoilerTier: 0,
        },
      ],
      insights: [
        {
          schemaVersion: 1,
          id: 'ins_1',
          title: 'One',
          statement: 'First insight.',
          supportedBy: ['disc_a', 'disc_b'],
          earnedBy: [{ kind: 'connection', discoveries: ['disc_a', 'disc_b'] }],
          recontextualizes: [],
          spoilerTier: 1,
        },
        {
          schemaVersion: 1,
          id: 'ins_2',
          title: 'Two',
          statement: 'Second insight.',
          supportedBy: ['disc_a', 'disc_b'],
          earnedBy: [{ kind: 'connection', discoveries: ['disc_b', 'disc_a'] }],
          recontextualizes: [],
          spoilerTier: 1,
        },
      ],
    };

    const hygiene = auditAuthoringHygiene(bundle);
    expect(hygiene.asymmetricPairs).toEqual([['disc_a', 'disc_b']]);
    expect(hygiene.duplicateConnections).toHaveLength(1);
    expect(hygiene.styleIssues.length).toBeGreaterThanOrEqual(4);
    expect(hygiene.totalIssues).toBeGreaterThanOrEqual(6);
  });
});

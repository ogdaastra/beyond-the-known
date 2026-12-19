import { describe, expect, it } from 'vitest';
import { emptyContentBundle, type ContentBundle } from '../../src/contracts';
import { validateContentGraph } from '../validators/content-graph';
import { buildStructuralSummary, maskSpoilerText } from './summary';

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

    expect(summary).toContain('discoveries 1');
    expect(summary).toContain('Revelations: 1 (1 recontextualisation edge(s))');
    expect(summary).toContain('lonely-pattern (pat_lonely)');

    expect(summary).not.toContain(secretObservation);
    expect(summary).not.toContain(secretStatement);
    expect(summary).not.toContain(secretMechanism);
    expect(summary).not.toContain(secretAnnotation);
    expect(summary).not.toContain('TOP_SECRET_PATTERN_DESC');
  });

  it('masks tier 1+ text in spoiler-safe mode while keeping tier 0 visible', () => {
    expect(maskSpoilerText('Visible intro', 0, true)).toBe('Visible intro');
    expect(maskSpoilerText('Hidden spoiler', 1, true)).toContain('Hidden in spoiler-safe mode');
    expect(maskSpoilerText('Full spoiler', 3, false)).toBe('Full spoiler');
  });
});

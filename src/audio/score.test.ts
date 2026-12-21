import { discoveryDefinitionSchema, fieldMotifSchema } from '../contracts';
import { expect, it } from 'vitest';
import { scorePhrases } from './score';
it('stages distinct phrases within the two trimmed recordings', () => {
  const kinds = ['opening', 'arrival', 'listen', 'read', 'witness', 'revelation'];
  const phrases = kinds.map((kind) => scorePhrases('score_' + kind));
  expect(new Set(phrases.map((phrase) => JSON.stringify(phrase))).size).toBe(kinds.length);
  for (const parts of phrases) {
    expect(parts?.length).toBeGreaterThan(0);
    for (const [stem, offset, , duration, rate] of parts ?? []) {
      expect(offset + duration * rate).toBeLessThanOrEqual(stem === 'air' ? 26 : 30);
    }
  }
});

it('gives each authored moment a distinct playable three-note phrase', () => {
  const sources = import.meta.glob<unknown>('../../content/discoveries/*.json', {
    eager: true,
    import: 'default',
  });
  const moments = Object.values(sources)
    .flatMap((data) => discoveryDefinitionSchema.array().parse(data))
    .flatMap((site) => (!site.deprecated && site.storyMoment ? [site.storyMoment] : []));
  expect(moments.length).toBeGreaterThanOrEqual(18);
  expect(moments.every((m) => m.motif)).toBe(true);
  expect(new Set(moments.map((m) => m.motif?.join(','))).size).toBe(moments.length);
  expect(fieldMotifSchema.safeParse([1, 2, 5]).success).toBe(false);
  expect(fieldMotifSchema.safeParse([1, 2]).success).toBe(false);
});

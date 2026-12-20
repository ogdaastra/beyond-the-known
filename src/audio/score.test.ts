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

import { expect, it } from 'vitest';
import { discoveryDefinitionSchema } from '../contracts';
import { beatSource } from './beat-source';

const deep = discoveryDefinitionSchema.parse({
  schemaVersion: 1,
  id: 'ruins_deep_signal_clarity',
  trigger: 'listen',
  type: 'signal',
  title: 'Signal',
  observation: 'Test',
  spoilerTier: 0,
  region: 'submerged_ruins',
  location: { position: [0, -26, -224], radius: 8 },
});

it('names the nearest source of the beat, and lets the deep one carry twice as far', () => {
  const from = beatSource({ discovery: (id) => (id === deep.id ? deep : undefined) });
  expect(from([-150, 12, -40])).toEqual([-160, 12.1, -40]);
  expect(from([-46, -19, -100])).toEqual([-46, -19, -88]);
  // Nearer to the one in the bay, and still led to the deep one.
  expect(from([-25, -22, -148])).toEqual([0, -26, -224]);
});

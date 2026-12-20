import { expect, it } from 'vitest';
import { discoveryId } from '../contracts';
import { question } from './route';

it('keeps an earlier open question when discoveries arrive out of order', () => {
  const goals = [
    {
      id: 'b',
      order: 2,
      chapter: 1,
      prompt: 'B',
      completeWhen: { kind: 'any_discovery', discoveries: ['three'] },
    },
    {
      id: 'a',
      order: 1,
      chapter: 1,
      prompt: 'A',
      completeWhen: { kind: 'min_discoveries', count: 2, discoveries: ['one', 'two'] },
    },
    { id: 'c', order: 3, chapter: 2, prompt: 'C' },
  ];
  const records = ['one', 'three'];
  const state = {
    recordedDiscoveries: () =>
      records.map((id) => ({ discovery: discoveryId(id), playtimeSeconds: 1 })),
    earnedInsights: () => [],
  };
  expect(question(goals, state)?.id).toBe('a');
  records.push('two');
  expect(question(goals, state)?.id).toBe('c');
});

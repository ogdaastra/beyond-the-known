import { it, expect } from 'vitest';
import type { GoalStep, GoalCondition } from '../contracts';
import { nextGoal } from './field-goals';

it('follows the first unfinished condition, including detours and earlier saves', () => {
  const conditions: GoalCondition[] = [
    { kind: 'any_discovery', discoveries: ['a', 'b'] },
    { kind: 'min_discoveries', discoveries: ['a', 'b', 'c'], count: 2 },
    { kind: 'all_discoveries', discoveries: ['b', 'c'] },
    { kind: 'puzzle_solved', puzzle: 'd' },
    { kind: 'any_insight', insights: ['e'] },
  ];
  const goals: GoalStep[] = Array.from({ length: 6 }, (_, i) => ({
    id: String(i),
    order: i + 1,
    chapter: 1,
    region: 'test',
    prompt: '?',
    completeWhen: conditions[i],
  }));
  const state = new Set<string>();
  const known = (id: string) => state.has(id);
  const current = () => nextGoal(goals, { isRecorded: known, hasInsight: known }, known)?.order;
  expect(current()).toBe(1);
  for (const [i, id] of ['b', 'a', 'c', 'd', 'e'].entries()) {
    state.add(id);
    expect(current()).toBe(i + 2);
  }
  state.delete('b');
  expect(current()).toBe(3);
});

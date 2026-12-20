import { it, expect } from 'vitest';
import { nextGoal } from './field-goals';

it('keeps the first unanswered question after detours and skips a completed action', () => {
  const missing = new Set(['basin_silent_craft', 'basin_sealed_aperture']);
  const d = { isRecorded: (id: string) => !missing.has(id), hasInsight: () => false };
  expect(nextGoal(d)[0]).toBe('basin_silent_craft');
  missing.delete('basin_silent_craft');
  expect(nextGoal(d)[0]).toBe('compare_shore');
  missing.clear();
  expect(nextGoal(d)[0]).toBe('compare_regions');
  expect(nextGoal({ ...d, hasInsight: () => true })[0]).toBe('return_survey');
});

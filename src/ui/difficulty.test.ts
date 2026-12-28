import { expect, it } from 'vitest';
import type { SurvivalMode } from '../contracts';
import { unaided } from './difficulty';

it('leaves the sea as it is in the hard ways to play, and nowhere else', () => {
  const plays = (mode: SurvivalMode, last = false) =>
    unaided({ current: () => mode, oneLife: () => last });
  expect([plays('explorer'), plays('expedition'), plays('survival')]).toEqual([false, false, true]);
  expect(plays('explorer', true)).toBe(true);
});

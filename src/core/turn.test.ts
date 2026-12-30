import { afterEach, expect, it, vi } from 'vitest';
import { giveTurn } from './turn';

afterEach(() => {
  vi.restoreAllMocks();
});

it('gives others a turn after a long stretch, and none after a short one', async () => {
  const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
  const turn = vi.fn();
  setTimeout(turn, 0);
  await giveTurn();
  expect(turn).toHaveBeenCalledTimes(1);
  setTimeout(turn, 0);
  now.mockReturnValue(1010);
  await giveTurn();
  expect(turn).toHaveBeenCalledTimes(1);
  now.mockReturnValue(1100);
  await giveTurn();
  expect(turn).toHaveBeenCalledTimes(2);
});

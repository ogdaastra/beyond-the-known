import { expect, it } from 'vitest';
import { TapePlayer, TAPES } from './tapes';

it('stops with the same button, and has another tape in it the next time', () => {
  const player = new TapePlayer();
  expect(player.label(10)).toBe('Play a tape');
  expect(player.press(10)).toBe('tape_1');
  expect(player.label(20)).toBe('Stop the tape');
  expect(player.press(20)).toBe('tape_stop');
  expect(player.playing(21)).toBe(false);
  expect(player.press(22)).toBe('tape_2');
  // Back to before it was put on.
  expect(player.playing(5)).toBe(false);
  expect(player.playing(23 + (TAPES[1] ?? 0))).toBe(false);
  for (let i = 3; i <= TAPES.length; i++) expect(player.press(1000 * i)).toBe(`tape_${String(i)}`);
  expect(player.press(9000)).toBe('tape_1');
});

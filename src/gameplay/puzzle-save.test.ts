import { it, expect, vi } from 'vitest';
import { puzzleId } from '../contracts';
import { ControlBank } from './control-bank';
import { puzzleSave } from './puzzle-save';

it('restores v1 by ID, retains dormant controls and resets newly introduced banks', () => {
  const a = new ControlBank(1, 4, [2, 3]),
    b = new ControlBank(0, 1, [1]);
  const repaint = vi.fn();
  const first = { bank: a, puzzle: puzzleId('test_first'), requiredInV1: true, repaint };
  const second = { bank: b, puzzle: puzzleId('test_second'), repaint };
  expect(() => puzzleSave([first, first])).toThrow();
  const save = puzzleSave([second, first]);
  expect(save.key).toBe('puzzles');
  expect(save.version).toBe(1);
  b.advance(0);
  const raw = { test_first: [2, 3], test_other: [9] };
  save.restore(raw);
  raw.test_other[0] = 0;
  expect(a.solved).toBe(true);
  expect(b.solved).toBe(false);
  expect(repaint).toHaveBeenCalledTimes(2);
  const captured = save.capture();
  expect(captured).toEqual({ test_first: [2, 3], test_second: [0], test_other: [9] });
  captured['test_other']?.push(0);
  expect(save.capture()['test_other']).toEqual([9]);
  expect(() => {
    save.restore({ test_first: [1, 1], test_second: [4] });
  }).toThrow();
  expect(a.solved).toBe(true);
  expect(repaint).toHaveBeenCalledTimes(2);
});

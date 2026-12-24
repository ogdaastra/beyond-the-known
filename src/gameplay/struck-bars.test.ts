import { expect, it, vi } from 'vitest';
import { entityId, type ColliderHandle } from '../contracts';
import { TypedEventBus } from '../core';
import { InteractionSystem } from './interaction-system';
import { StruckBars } from './struck-bars';

function hang() {
  const bus = new TypedEventBus();
  const cues: string[] = [];
  const states: string[] = [];
  const solved: string[] = [];
  const struck: number[] = [];
  bus.on('audio:cue', ({ cue }) => cues.push(cue));
  bus.on('puzzle:state-changed', ({ state }) => states.push(state));
  const removeCollider = vi.fn();
  const bars = new StruckBars(
    {
      puzzle: 'puz_test',
      bars: ['low', 'middle', 'high'].map((name, i) => ({
        at: [i, 1, 0],
        half: [0.2, 0.5, 0.2],
        name: `the ${name} bar`,
        cue: `bar_${name}`,
      })),
      turn: 0,
      done: { text: 'Done.', cue: 'answer', heart: [0, 0, 0] },
      struck: (bar) => struck.push(bar),
    },
    new InteractionSystem(),
  );
  bars.init({
    bus,
    physics: { addCollider: () => 1 as unknown as ColliderHandle, removeCollider },
    discovery: {
      notifyPuzzleSolved: (puzzle) => {
        solved.push(puzzle);
        return [];
      },
    },
  });
  return {
    bars,
    cues,
    states,
    solved,
    struck,
    removeCollider,
    strike: (...order: number[]) => {
      for (const bar of order)
        bus.emit('interaction:performed', {
          target: entityId(`puz_test_${String(bar)}`),
          verb: 'use',
        });
    },
  };
}

it('is solved by the bars in the order of their notes, and only then', () => {
  const { bars, strike, solved, cues, states } = hang();
  strike(1, 2);
  expect(bars.solved).toBe(false);
  strike(3);
  expect(bars.solved).toBe(true);
  expect(solved).toEqual(['puz_test']);
  expect(states).toEqual(['active', 'active', 'solved']);
  expect(cues).toEqual(['bar_low', 'bar_middle', 'bar_high', 'answer']);
});

it('begins again at a wrong one, and at the lowest whenever it is struck', () => {
  const { bars, strike } = hang();
  strike(1, 3, 2, 3);
  expect(bars.solved).toBe(false);
  strike(1, 2, 1, 2, 3);
  expect(bars.solved).toBe(true);
});

it('can still be struck when it is done, and says nothing more', () => {
  const { strike, solved, states, struck } = hang();
  strike(1, 2, 3);
  const said = states.length;
  strike(2, 1);
  expect(struck).toEqual([0, 1, 2, 1, 0]);
  expect(states).toHaveLength(said);
  expect(solved).toHaveLength(1);
});

it('keeps how far somebody has come, and takes everything away again', () => {
  const { bars, strike, removeCollider } = hang();
  strike(1, 2);
  expect(bars.binding().bank.at(0)).toBe(2);
  bars.binding().bank.restore([3]);
  expect(bars.solved).toBe(true);
  bars.dispose();
  expect(removeCollider).toHaveBeenCalledTimes(3);
});

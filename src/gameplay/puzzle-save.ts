import { z } from 'zod';
import { stableIdSchema, type PuzzleId, type SaveSectionProvider } from '../contracts';
import type { ControlBank } from './control-bank';

export interface PuzzleBinding {
  readonly puzzle: PuzzleId;
  readonly bank: ControlBank;
  readonly requiredInV1?: boolean;
  repaint(): void;
}

type State = Record<string, number[]>;
const saved = z.record(stableIdSchema, z.array(z.number().int()));

/** One permanent section for all mounted mechanisms. Preserve dormant banks. */
export function puzzleSave(bindings: readonly PuzzleBinding[]): SaveSectionProvider<State> {
  const initial: State = Object.create(null) as State;
  for (const { puzzle, bank } of bindings) {
    if (Object.hasOwn(initial, puzzle)) throw new Error('Duplicate puzzle binding');
    initial[puzzle] = bank.capture();
  }
  let dormant: State = {};
  const parse = (raw: unknown) => {
    const data = saved.parse(raw);
    for (const { puzzle, bank, requiredInV1 } of bindings) {
      if (requiredInV1 && !Object.hasOwn(data, puzzle)) throw new Error('Missing mechanism state');
      data[puzzle] = bank.parse(Object.hasOwn(data, puzzle) ? data[puzzle] : initial[puzzle]);
    }
    return data;
  };
  return {
    key: 'puzzles',
    version: 1,
    migrations: [],
    parse,
    capture() {
      const data = saved.parse(dormant);
      for (const { puzzle, bank } of bindings) data[puzzle] = bank.capture();
      return data;
    },
    restore(raw) {
      // Validate every control before replacing any physical state.
      const data = parse(raw);
      for (const { puzzle, bank } of bindings) {
        bank.restore(data[puzzle]);
      }
      dormant = Object.fromEntries(
        Object.entries(data).filter(([key]) => !Object.hasOwn(initial, key)),
      );
      for (const binding of bindings) binding.repaint();
    },
  };
}

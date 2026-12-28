import { expect, it } from 'vitest';
import { SAVE_FORMAT, saveSlotId } from '../../src/contracts';
import { migrateSection } from '../../src/persistence/save-envelope';
import { checkRevision } from '../../src/persistence/slot-store';
import { readSaveFile, whyRefused } from '../../src/ui/save-file';

const slot = saveSlotId('main_slot_2');
const reason = (work: () => unknown) => {
  try {
    work();
  } catch (error) {
    return whyRefused(error);
  }
  return null;
};

it('takes a save from any slot into the one in use and changes nothing else', () => {
  const save = { format: SAVE_FORMAT, slot: 'main_slot_1', playtimeSeconds: 12, sections: {} };
  expect(readSaveFile(JSON.stringify(save), slot)).toEqual({ ...save, slot });
});

it('says in plain words why a file is refused', () => {
  expect(reason(() => readSaveFile('{"format":', slot))).toContain('damaged');
  for (const other of ['{}', 'null', '[]', '{"format":"something-else"}'])
    expect(reason(() => readSaveFile(other, slot))).toContain('not a save from this game');
  const provider = {
    key: 'player' as const,
    version: 1,
    migrations: [],
    parse: (data: unknown) => data,
    capture: () => null,
    restore: () => undefined,
  };
  expect(reason(() => migrateSection(provider, { version: 2, data: null }))).toContain(
    'newer version',
  );
  expect(
    reason(() => {
      checkRevision('a', 'b');
    }),
  ).toContain('another tab');
  expect(whyRefused(new DOMException('', 'QuotaExceededError'))).toContain('no room');
  expect(whyRefused(new Error('Save section "player" is odd'))).not.toContain('player');
});

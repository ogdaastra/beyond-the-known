import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { audioCueId } from '../../src/contracts';
import { recorded } from '../../src/audio/recorded';
import { TAPES } from '../../src/expedition/tapes';

/** Seconds of an Ogg file, from the count of samples on its last page. */
function length(name: string): number {
  const bytes = readFileSync(`assets/audio/recorded/${name}.ogg`);
  return Number(bytes.readBigUInt64LE(bytes.lastIndexOf('OggS') + 6)) / 48000;
}

it('plays for as long as the record goes on', () => {
  TAPES.forEach((seconds, i) => {
    const [file = ''] = recorded.get(audioCueId(`tape_${String(i + 1)}`))?.takes ?? [];
    expect(Math.abs(length(file) - seconds), file).toBeLessThan(1);
  });
  expect(recorded.has(audioCueId(`tape_${String(TAPES.length + 1)}`))).toBe(false);
  expect(recorded.has(audioCueId('tape_stop'))).toBe(true);
});

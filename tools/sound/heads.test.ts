import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { GRID } from '../../src/audio/ear-bench';
import kin from '../../src/audio/ear-kin.json';
import { BANDS, BYTES, MOMENT } from '../../src/audio/heads';

it('has a file for every pair of ears that the test may offer', () => {
  const files = readdirSync('assets/ears').filter((name) => name.endsWith('.bin'));
  expect(files.map((name) => name.replace('.bin', '')).sort()).toEqual(
    kin.names.filter((name) => name !== 'usual').sort(),
  );
  for (const name of files) {
    const bytes = new Int8Array(readFileSync(`assets/ears/${name}`));
    expect(bytes.length).toBe(BYTES);
    // From the right the left ear is the later one, and from the left the right one.
    const later = (round: number) => (bytes[GRID * 2 * BANDS + 5 * 36 + round] ?? 0) * MOMENT;
    expect(later(9)).toBeLessThan(-0.0004);
    expect(later(27)).toBeGreaterThan(0.0004);
  }
});

import { expect, it } from 'vitest';
import { HOARD, placeOf, BINS, PLACES } from '../../src/core/hoard';
import { readWays } from '../../src/wildlife/homeward';
import { ways } from '../../src/wildlife/homeward-ways';
import { homeward } from './scatter/homeward';
import { readLand } from './scatter/survey';

it('leads home over the sea bed as it is now', { timeout: 30_000 }, async () => {
  const land = await readLand();
  // After a new bake: npx tsx tools/terrain/scatter/homeward.ts
  expect(Buffer.from(homeward(land)).equals(readWays(ways))).toBe(true);
  // And the corner where all of it ends is still level.
  for (let slot = 0; slot < BINS * PLACES; slot++) {
    const { x, z } = placeOf(slot);
    const y = land.heightAt(HOARD.at[0] + x, HOARD.at[1] + z) ?? 0;
    expect(Math.abs(y - HOARD.y), `place ${String(slot)}`).toBeLessThan(1.3);
  }
});

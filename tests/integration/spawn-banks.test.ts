import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { basinPatches } from '../../src/world/basin-sites';
import { groundHeight, meshTerrain } from '../../src/world/terrain/mesh';

it('roots the banks in the shipped slope and keeps the climb and pad clear', () => {
  const bytes = readFileSync('public/streamed/basin-se.bin');
  const ground = meshTerrain(
    new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4),
    'full',
  );
  const plants = basinPatches[0].filter(
    ({ foot: [x, , z] }) => x >= 12 && x <= 35 && z >= 71 && z < 80,
  );
  for (const {
    foot: [x, y, z],
    height,
  } of plants) {
    expect(groundHeight(ground, x, z)).toBe(y);
    // One metre of open ground on each side, including the spread of each fan.
    expect(Math.abs(x - 26) - height).toBeGreaterThan(1);
    if (z >= 76) expect(Math.abs(x - 16) - height).toBeGreaterThan(1);
  }
  for (const [lo, hi] of [
    [12, 14],
    [17, 24],
    [27, 35],
  ] as const) {
    const bank = plants.filter(({ foot: [x] }) => x >= lo && x <= hi);
    expect(bank.some(({ height }) => height < 0.45)).toBe(true);
    expect(bank.some(({ height }) => height > 0.6)).toBe(true);
  }
});

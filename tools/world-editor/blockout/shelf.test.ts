import { expect, it } from 'vitest';
import { bake } from './basin';
import { bakeShelf } from './shelf';
import { survey } from '../survey';

const tiles = ([-1, 0] as const).map((x) => ({
  x,
  z: -2,
  file: 'study.bin',
  heights: bakeShelf(x),
}));
const { sample } = survey(tiles);
function at(x: number, z: number) {
  const y = sample(x, z);
  if (y === null) throw new Error('Missing survey sample');
  return y;
}
it('matches both existing shore halos and the new internal seam', () => {
  for (const x of [-1, 0] as const) {
    const existing = new Float32Array(bake(x, -1).buffer);
    expect(bakeShelf(x).slice(64 * 67)).toEqual(existing.slice(0, 3 * 67));
  }
  const west = bakeShelf(-1),
    east = bakeShelf(0);
  for (let i = 0; i < 67; i++)
    expect(west.slice(i * 67 + 64, i * 67 + 67)).toEqual(east.slice(i * 67, i * 67 + 3));
});
it('descends from a dry seam into two shelves with a deeper off-axis cut', () => {
  expect(at(0, -130)).toBeGreaterThan(0);
  for (let z = -130; z > -224; z -= 2) {
    const drop = at(0, z) - at(0, z - 2);
    expect(drop).toBeGreaterThanOrEqual(0);
    expect(drop).toBeLessThanOrEqual(1.2);
  }
  expect(at(0, -176)).toBe(-12);
  expect(at(0, -224)).toBe(-26);
  expect(at(-30, -220)).toBeLessThan(-50);
  for (let z = -256; z <= -130; z += 2)
    for (let x = -128; x < 128; x += 2) {
      const h = at(x, z);
      expect(h).toBeGreaterThan(-55);
      if (x === -128 || x === 126 || z === -256 || z === -130) expect(h).toBeGreaterThan(0);
    }
});

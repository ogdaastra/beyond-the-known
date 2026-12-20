import { expect, it } from 'vitest';
import { bake } from './basin';
import { survey } from '../survey';

const tiles = ([-1, 0] as const).map((x) => ({
  x,
  z: -2,
  file: 'shelf.bin',
  heights: new Float32Array(bake(x, -2).buffer),
}));
const { sample } = survey(tiles);
function at(x: number, z: number) {
  const y = sample(x, z);
  if (y === null) throw new Error('Missing survey sample');
  return y;
}
it('matches both existing shore halos and the new internal seam', () => {
  const bakeShelf = (x: number) => new Float32Array(bake(x, -2).buffer);
  for (const x of [-1, 0] as const) {
    const existing = new Float32Array(bake(x, -1).buffer);
    expect(bakeShelf(x).slice(64 * 67)).toEqual(existing.slice(0, 3 * 67));
  }
  const west = bakeShelf(-1),
    east = bakeShelf(0);
  for (let i = 0; i < 67; i++)
    expect(west.slice(i * 67 + 64, i * 67 + 67)).toEqual(east.slice(i * 67, i * 67 + 3));
});
it('descends from the eastern shore into two shelves with a deeper off-axis cut', () => {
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
      if (
        x === -128 ||
        x === 126 ||
        (z === -256 && (x < -44 || x > -20)) ||
        (z === -130 && x >= -16)
      )
        expect(h).toBeGreaterThan(0);
    }
});

it('opens the western crossing without flooding the eastern shore', () => {
  for (let x = -88; x <= -32; x += 2) {
    const y = at(x, -130);
    expect(y).toBeGreaterThanOrEqual(-20);
    expect(y).toBeLessThanOrEqual(-12);
  }
  for (let z = -130; z >= -176; z -= 2) {
    const x = 2 * Math.round((-30 * (z + 176)) / 46);
    for (const offset of [-4, 0, 4]) expect(at(x + offset, z)).toBeLessThan(-8);
  }
  for (const [x, y, z] of [
    [18, -13, -184],
    [-16, -15, -192],
    [14, -24, -218],
    [-18, -26, -224],
  ] as const)
    expect(at(x, z)).toBe(y);
  expect(at(0, -206)).toBe(-20);
});

it('frames the open swim with distinct bearings above water', () => {
  expect(at(-72, -216)).toBeGreaterThan(16);
  expect(at(-86, -194)).toBeGreaterThan(15);
  expect(at(48, -208)).toBeGreaterThan(24);
  expect(at(-48, -248)).toBeGreaterThan(20);
  expect(at(-36, -186)).toBeLessThan(-10);
});

it('keeps a continuous swim between the exposed crests and the upper landing', () => {
  for (const [x, z] of [
    [-64, -144],
    [-40, -160],
    [-16, -154],
    [-8, -182],
    [8, -176],
  ] as const)
    expect(at(x, z)).toBeGreaterThan(2);
  for (let z = -152; z >= -192; z -= 2)
    for (const x of [-2, 0, 2]) expect(at(x, z)).toBeLessThan(-2);
  // Leave all approaches open for a direct vertical return to air.
  for (const [x, y, z] of [
    [0, -12, -176],
    [18, -13, -184],
    [-16, -15, -192],
    [0, -20, -206],
    [0, -26, -224],
    [14, -24, -218],
    [-18, -26, -224],
  ] as const) {
    expect(at(x, z)).toBe(y);
    for (const side of [-2, 2]) expect(at(x + side, z)).toBeLessThan(y + 2);
  }
});

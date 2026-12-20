import { it, expect } from 'vitest';
import { bake } from './basin';
import { survey } from '../survey';
const { sample } = survey(
  [0, 1].map((x) => ({ x, z: 0, file: 'east.bin', heights: new Float32Array(bake(x, 0).buffer) })),
);
function at(x: number, z: number) {
  const y = sample(x, z);
  if (y === null) throw new Error('Outside plateau');
  return y;
}
it('has an open, graded two-way crossing to a broad court', () => {
  for (let z = 22; z <= 26; z += 2) {
    for (let x = 94; x <= 226; x += 2) {
      expect(at(x, z)).toBeGreaterThan(9);
      expect(Math.abs(at(x + 2, z) - at(x, z)), [x, z].join(',')).toBeLessThan(0.95);
    }
  }
  expect(at(152, 24) - at(152, 38)).toBeGreaterThan(6);
  expect(at(238, 78)).toBeGreaterThan(130);
  expect(at(202, 10)).toBeGreaterThan(100);
});
it('provides a dry and a wet return from the lower courts', () => {
  expect(at(208, 66)).toBe(6);
  expect(at(152, 88)).toBeLessThan(-1);
  for (const [x, z, end] of [
    [208, 66, 110],
    [152, 88, 118],
  ] as const) {
    for (let v = z; v < end; v += 2) {
      const step = at(x, v + 2) - at(x, v);
      expect(step).toBeGreaterThanOrEqual(0);
      expect(step).toBeLessThan(1.2);
    }
    expect(at(x, end)).toBeGreaterThan(8);
  }
});
it('guards the three outside edges before the last triangle', () => {
  for (let x = 130; x <= 252; x += 2) {
    expect(at(x, 2) - at(x, 4)).toBeGreaterThan(2.5);
    expect(at(x, 126) - at(x, 124)).toBeGreaterThan(2.5);
  }
  for (let z = 4; z <= 124; z += 2) expect(at(254, z) - at(252, z)).toBeGreaterThan(2.5);
});

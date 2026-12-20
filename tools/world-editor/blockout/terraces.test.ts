import { expect, it } from 'vitest';
import { bake } from './basin';
import { survey } from '../survey';

const { sample } = survey(
  [-1, 0].map((x) => ({
    x,
    z: -2,
    file: 'shelf.bin',
    heights: new Float32Array(bake(x, -2).buffer),
  })),
);
function bed(x: number, z: number) {
  const y = sample(x, z);
  if (y === null) throw new Error('Missing shelf');
  return y;
}
it('frames the descent with three submerged crests and a clear return view', () => {
  const peaks = [
    [8, -190],
    [-10, -208],
    [8, -222],
  ] as const;
  for (const [x, z] of peaks) {
    const y = bed(x, z);
    expect(y).toBeLessThan(-1);
    expect(y - bed(0, z)).toBeGreaterThan(6);
  }
  for (let z = -176; z >= -224; z -= 2) {
    const view = -12 + 1.62 + (14 * (z + 176)) / 48;
    for (const x of [-2, 0, 2]) expect(view - bed(x, z)).toBeGreaterThan(0.4);
  }
});
it('separates two sheltered surface routes from the open water', () => {
  for (const [x, z] of [
    [-62, -174],
    [-54, -198],
    [32, -164],
    [56, -186],
  ] as const) {
    expect(bed(x, z)).toBeGreaterThan(2);
  }
  for (let z = -172; z >= -208; z -= 2) {
    expect(bed(-32, z)).toBeLessThan(-9);
    expect(bed(24, z)).toBeLessThan(-5);
  }
  expect(bed(-30, -220)).toBeLessThan(-50);
});

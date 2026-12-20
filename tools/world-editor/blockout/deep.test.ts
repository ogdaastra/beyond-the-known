import { expect, it } from 'vitest';
import { bake } from './basin';
import { survey } from '../survey';
const { sample } = survey(
  [-3, -2].map((z) => ({
    x: -1,
    z,
    file: 'north.bin',
    heights: new Float32Array(bake(-1, z).buffer),
  })),
);
function at(x: number, z: number) {
  const y = sample(x, z);
  if (y === null) throw new Error('Outside survey');
  return y;
}
it('opens the trench at depth and leaves a clear ascent above each bench', () => {
  for (const x of [-36, -34, -32, -30, -28]) {
    for (let z = -236; z >= -364; z -= 2) expect(at(x, z)).toBeLessThan(-44);
    for (const [d, depth] of [
      [22, -80],
      [52, -160],
      [84, -244],
      [104, -317],
    ] as const) {
      const y = at(x, -256 - d);
      expect(Math.abs(y - depth)).toBeLessThan(2);
      expect(Math.abs(y - at(x, -256 - d - 2))).toBeLessThanOrEqual(1);
    }
  }
  expect(at(-66, -288)).toBeGreaterThan(10);
  expect(at(-14, -308)).toBeGreaterThan(20);
  expect(at(-92, -338)).toBeGreaterThan(5);
});
it('turns all three outside edges back above water before the last triangle', () => {
  for (let x = -124; x <= -4; x += 2) {
    expect(at(x, -380)).toBeGreaterThan(0);
    expect(at(x, -382) - at(x, -380)).toBeGreaterThan(2.5);
  }
  for (let z = -260; z >= -380; z -= 2) {
    expect(at(-126, z)).toBeGreaterThan(0);
    expect(at(-2, z)).toBeGreaterThan(0);
    expect(at(-126, z) - at(-124, z)).toBeGreaterThan(2.5);
    expect(at(-2, z) - at(-4, z)).toBeGreaterThan(2.5);
  }
});

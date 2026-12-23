import { expect, it } from 'vitest';
import { regionId, type Vec3 } from '../contracts';
import { createPresence } from './places';

const at = createPresence([
  { id: regionId('near'), bounds: { min: [-128, -40, -128], max: [128, 96, 128] } },
  { id: regionId('far'), bounds: { min: [-128, -64, -256], max: [128, 48, -128] } },
]);
const read = (z: number, x = 0): [number, number] => {
  const position: Vec3 = [x, 0, z];
  const [near, far] = at(position).map(({ weight }) => weight);
  return [near ?? NaN, far ?? NaN];
};

it('is wholly in one place at its heart and hands over evenly at the line', () => {
  expect(read(80)).toEqual([1, 0]);
  expect(read(-230)).toEqual([0, 1]);
  const [near, far] = read(-128);
  expect(near).toBeCloseTo(far);
  // The line itself is quiet. Most of the change is still to come.
  expect(far).toBeGreaterThan(0.1);
  expect(far).toBeLessThan(0.3);
});

it('builds with every step inwards and never jumps', () => {
  let last = read(-90)[1];
  let most = 0;
  for (let z = -90.5; z >= -220; z -= 0.5) {
    const now = read(z)[1];
    expect(now).toBeGreaterThanOrEqual(last);
    most = Math.max(most, now - last);
    last = now;
  }
  expect(last).toBe(1);
  // No half metre anywhere carries more than about a hundredth of it.
  expect(most).toBeLessThan(0.012);
});

it('stays whole where there is only one place', () => {
  const only = createPresence([
    { id: regionId('only'), bounds: { min: [0, 0, 0], max: [8, 8, 8] } },
  ]);
  expect(only([4, 0, 4])[0]?.weight).toBe(1);
  expect(only([400, 0, 4])[0]?.weight).toBe(1);
});

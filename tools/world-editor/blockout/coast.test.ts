import { expect, it } from 'vitest';
import { bake } from './basin';
import { survey } from '../survey';
import layout from '../../../public/streamed/world.json';

const { sample } = survey(
  layout.tiles.map((t) => ({ ...t, heights: new Float32Array(bake(t.x, t.z).buffer) })),
);
function at(x: number, z: number) {
  const y = sample(x, z);
  if (y === null) throw new Error('Off survey');
  return y;
}

it('keeps the rim accessible from spawn and opens a 120 degree outlook to the north', () => {
  for (let z = 80; z > -80; z -= 2) {
    expect(Math.abs(at(16, z) - at(16, z - 2))).toBeLessThan(0.9);
    expect(at(16, z)).toBeGreaterThan(0);
  }
  const eye = at(16, -80) + 1.55;
  for (let z = -82; z >= -128; z -= 2)
    for (let x = -128; x < 128; x += 2)
      if (Math.abs(x - 16) <= Math.sqrt(3) * (-80 - z)) expect(at(x, z)).toBeLessThan(eye - 1);
});

it('separates the silhouettes into readable peaks on opposite sides of the route', () => {
  expect(at(-104, -68)).toBeGreaterThan(at(-102, -52) + 10);
  expect(at(-100, -36)).toBeGreaterThan(at(-102, -52) + 10);
  expect(at(92, -46)).toBeGreaterThan(at(94, -34) + 10);
  expect(at(104, -20)).toBeGreaterThan(at(94, -34) + 15);
  expect(at(94, 6)).toBeGreaterThan(at(102, 0) + 5);
});

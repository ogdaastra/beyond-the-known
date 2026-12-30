import { expect, it } from 'vitest';
import { strings } from './knit';

it('tells a string of rock from a ledge and from a block', () => {
  const wide = 12;
  const layer = wide * wide;
  const solid = new Uint8Array(layer * wide);
  const at = (x: number, y: number, z: number) => (y * wide + z) * wide + x;
  // A block two metres each way, with a string that leads up from it.
  for (const x of [2, 3]) for (const y of [2, 3]) for (const z of [2, 3]) solid[at(x, y, z)] = 1;
  for (const y of [4, 5, 6]) solid[at(2, y, 2)] = 1;
  // A ledge one metre thick and three wide.
  for (const x of [6, 7, 8]) for (const z of [6, 7, 8]) solid[at(x, 5, z)] = 1;

  const thin = strings(solid, 1, wide, layer);
  expect([...thin].reduce((sum, one) => sum + one, 0)).toBe(3);
  for (const y of [4, 5, 6]) expect(thin[at(2, y, 2)]).toBe(1);
  // And the other way round, a pinhole through solid rock.
  const hole = solid.fill(1);
  for (let y = 1; y < wide - 1; y++) hole[at(5, y, 5)] = 0;
  expect(strings(hole, 0, wide, layer).reduce((sum, one) => sum + one, 0)).toBe(wide - 2);
});

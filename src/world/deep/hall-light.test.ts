import { expect, it } from 'vitest';
import { hallGlows } from './hall-light';
import { halls } from './halls';

const power = (x: number, y: number, z: number) =>
  hallGlows([x, y, z]).reduce((sum, { colour }) => sum + Math.max(...colour), 0);

it('lights every hall for whoever is in it, and nothing over it', () => {
  for (const { id, rooms } of halls)
    for (const [x, z, , floor, roof] of rooms) {
      expect(power(x, (floor + roof) / 2, z), id).toBeGreaterThan(0.5);
      expect(power(x, -4, z), id).toBeLessThan(power(x, (floor + roof) / 2, z));
    }
  expect(hallGlows([0, 2, 0])).toHaveLength(0);
});

it('comes up slowly on the way in', () => {
  const [x, z, r, floor] = halls[0].rooms[0];
  const steps = [30, 20, 10, 0].map((off) => power(x - r - off, floor + 10, z));
  expect([...steps].sort((a, b) => a - b)).toEqual(steps);
});

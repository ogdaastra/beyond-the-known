import { expect, it } from 'vitest';
import { old } from '../../src/world/handprints/plan';
import { CHUNK_SIZE } from '../../src/world/chunk-grid';
import { layLand } from './standing-land';

it('puts the old hands on walls that are there', async () => {
  const land = await layLand(
    (x, z) =>
      old.some(({ from }) =>
        [(x + 0.5) * CHUNK_SIZE - from[0], (z + 0.5) * CHUNK_SIZE - from[2]].every(
          (off) => Math.abs(off) < CHUNK_SIZE / 2 + 6,
        ),
      ),
    { under: true },
  );
  const physics = land.fresh();
  physics.step(1 / 60);
  const far = old.map(({ from, way }) => {
    const hit = physics.raycast(from, way, 6, ['terrain']);
    return hit && Math.abs(hit.normal[1]) < 0.62 ? hit.distance : null;
  });
  const lost = far.filter((metres) => metres === null).length;
  expect(lost).toBeLessThan(old.length * 0.08);
});

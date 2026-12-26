import { expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { basin, conduit, vault } from '../../src/world/basin/plan';
import { layLand } from '../../tests/integration/standing-land';
import { gather } from './gather';

/** The places where somebody who swims straight for the next point is held up. */
async function heldUp(way: readonly Vec3[]) {
  const land = await layLand((x, z) => x >= -2 && x <= -1 && z === -1);
  const physics = land.fresh();
  for (const solid of gather('basin').solid) physics.addCollider(solid);
  const [start = [0, 0, 0]] = way;
  const body = physics.createCharacter({
    ...{ position: start, radius: 0.32, height: 0.8, stepHeight: 0.35, maxSlope: Math.PI / 4 },
  });
  body.setAfloat?.(true);
  const held: string[] = [];
  for (const [x, y, z] of way.slice(1)) {
    const left = () => [x, y, z].map((v, i) => v - (body.position[i] ?? 0)) as unknown as Vec3;
    for (let tries = 0; tries < 600 && Math.hypot(...left()) > 0.25; tries++) {
      const scale = 0.08 / Math.max(0.08, Math.hypot(...left()));
      const [dx, dy, dz] = left();
      body.move([dx * scale, dy * scale, dz * scale]);
    }
    if (Math.hypot(...left()) > 0.25)
      held.push(
        `${body.position.map((v) => v.toFixed(1)).join(', ')} on the way to ${x}, ${y}, ${z}`,
      );
  }
  return held;
}

it('lets somebody out at the bottom of the well, and back again', async () => {
  const [x, , z] = vault.at;
  const way: Vec3[] = [
    [x, -2, z],
    [x, -7, z],
    [-150, -6.6, -47],
    [basin.min[0] + 1, -5.4, -57],
    [conduit.way[0]?.[0] ?? 0, -4, -59.5],
  ];
  expect(await heldUp(way)).toEqual([]);
  expect(await heldUp([...way].reverse())).toEqual([]);
}, 60_000);

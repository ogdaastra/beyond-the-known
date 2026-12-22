import { expect, it } from 'vitest';
import { through } from './builder';
import { ModelShop, layers } from './habitat-models';
import { DOOR_HALF, shapeOf, spin } from './habitat-shapes';
import { coverSolid, solidsOf, type Solid } from './habitat-solids';

const rooms = ['room', 'dome', 'corridor', 'junction', 'airlock', 'window', 'dock'];
const things = [
  ...['solar', 'thermal', 'floodlight', 'fabricator', 'locker', 'bunk'],
  ...['planter', 'battery', 'cradle', 'tank', 'shelf'],
];

it('draws every module in its own space for a modest number of triangles', () => {
  const shop = new ModelShop();
  for (const shape of [...rooms, ...things]) {
    const { foot, top, socket, berth } = shapeOf(shape);
    const parts = shop.get(shape);
    let triangles = 0;
    for (const layer of layers) {
      const geometry = parts[layer];
      if (!geometry) continue;
      triangles += geometry.getAttribute('position').count / 3;
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      if (!box) throw new Error('Empty layer');
      const label = `${shape} ${layer}`;
      // Flanges and feet may overlap a neighbour a little. Nothing sticks out any further.
      const slack = socket === 'yard' ? 0.8 : 0.35;
      expect(box.min.x, label).toBeGreaterThan(foot.x0 - slack);
      // A dock reaches out under the hull that it holds.
      expect(box.max.x, label).toBeLessThan((berth?.x1 ?? foot.x1) + slack);
      expect(box.min.z, label).toBeGreaterThan(foot.z0 - slack);
      expect(box.max.z, label).toBeLessThan(foot.z1 + slack);
      expect(box.max.y, label).toBeLessThan(top + 0.7);
      expect([...geometry.getAttribute('position').array].every(Number.isFinite), label).toBe(true);
    }
    expect(triangles, shape).toBeGreaterThan(60);
    expect(triangles, shape).toBeLessThan(5200);
  }
  shop.dispose();
});

/** Metres along a level line before it meets something solid. */
function clear(solids: readonly Solid[], from: readonly [number, number, number], angle: number) {
  const along = [Math.cos(angle), 0, -Math.sin(angle)] as const;
  let nearest = Infinity;
  for (const { at, half, turn } of solids) {
    const [x, z] = spin(from[0] - at[0], from[2] - at[2], -turn);
    const [dx, dz] = spin(along[0], along[2], -turn);
    const hit = through([x, from[1] - at[1], z], [dx, 0, dz], half);
    if (hit !== null) nearest = Math.min(nearest, hit);
  }
  return nearest;
}

it('leaves room to walk through every doorway, and none anywhere else', () => {
  for (const shape of ['room', 'dome', 'corridor', 'junction', 'airlock']) {
    const { ports, inside } = shapeOf(shape);
    const solids = solidsOf(shape);
    for (const { x, z, side } of ports) {
      const out = (side * Math.PI) / 2;
      const reach = Math.hypot(x, z);
      for (const height of [0.4, 1.2, 1.8])
        for (const across of [-0.42, 0, 0.42]) {
          const [ox, oz] = spin(0, across, out);
          expect(clear(solids, [ox, height, oz], out), `${shape} ${String(side)}`).toBeGreaterThan(
            reach + 0.2,
          );
        }
      // Beside the doorway there is a wall, and across it a cover until something joins on.
      const shut = [{ ...coverSolid, at: [x, coverSolid.at[1], z] as const, turn: out }];
      expect(clear(shut, [0, 1.2, 0], out)).toBeLessThan(reach);
    }
    if (!inside) throw new Error('Not a room');
    // Whoever is inside meets a wall in every direction that is not a doorway.
    for (let i = 0; i < 72; i++) {
      const angle = (i / 72) * Math.PI * 2;
      const run = clear(solids, [0, 1.2, 0], angle);
      if (run < 5) continue;
      const [ex, ez] = [Math.cos(angle), -Math.sin(angle)];
      const opening =
        ports.some(({ x, z }) => {
          const reach = Math.hypot(x, z);
          const facing = (ex * x + ez * z) / reach;
          return facing > 0 && Math.abs(ex * z - ez * x) / facing / reach < DOOR_HALF / reach + 0.3;
        }) ||
        (shape === 'airlock' && ex > 0);
      expect(opening, `${shape} at ${String(i * 5)} degrees`).toBe(true);
    }
  }
});

it('stands furniture against the walls, clear of the doorways', () => {
  const { bays } = shapeOf('room');
  for (const shape of things.slice(3)) {
    const placed = solidsOf(shape).flatMap((solid) =>
      bays.map((bay) => {
        const [x, z] = spin(solid.at[0], solid.at[2], bay.angle);
        return {
          ...solid,
          at: [bay.x + x, solid.at[1], bay.z + z] as const,
          turn: bay.angle + solid.turn,
        };
      }),
    );
    for (let side = 0; side < 4; side++)
      for (const across of [-0.42, 0, 0.42]) {
        const out = (side * Math.PI) / 2;
        const [ox, oz] = spin(0, across, out);
        expect(clear(placed, [ox, 0.5, oz], out), shape).toBe(Infinity);
      }
  }
});

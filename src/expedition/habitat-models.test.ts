import { expect, it } from 'vitest';
import { through } from './builder';
import { ModelShop, layers, modelOf } from './habitat-models';
import { DOOR_HALF, floorAt, shapeOf, spin } from './habitat-shapes';
import { coverSolid, solidsOf, type Solid } from './habitat-solids';

const rooms = [
  ...['room', 'dome', 'corridor', 'junction', 'airlock', 'window', 'dock'],
  ...['slope', 'stairs', 'shaft'],
];
const things = [
  ...['solar', 'thermal', 'floodlight', 'fabricator', 'locker', 'bunk'],
  ...['planter', 'battery', 'cradle', 'tank', 'shelf', 'chime', 'plug'],
];
/** Rooms that are also made for the deep, and what lights and warms them there. */
const deep = ['room', 'airlock', 'corridor'].map((shape) => ({ shape, armoured: true }));
const plain = [...rooms, ...things, 'daylight', 'hearth'].map((shape) => ({
  shape,
  armoured: false,
}));

it('draws every module in its own space', () => {
  const shop = new ModelShop();
  for (const { shape, armoured } of [...plain, ...deep]) {
    const { foot, top, socket, berth } = shapeOf(shape);
    const name = modelOf({ shape, armoured });
    const parts = shop.get(name);
    let triangles = 0;
    for (const layer of layers) {
      const geometry = parts[layer];
      if (!geometry) continue;
      triangles += geometry.getAttribute('position').count / 3;
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      if (!box) throw new Error('Empty layer');
      const label = `${name} ${layer}`;
      // Flanges and feet may overlap a neighbour a little. Nothing sticks out any further.
      const slack = socket === 'yard' ? 0.8 : 0.35;
      expect(box.min.x, label).toBeGreaterThan(foot.x0 - slack);
      // A dock reaches out under the hull that it holds.
      expect(box.max.x, label).toBeLessThan((berth?.x1 ?? foot.x1) + slack);
      expect(box.min.z, label).toBeGreaterThan(foot.z0 - slack);
      expect(box.max.z, label).toBeLessThan(foot.z1 + slack);
      expect(box.max.y, label).toBeLessThan(top + 0.7);
      expect(
        geometry.getAttribute('position').array.every((n) => Number.isFinite(n)),
        label,
      ).toBe(true);
    }
    expect(triangles, name).toBeGreaterThan(60);
  }
  // The armour is on the outside. Whatever is inside is the very same.
  for (const { shape } of deep) {
    const [bare, cased] = [shop.get(shape), shop.get(modelOf({ shape, armoured: true }))];
    expect(cased.cabin, shape).toBe(bare.cabin);
    expect(cased.hull?.getAttribute('position').count, shape).toBeGreaterThan(
      bare.hull?.getAttribute('position').count ?? 0,
    );
  }
  shop.dispose();
});

/** Metres along a level line before it meets something solid. */
function clear(solids: readonly Solid[], from: readonly [number, number, number], angle: number) {
  const along = [Math.cos(angle), 0, -Math.sin(angle)] as const;
  let nearest = Infinity;
  for (const { at, half, turn, lean = 0 } of solids) {
    const [x, z] = spin(from[0] - at[0], from[2] - at[2], -turn);
    const [dx, dz] = spin(along[0], along[2], -turn);
    // Into the frame of the box: level first, then along its own lean.
    const y = from[1] - at[1];
    const [c, s] = [Math.cos(lean), Math.sin(lean)];
    const hit = through([x * c + y * s, y * c - x * s, z], [dx * c, -dx * s, dz], half);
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

it('closes both levels of anything that climbs, except at its doorways', () => {
  for (const shape of ['slope', 'stairs', 'shaft']) {
    const solids = solidsOf(shape);
    const { ports } = shapeOf(shape);
    for (const { x, y, z, side } of ports) {
      const out = (side * Math.PI) / 2;
      // From just inside a doorway, out through it.
      for (const height of [0.3, 1.2, 1.8])
        for (const across of [-0.42, 0, 0.42]) {
          const [ox, oz] = spin(-0.5, across, out);
          const gap = clear(solids, [x + ox, y + height, z + oz], out);
          expect(gap, `${shape} ${String(side)} ${String(y)}`).toBe(Infinity);
        }
      const [ox, oz] = spin(-0.5, 0, out);
      for (const turn of [-0.42, 0.42])
        if (shape !== 'shaft')
          expect(clear(solids, [x + ox, y + 1, z + oz], out + turn * Math.PI)).toBeLessThan(2);
    }
  }
});

it('draws the floor of a passage where it is walked on', () => {
  const shop = new ModelShop();
  for (const shape of ['slope', 'stairs']) {
    const { climb } = shapeOf(shape);
    const cabin = shop.get(shape).cabin?.getAttribute('position');
    if (!climb || !cabin) throw new Error('Not a climb');
    for (let x = climb.from + 0.2; x < climb.to; x += 0.31) {
      // The highest face over the middle of the passage and below the knee.
      let top = -Infinity;
      const floor = floorAt({ climb }, x);
      for (let i = 0; i < cabin.count; i += 3) {
        const xs = [0, 1, 2].map((n) => cabin.getX(i + n));
        const ys = [0, 1, 2].map((n) => cabin.getY(i + n));
        const zs = [0, 1, 2].map((n) => cabin.getZ(i + n));
        if (Math.min(...xs) > x || Math.max(...xs) < x) continue;
        if (Math.min(...zs) > 0.3 || Math.max(...zs) < 0.3) continue;
        const height = ys.reduce((sum, y) => sum + y, 0) / 3;
        if (height < floor + 0.4) top = Math.max(top, height);
      }
      expect(Math.abs(top - floor), `${shape} at ${x.toFixed(2)}`).toBeLessThan(0.16);
    }
  }
  shop.dispose();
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

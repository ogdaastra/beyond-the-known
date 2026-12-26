import { afterAll, beforeAll, expect, it } from 'vitest';
import definitions from '../../content/modules/habitat.json';
import { moduleDefinitionSchema, type ColliderHandle, type Vec3 } from '../../src/contracts';
import { doorsBetween } from '../../src/expedition/doorways';
import type { Expedition } from '../../src/expedition/expedition';
import { spin } from '../../src/expedition/habitat-shapes';
import { coverSolid, doorSolid, solidsOf, type Solid } from '../../src/expedition/habitat-solids';
import { Habitats, homeSchema, type Pose } from '../../src/expedition/habitats';
import { createRapierPhysics, type RapierPhysics } from '../../src/physics/rapier-physics';

let physics: RapierPhysics;
beforeAll(async () => {
  physics = await createRapierPhysics();
});
afterAll(() => {
  physics.dispose();
});

const modules = definitions.map((entry) => moduleDefinitionSchema.parse(entry));
const piece = (id: number, module: string, x: number, y: number, z: number, turn = 0) => ({
  ...{ id, module, x, y, z, turn },
  ...{ host: null, bay: null, depth: 0 },
});

/** Two rooms with a corridor between them, a way up from the second, and an airlock on its side. */
function build() {
  const habitats = new Habitats(
    modules,
    () => 10,
    () => 0,
  );
  habitats.restore(
    homeSchema.array().parse([
      {
        ...{ id: 1, origin: [200, 5, -40], heading: 0.7, charge: 0, storage: [] },
        pieces: [
          piece(1, 'hab_room', 0, 0, 0),
          piece(2, 'hab_corridor', 5, 0, 0),
          piece(3, 'hab_room', 10, 0, 0),
          piece(4, 'hab_airlock', 10, 0, 4.5, 3),
          piece(5, 'hab_shaft', 14.75, 0, 0),
          piece(6, 'hab_room', 19.5, 4, 0),
        ],
      },
    ]),
  );
  const [home] = habitats.homes;
  if (!home) throw new Error('No home');
  const put = ({ x, y, z, angle }: Pose, { at, half, turn, lean }: Solid): ColliderHandle => {
    const [dx, dz] = spin(at[0], at[2], angle);
    return physics.addCollider({
      group: 'static',
      position: home.toWorld(x + dx, y + at[1], z + dz),
      turn: home.heading + angle + turn,
      ...(lean && { lean }),
      shape: { kind: 'box', halfExtents: half },
    });
  };
  for (const room of home.pieces)
    for (const solid of solidsOf(habitats.module(room.module).shape))
      put(habitats.pose(home, room), solid);
  for (const { port } of habitats.openPorts())
    put({ ...port, angle: (port.side * Math.PI) / 2 }, coverSolid);
  return { kit: { habitats } as unknown as Expedition, habitats, home, put };
}

it('leads from door to door, with nothing in the way until one of them is shut', () => {
  const { kit, habitats, home, put } = build();
  const free = (from: Vec3, to: Vec3) => {
    const way: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    return !physics.raycast(from, way, Math.hypot(...way), ['built']);
  };
  const clear = (points: readonly Vec3[]) =>
    points.every((point, i) => !i || free(points[i - 1] ?? point, point));
  const through = (from: Vec3, to: Vec3) => [from, ...doorsBetween(kit, from, to), to];

  const [first, second] = [home.toWorld(1, 1.6, 1.8), home.toWorld(10, 1.6, -1.8)];
  const upper = home.toWorld(19, 5.6, 1);
  const outside = home.toWorld(6, 1.6, 9);

  expect(doorsBetween(kit, first, first)).toHaveLength(0);
  expect(free(first, second)).toBe(false);
  expect(through(first, second)).toHaveLength(4);
  expect(clear(through(first, second))).toBe(true);
  // Up a shaft it goes through the hatch as well.
  expect(through(first, upper)).toHaveLength(7);
  expect(clear(through(first, upper))).toBe(true);
  // Out of doors by the airlock, and the same way back.
  const out = through(second, outside);
  expect(out).toHaveLength(4);
  expect(clear(out)).toBe(true);
  expect(through(outside, second)).toEqual([...out].reverse());

  const lock = home.pieces.find(({ id }) => id === 4);
  if (!lock) throw new Error('No airlock');
  put(habitats.pose(home, lock), doorSolid(1.41));
  expect(clear(out)).toBe(false);
  expect(clear(through(first, second))).toBe(true);
});

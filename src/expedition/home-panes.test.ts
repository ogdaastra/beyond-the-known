import { expect, it } from 'vitest';
import { moduleDefinitionSchema, type Vec3 } from '../contracts';
import { through } from '../core/panes';
import { Walls } from '../core/walls';
import { Habitats, homeSchema } from './habitats';
import { panesOf, roofsOf } from './home-panes';
import { HomeWalls } from './home-walls';

const files = import.meta.glob<unknown[]>('../../content/modules/*.json', {
  eager: true,
  import: 'default',
});
const modules = Object.values(files)
  .flat()
  .map((entry) => moduleDefinitionSchema.parse(entry));

/** A room, or a dome, with a wide window on one side of it. */
function house(room: string, depth = 20) {
  const habitats = new Habitats(
    modules,
    () => 10,
    () => 0,
  );
  const piece = (id: number, module: string, more: object) => ({
    ...{ id, module, x: 0, y: 0, z: 0, turn: 0, host: null, bay: null, depth },
    ...more,
  });
  habitats.restore([
    {
      ...{ id: 1, origin: [40, -20, -7], heading: 0.7, charge: 30, storage: [] },
      pieces: [piece(1, room, {}), piece(2, 'hab_window', { z: -4, turn: 1 })],
    },
  ]);
  const [home] = habitats.homes;
  if (!home) throw new Error('No home');
  return { habitats, home };
}

it.each([
  ['hab_room', 3 + 3],
  ['hab_dome', 3 + 3 + 8],
])('finds every window of %s, with a room behind it and the sea before it', (room, count) => {
  const { habitats, home } = house(room);
  const walls = new Walls();
  walls.update([...new HomeWalls(habitats).all()]);
  const panes = panesOf(habitats, home);
  expect(panes).toHaveLength(count);
  const eye = home.toWorld(0, 1.5, 0);
  for (const pane of panes) {
    const { at, out } = pane;
    const by = (metres: number): Vec3 => [at[0] + out[0] * metres, at[1], at[2] + out[1] * metres];
    expect(Math.hypot(...out)).toBeCloseTo(1);
    // Nobody calls at the band over a door, which has the roof of the porch before it.
    if (!pane.high) expect(walls.gap(by(1.4))).toBeGreaterThan(0.3);
    expect(walls.gap(by(-0.8))).toBeLessThan(0);
    // Out of the middle of the room, all but the two sides of the wide window are looked through.
    const straight = (at[0] - eye[0]) * out[0] + (at[2] - eye[2]) * out[1];
    if (straight > 2) expect(through([pane], eye, by(0.5))).toBe(true);
    expect(through([pane], eye, by(-0.5))).toBe(false);
  }
  // Nothing is seen through the wall beside a round one.
  const round = panes.filter((pane) => pane.round);
  const [first] = round;
  if (!first) throw new Error('No round window');
  const { at, out } = first;
  expect(through(round, eye, [at[0] + out[0] - out[1], at[1], at[2] + out[1] + out[0]])).toBe(
    false,
  );
});

it('has none on land, and keeps its lights turned down in a save', () => {
  const dry = house('hab_room', 0);
  expect(panesOf(dry.habitats, dry.home)).toEqual([]);
  expect(panesOf(dry.habitats, dry.home, 'weather')).toHaveLength(6);
  const { habitats, home } = house('hab_room');
  expect(habitats.capture()[0]).not.toHaveProperty('dim');
  home.dim = true;
  const saved = homeSchema.array().parse(JSON.parse(JSON.stringify(habitats.capture())));
  habitats.restore(saved);
  expect(habitats.homes[0]?.dim).toBe(true);
});

it('has a roof that drips on dry land only, just past its walls', () => {
  const { habitats, home } = house('hab_room', 0);
  const [roof] = roofsOf(habitats, home.origin);
  if (!roof) throw new Error('No roof');
  const [x, y, z] = home.toLocal(roof.under(1, 0));
  expect([x, z].map(Math.abs).sort((a, b) => a - b)).toEqual([
    expect.closeTo(0, 1),
    expect.closeTo(3.15, 1),
  ]);
  expect(y).toBeCloseTo(0);
  expect(roofsOf(habitats, [400, 0, 0])).toEqual([]);
  const sunk = house('hab_room');
  expect(roofsOf(sunk.habitats, sunk.home.origin)).toEqual([]);
});

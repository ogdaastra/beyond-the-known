import { Mesh, type Group } from 'three';
import { expect, it } from 'vitest';
import { moduleDefinitionSchema } from '../contracts';
import { ModelShop } from './habitat-models';
import { HabitatPaint, HomeView } from './habitat-view';
import { Habitats, homeSchema } from './habitats';

const files = import.meta.glob<unknown[]>('../../content/modules/*.json', {
  eager: true,
  import: 'default',
});
const modules = Object.values(files)
  .flat()
  .map((entry) => moduleDefinitionSchema.parse(entry));

const ground = { heightAt: () => -20 };
/** A home whose first room is old, and whose last was built a moment ago. All of it is on legs. */
function stand() {
  const habitats = new Habitats(
    modules,
    () => 10,
    () => 0,
  );
  const piece = (id: number, module: string, x: number, since: number, depth = 14) => ({
    ...{ id, module, x, y: 0, z: 0, turn: 0, host: null, bay: null, depth, since },
  });
  habitats.restore([
    homeSchema.parse({
      ...{ id: 1, origin: [0, -14, 0], heading: 0.4, charge: 60, storage: [] },
      pieces: [
        ...[piece(1, 'hab_room', 0, 100), piece(2, 'hab_corridor', 5, 5000)],
        ...[piece(3, 'hab_room', 10, 9000), piece(4, 'hab_corridor', 15, 9500, 0)],
      ],
    }),
  ]);
  const [home] = habitats.homes;
  if (!home) throw new Error('No home');
  let root: Group | null = null;
  const render = { add: (group: Group) => void (root ??= group), remove: () => undefined };
  const view = new HomeView(render, new ModelShop(), new HabitatPaint(), habitats, home);
  return { view, hull: () => root?.getObjectByName('habitat-hull') };
}

it('grows over the legs of a room only as far as the room itself', () => {
  const { view, hull } = stand();
  view.rebuild(ground);
  const mesh = hull();
  if (!(mesh instanceof Mesh)) throw new Error('No hull');
  const { geometry } = mesh as Mesh;
  const [position, coat] = [geometry.getAttribute('position'), geometry.getAttribute('coat')];
  expect(coat.count).toBe(position.count);
  /** Since when things grow on whatever is far below the floor, by the room that is above it. */
  const legs = new Map<number, Set<number>>();
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > -1) continue;
    const room = Math.floor((position.getX(i) + 2.5) / 5);
    legs.set(room, (legs.get(room) ?? new Set()).add(coat.getW(i)));
  }
  expect([...legs].sort(([a], [b]) => a - b).map(([, since]) => [...since])).toEqual([
    [100],
    [5000],
    [9000],
    // Nothing grows on what is out of the water.
    [0],
  ]);
});

it('draws nothing yet of a home whose only room is still being put together', () => {
  const { view, hull } = stand();
  view.home.pieces = view.home.pieces.slice(0, 1);
  view.rebuild(ground, 1);
  expect(hull()).toBeUndefined();
});

it('leaves its legs behind when only its rooms go', () => {
  const lowest = (part: 'rooms' | 'ground') => {
    const { view, hull } = stand();
    view.rebuild(ground, null, part);
    const mesh = hull();
    if (!(mesh instanceof Mesh)) throw new Error('No hull');
    const { geometry } = mesh as Mesh;
    const [position, coat] = [geometry.getAttribute('position'), geometry.getAttribute('coat')];
    expect(coat.count).toBe(position.count);
    geometry.computeBoundingBox();
    return { low: geometry.boundingBox?.min.y ?? 0, high: geometry.boundingBox?.max.y ?? 0 };
  };
  expect(lowest('rooms').low).toBeGreaterThan(-1);
  expect(lowest('rooms').high).toBeGreaterThan(2);
  expect(lowest('ground').low).toBeLessThan(-5);
  expect(lowest('ground').high).toBeLessThan(1);
});

import { Mesh, SkinnedMesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { ItemDefinition } from '../contracts';
import { Decor, lumpOf, pieces } from './horizon-decor';
import { making } from './horizon-keepsakes';
import { built, place, rooms, spots } from './horizon-plan';
import { roomLight } from './horizon-view';

const items = Object.values(
  import.meta.glob<ItemDefinition[]>('../../content/items/*.json', {
    eager: true,
    import: 'default',
  }),
).flat();

const DOWN = new Vector3(0, -1, 0);
const meshes = (decor: Decor) =>
  decor.root.children.filter((child): child is Mesh => child instanceof Mesh);
/** The same thing in every place that takes it, or null. */
const filled = (pick: (stand: string, i: number) => string | null) =>
  spots.map(({ stand }, i) => pick(stand, i));

it('has something to choose from for every kind of place, and all of it can be made', () => {
  for (const stand of ['floor', 'top', 'wall'])
    expect(pieces.filter((one) => one.stand === stand).length, stand).toBeGreaterThanOrEqual(6);
  expect(new Set(pieces.map(({ key }) => key)).size).toBe(pieces.length);
  const known = new Set(items.map(({ id }) => id));
  for (const { key, ingredients } of pieces) {
    expect(making(key), key).not.toBeNull();
    for (const { item } of ingredients) expect(known, `${key}: ${item}`).toContain(item);
    // It is a home, and not another machine.
    expect(ingredients.reduce((sum, { count }) => sum + count, 0)).toBeLessThanOrEqual(8);
  }
});

it('is one solid mesh and one of glass, however full she is', () => {
  const decor = new Decor(roomLight());
  decor.show([]);
  expect(meshes(decor)).toHaveLength(0);
  const first = (stand: string) => pieces.find((one) => one.stand === stand)?.key ?? null;
  decor.show(filled(first));
  expect(meshes(decor)).toHaveLength(2);
  const [solid] = meshes(decor);
  // The same again costs nothing, and what does not belong there is left out.
  decor.show(filled(first));
  expect(meshes(decor)[0]).toBe(solid);
  decor.show(
    filled((stand) => (stand === 'wall' ? 'armchair' : stand === 'top' ? 'nothing' : null)),
  );
  expect(meshes(decor)).toHaveLength(0);
  decor.dispose();
});

// Two centimetres are lost in the lining of the walls.
it('keeps what stands on the floor out of the walls and the furniture', () => {
  for (const [i, { at, stand }] of spots.entries())
    for (const { key, stand: wanted } of pieces) {
      const lump = lumpOf(i, key);
      if (stand !== 'floor' || wanted !== 'floor') continue;
      if (!lump) throw new Error(key);
      const [x, , z] = lump.at;
      // Some places are right at a bulkhead, so the nearest room is asked for.
      const outside = ([x0, x1, , , z0, z1]: (typeof rooms)[keyof typeof rooms]) =>
        Math.max(x0 - at[0], at[0] - x1, z0 - at[2], at[2] - z1);
      const [room] = Object.values(rooms).sort((a, b) => outside(a) - outside(b));
      if (!room) throw new Error(`Spot ${String(i)} is in no room`);
      const [x0, x1, , , z0, z1] = room;
      const name = `${key} at ${String(i)}`;
      expect(x - lump.half[0], name).toBeGreaterThan(x0 - 0.03);
      expect(x + lump.half[0], name).toBeLessThan(x1 + 0.03);
      expect(z - lump.half[1], name).toBeGreaterThan(z0 - 0.03);
      expect(z + lump.half[1], name).toBeLessThan(z1 + 0.03);
      for (const [what, [bx0, bx1, , , bz0, bz1]] of Object.entries(built)) {
        const over = [x + lump.half[0] - bx0, bx1 + lump.half[0] - x];
        const deep = Math.min(...over, z + lump.half[1] - bz0, bz1 + lump.half[1] - z);
        expect(deep, `${name} in the ${what}`).toBeLessThan(0.03);
      }
    }
});

it('moves what is alive, and stops all but the clocks for whoever asked for stillness', () => {
  const decor = new Decor(roomLight());
  const wall = spots.findIndex(({ stand }) => stand === 'wall');
  const floor = spots.findIndex(({ stand }) => stand === 'floor');
  decor.show(filled((_, i) => (i === wall ? 'clock' : i === floor ? 'aquarium' : null)));
  const [solid] = meshes(decor);
  if (!(solid instanceof SkinnedMesh)) throw new Error('Nothing to move');
  const lie = () =>
    solid.skeleton.bones.map(({ position: p, quaternion: q }) => [...p.toArray(), ...q.toArray()]);
  const moved = (still: boolean) => {
    const before = lie();
    for (let i = 0; i < 90; i++) decor.update(1 / 60, DOWN, still);
    return lie().filter((bone, i) =>
      bone.some((v, k) => Math.abs(v - (before[i]?.[k] ?? 0)) > 1e-5),
    ).length;
  };
  decor.update(1 / 60, DOWN, false);
  expect(moved(false)).toBeGreaterThan(10);
  decor.update(1 / 60, DOWN, true);
  const hands = moved(true);
  expect(hands).toBeGreaterThan(0);
  expect(hands).toBeLessThanOrEqual(3);
  decor.dispose();
});

it('stands where the plan has its places', () => {
  const decor = new Decor(roomLight());
  const top = spots.findIndex(({ stand }) => stand === 'top');
  decor.show(filled((_, i) => (i === top ? 'globe' : null)));
  const [solid] = meshes(decor);
  solid?.geometry.computeBoundingBox();
  const box = solid?.geometry.boundingBox;
  const spot = spots[top];
  if (!box || !spot) throw new Error('No globe');
  const [x, y, z] = place(spot.at);
  const middle = box.getCenter(new Vector3());
  expect(Math.hypot(middle.x - x, middle.z - z)).toBeLessThan(0.08);
  expect(box.min.y).toBeCloseTo(y, 1);
  decor.dispose();
});

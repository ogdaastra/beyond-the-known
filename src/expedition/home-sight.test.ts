import { BufferAttribute, Matrix4, PerspectiveCamera, Sphere, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { moduleDefinitionSchema, type InSight, type Part } from '../contracts';
import { ModelShop, modelOf } from './habitat-models';
import { Habitats, Home, type Piece } from './habitats';
import { HomeSpaces } from './home-spaces';
import { RoomBatch } from './room-batch';

const [definitions = []] = Object.values(
  import.meta.glob<unknown[]>('../../content/modules/habitat.json', {
    eager: true,
    import: 'default',
  }),
);
const shop = new ModelShop();
const habitats = new Habitats(
  definitions.map((entry) => moduleDefinitionSchema.parse(entry)),
  () => 10,
  () => 0,
);
const piece = (id: number, module: string, more: Partial<Piece> = {}): Piece => ({
  ...{ id, module, x: 0, y: 0, z: 0, turn: 0, host: null, bay: null, depth: 8 },
  ...more,
});

/** A home, and which of its pieces are drawn for somebody at one place who looks at another. */
function built(...pieces: Piece[]) {
  const home = new Home(
    1,
    [0, 0, 0],
    0,
    () => 10,
    () => 0,
  );
  home.pieces = pieces;
  const at = (one: Piece) => {
    const { x, y, z, angle } = habitats.pose(home, one);
    return new Matrix4().makeRotationY(angle).setPosition(x, y, z);
  };
  const spaces = new HomeSpaces(
    habitats,
    home,
    pieces,
    (one) => shop.get(one ? modelOf(habitats.module(one.module)) : 'cover').glass,
    at,
  );
  const batch = new RoomBatch<Piece>();
  for (const one of pieces)
    batch.add(shop.get(modelOf(habitats.module(one.module))).cabin, at(one), one);
  const { geometry, owners } = batch.build();
  const parts = geometry.userData['parts'] as readonly Part[];
  const sight: InSight = spaces.over(
    owners.map((one) => spaces.of(one)),
    parts.map(({ center, radius }) => new Sphere(new Vector3(...center), radius)),
  );
  const seen = (from: readonly number[], to: readonly number[], wide = 70) => {
    const camera = new PerspectiveCamera(wide, 1.7, 0.05, 500);
    camera.position.fromArray(from);
    camera.lookAt(new Vector3().fromArray(to));
    camera.updateMatrixWorld();
    const sees = sight(camera, new Matrix4());
    return [...new Set(parts.flatMap((_, i) => (sees(i) ? [owners[i]?.id ?? 0] : [])))];
  };
  return { geometry, parts, seen };
}

describe('what somebody sees of a home', () => {
  // Two rooms with a passage between them, a dome on the second, and a bunk in either.
  const { seen } = built(
    piece(1, 'hab_room'),
    piece(2, 'hab_corridor', { x: 5 }),
    piece(3, 'hab_room', { x: 10 }),
    piece(4, 'hab_corridor', { x: 10, z: 5, turn: 3 }),
    piece(5, 'hab_dome', { x: 10, z: 10 }),
    piece(6, 'hab_bunk', { host: 1, bay: 1 }),
    piece(7, 'hab_bunk', { host: 3, bay: 1 }),
  );

  it('goes through open doorways and no further than they show', () => {
    const along = seen([-2, 1.6, 0], [10, 1.4, 0], 30);
    expect(along).toEqual(expect.arrayContaining([1, 2, 3]));
    expect(along).not.toContain(5);
  });

  it('leaves out what is behind a wall', () => {
    const back = seen([0, 1.6, 0], [-3, 1.5, 0.2]);
    expect(back).toContain(1);
    expect(back).not.toContain(2);
    expect(back).not.toContain(3);
  });

  it('sees both rooms from the doorway between them', () => {
    for (const x of [2.9, 3, 3.1]) {
      expect(seen([x, 1.6, 0], [6, 1.6, 0])).toContain(2);
      expect(seen([x, 1.6, 0], [0, 1.6, 0])).toContain(1);
    }
  });

  it('sees into a home through its windows from the sea, but not through the back of a wall', () => {
    expect(seen([0, 1.4, -8], [0, 1.4, 0])).toContain(1);
    expect(seen([10, 6, 16], [10, 1, 10])).toContain(5);
    // From straight over them there are only the glass in the roof of a passage, and the dome.
    const over = seen([4, 12, 0], [4.01, 0, 0]);
    expect(over).toContain(2);
    for (const room of [1, 6]) expect(over).not.toContain(room);
  });

  it('sees one part of a home from another through the glass of a dome', () => {
    expect(seen([10, 1.6, 9.2], [0, 1.4, 0])).toContain(1);
  });
});

describe('the rooms of a home in one shape', () => {
  const { geometry, parts } = built(
    piece(1, 'hab_room'),
    piece(2, 'hab_shelf', { host: 1, bay: 0 }),
  );
  const { index } = geometry;
  if (!index) throw new Error('No corners');

  it('has every triangle that the models have, and fewer corners to work out', () => {
    const shapes = ['room', 'shelf'].map((name) => shop.get(name).cabin);
    const total = shapes.reduce(
      (sum, shape) => sum + (shape?.getAttribute('position').count ?? 0),
      0,
    );
    expect(geometry.drawRange).toEqual({ start: 0, count: total });
    expect(parts.reduce((sum, { finest }) => sum + finest.count, 0)).toBe(total);
    expect(geometry.getAttribute('position').count).toBeLessThan(total / 2);
  });

  it('has simpler copies that stay as close as they say', () => {
    const position = geometry.getAttribute('position');
    const [a, b] = [new Vector3(), new Sphere()];
    for (const { center, radius, finest, simpler } of parts) {
      b.set(new Vector3(...center), radius + 1e-3);
      let last = finest.count;
      for (const { start, count, error } of simpler) {
        expect(count).toBeLessThan(last);
        last = count;
        for (let i = start; i < start + count; i++)
          expect(b.containsPoint(a.fromBufferAttribute(position, index.getX(i)))).toBe(true);
        expect(error).toBeGreaterThan(0);
      }
    }
    expect(index).toBeInstanceOf(BufferAttribute);
  });
});

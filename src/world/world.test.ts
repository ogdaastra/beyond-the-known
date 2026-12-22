import { afterEach, expect, it, vi } from 'vitest';
import {
  Mesh,
  BufferGeometry,
  InstancedMesh,
  Matrix4,
  Vector3,
  type Material,
  type BoxGeometry,
} from 'three';
import {
  type ColliderDesc,
  emptyContentBundle,
  QUALITY_PRESETS,
  type RegionDefinition,
} from '../contracts';
import { meshTerrain } from './terrain/mesh';
import type { MeshReply, MeshRequest } from './terrain/mesher';
import { makeApproach } from './trail';
import { bakeEntrance } from './entrance';
import { createWorld } from './world';

const layout = {
  start: 'west',
  tiles: [
    { x: -1, z: 0, file: 'west.bin' },
    // Far enough off to be drawn in outline only.
    { x: 4, z: 0, file: 'east.bin' },
  ],
  water: [{ min: [-128, 0], max: [-32, 64], surfaceY: 4, current: [1, 0, 0] }],
};
const west: RegionDefinition = {
  schemaVersion: 1,
  id: 'west',
  name: 'West',
  biome: 'test',
  bounds: { min: [-128, -10, 0], max: [0, 20, 128] },
  adjacent: [],
  spawn: [-128, 0, 0],
};
const east: RegionDefinition = {
  ...west,
  id: 'east',
  bounds: { min: [0, -10, 0], max: [640, 20, 128] },
};
const terminate = vi.fn();
class WorkerStub {
  onmessage?: (reply: { data: MeshReply }) => void;
  postMessage({ heights, lod }: MeshRequest) {
    this.onmessage?.({ data: { mesh: meshTerrain(heights, lod) } });
  }
  terminate = terminate;
}

function setup() {
  vi.stubGlobal('Worker', WorkerStub);
  const heights = new Float32Array(67 * 67);
  heights[67 + 2] = 2;
  heights[134 + 1] = 4;
  heights[134 + 2] = 10;
  const fetchTile = vi.fn((url: string) =>
    Promise.resolve(url.endsWith('.json') ? Response.json(layout) : new Response(heights)),
  );
  vi.stubGlobal('fetch', fetchTile);
  const emit = vi.fn<(type: string, payload: unknown) => void>(),
    add = vi.fn(),
    remove = vi.fn(),
    removeCollider = vi.fn(),
    addCollider = vi.fn<(desc: ColliderDesc) => { id: number }>(() => ({ id: 1 }));
  const services = {
    bus: { emit },
    content: {
      bundle: {
        ...emptyContentBundle(),
        regions: [{ ...west, id: 'old', deprecated: true }, west, east],
      },
    },
    render: { quality: QUALITY_PRESETS.low, add, remove },
    physics: { addCollider, removeCollider },
  };
  return { services, fetchTile, emit, add, remove, addCollider, removeCollider };
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('waits for full ground, samples both planes and swaps colliders with detail', async () => {
  const { services, add, remove, addCollider, removeCollider, fetchTile } = setup();
  const world = await createWorld(services);
  expect(world.spawnPoint()).toEqual(west.spawn);
  const mesh: unknown = add.mock.calls[0]?.[0];
  if (!(mesh instanceof Mesh) || !(mesh.geometry instanceof BufferGeometry))
    throw new Error('No mesh');
  const geometry = mesh.geometry as BufferGeometry;
  const disposed = vi.spyOn(geometry, 'dispose');
  expect(mesh.position.toArray()).toEqual([-128, 0, 0]);
  expect(addCollider).toHaveBeenCalledWith({
    position: [-128, 0, 0],
    group: 'terrain',
    shape: {
      kind: 'trimesh',
      vertices: geometry.getAttribute('position').array,
      indices: geometry.index?.array,
    },
  });
  expect(world.heightAt(-127.5, 0.5)).toBe(1.5);
  expect(world.heightAt(-127, 1)).toBe(3);
  expect(world.heightAt(-126.5, 1.5)).toBe(6.5);
  expect(world.heightAt(0, 0)).toBeNull();
  await vi.waitFor(() => {
    expect(add).toHaveBeenCalledTimes(2);
  });
  expect(fetchTile).toHaveBeenCalledTimes(3);
  expect(world.heightAt(512, 0)).toBeNull();
  expect(addCollider).toHaveBeenCalledOnce();
  await expect(world.prepareGround([513, 50, 1])).resolves.toBe(3);
  await vi.waitFor(() => {
    expect(world.heightAt(-128, 0)).toBeNull();
  });
  expect(removeCollider).toHaveBeenCalledOnce();
  world.dispose();
  world.dispose();
  expect(disposed).toHaveBeenCalledOnce();
  expect(remove).toHaveBeenCalledTimes(4);
  expect(removeCollider).toHaveBeenCalledTimes(2);
  expect(terminate).toHaveBeenCalledOnce();
  expect(world.heightAt(513, 1)).toBeNull();
});

it('uses half-open 3D bounds, ignores retired regions and announces a region once well inside it', async () => {
  const { services, emit } = setup();
  const world = await createWorld(services);
  expect(world.regionAt([-1, 20, 0])).toBeNull();
  expect(world.regionAt([0, 0, 0])).toBe('east');
  // Wandering over the line and back is no arrival. Going on past it is.
  for (const x of [-2, 0, 4.9, -1, 5, -4, -5.1, 1, 640, 1]) world.setFocus([x, 0, 0]);
  expect(
    emit.mock.calls.filter(([type]) => type === 'world:region-entered').map((call) => call[1]),
  ).toEqual([
    { region: 'west', previous: null },
    { region: 'east', previous: 'west' },
    { region: 'west', previous: 'east' },
    { region: 'east', previous: null },
  ]);
  world.dispose();
});

it('clips water to its footprint and the loaded bed', async () => {
  const { services } = setup();
  const world = await createWorld(services);
  expect(world.sampleWater([-127, 3, 1])).toEqual({
    submerged: true,
    depth: 1,
    surfaceY: 4,
    current: [1, 0, 0],
  });
  expect(world.sampleWater([-127, 4, 1])).toEqual({
    submerged: false,
    depth: 0,
    surfaceY: 4,
    current: null,
  });
  expect(world.sampleWater([-127, 2, 1]).surfaceY).toBeNull();
  expect(world.sampleWater([-126, 12, 2]).surfaceY).toBeNull();
  expect(world.sampleWater([-32, 2, 0]).surfaceY).toBeNull();
  world.dispose();
});

it('keeps the sea out of an air pocket until it is let go', async () => {
  const { services } = setup();
  const world = await createWorld(services);
  let level = -Infinity;
  const release = world.addAirPocket?.({
    sample: ([x]) => (x < -126.5 ? { level, stale: true } : null),
  });
  // Dry inside, however deep the water outside is.
  expect(world.sampleWater([-127, 3, 1])).toMatchObject({
    submerged: false,
    depth: 0,
    around: 1,
    stale: true,
  });
  level = 3.5;
  expect(world.sampleWater([-127, 3, 1])).toMatchObject({ submerged: true, surfaceY: 3.5 });
  expect(world.sampleWater([-126, 3, 1]).around).toBeUndefined();
  // Above the sea a pocket changes nothing.
  expect(world.sampleWater([-127, 4, 1]).around).toBeUndefined();
  release?.();
  expect(world.sampleWater([-127, 3, 1])).toMatchObject({ submerged: true, depth: 1 });
  world.dispose();
});

it('adds what moves through the sea to the current, in the water only', async () => {
  const { services } = setup();
  const world = await createWorld(services);
  let near = true;
  const stop = world.addWaterMover?.((_, out) => {
    if (!near) return false;
    [out[0], out[1], out[2]] = [0.5, 1, -2];
    return true;
  });
  const second = world.addWaterMover?.((_, out) => {
    [out[0], out[1], out[2]] = [0, 0, 1];
    return true;
  });
  expect(world.sampleWater([-127, 3, 1]).current).toEqual([1.5, 1, -1]);
  near = false;
  expect(world.sampleWater([-127, 3, 1]).current).toEqual([1, 0, 1]);
  expect(world.sampleWater([-127, 4, 1]).current).toBeNull();
  stop?.();
  second?.();
  // What passed leaves the authored current as it was.
  expect(world.sampleWater([-127, 3, 1]).current).toEqual([1, 0, 0]);
  world.dispose();
});

it('says when all the land around has been raised', async () => {
  const { services, add } = setup();
  const world = await createWorld(services);
  await world.settled();
  expect(add).toHaveBeenCalledTimes(2);
  await world.settled();
  const waiting = world.prepareGround([512, 0, 0]).then(() => world.settled());
  await expect(waiting).resolves.toBeUndefined();
  world.dispose();
});

it('rejects unavailable or superseded relocation without leaking pending work', async () => {
  const { services } = setup();
  const world = await createWorld(services);
  await expect(world.prepareGround([0, 0, 0])).rejects.toThrow('unavailable');
  const pending = world.prepareGround([512, 0, 0]);
  world.setFocus([-128, 0, 0]);
  await expect(pending).rejects.toThrow('cancelled');
  const next = world.prepareGround([512, 0, 0]);
  world.dispose();
  await expect(next).rejects.toThrow('cancelled');
});

it('rolls back a failed collider before rejecting boot', async () => {
  const { services, addCollider, remove } = setup();
  addCollider.mockImplementation(() => {
    throw new Error('bad collider');
  });
  await expect(createWorld(services)).rejects.toThrow('bad collider');
  expect(remove).toHaveBeenCalledOnce();
  expect(terminate).toHaveBeenCalledOnce();
});

it('rejects duplicate layout coordinates before starting the worker', async () => {
  const { services, fetchTile } = setup();
  fetchTile.mockResolvedValueOnce(
    Response.json({ ...layout, tiles: layout.tiles.concat(layout.tiles) }),
  );
  await expect(createWorld(services)).rejects.toThrow('Duplicate');
  expect(fetchTile).toHaveBeenCalledOnce();
});

it('publishes stable render bounds and matches point queries on both sides of a shared edge', async () => {
  const { services, fetchTile } = setup();
  const water = [...layout.water, { min: [-32, 0], max: [0, 64], surfaceY: 2 }];
  fetchTile.mockResolvedValueOnce(Response.json({ ...layout, water }));
  const world = await createWorld(services);
  const bounds = world.waterSurfaces;
  expect(bounds).toEqual(water.map(({ min, max, surfaceY }) => ({ min, max, surfaceY })));
  for (const x of [-128, -32.01, -32, -0.01, 0]) {
    for (const z of [0, 63.99, 64]) {
      const hit = bounds?.find(
        ({ min, max }) => x >= min[0] && x < max[0] && z >= min[1] && z < max[1],
      );
      expect(world.sampleWater([x, 1, z]).surfaceY).toBe(hit?.surfaceY ?? null);
    }
  }
  await world.prepareGround([512, 0, 0]);
  await vi.waitFor(() => {
    expect(world.heightAt(-128, 0)).toBeNull();
  });
  expect(world.sampleWater([-128, 1, 0]).surfaceY).toBeNull();
  expect(world.waterSurfaces).toBe(bounds);
  world.dispose();
});

it('rejects overlapping passage tiles before installing any shell', async () => {
  const { services, add } = setup();
  await expect(
    createWorld({
      ...services,
      passage: [-20, 0, 24],
      underwater: [{ name: 'submerged', position: [-80, -12, 44], lift: 4 }],
    }),
  ).rejects.toThrow('Overlapping passage tiles');
  expect(add).not.toHaveBeenCalled();
});

it.each([0, 4, 6])(
  'installs a passage with %d m lift over the ground and retires its shell and collider with the tile',
  async (lift) => {
    const { services, add, remove, addCollider, removeCollider } = setup();
    const position = [-20, 0, 24] as const;
    const world = await createWorld({
      ...services,
      ...(lift ? { underwater: [{ name: 'submerged', position, lift }] } : { passage: position }),
    });
    expect(world.heightAt(-20, 20)).toBe(0);
    const arch: unknown = add.mock.calls[1]?.[0];
    if (!(arch instanceof Mesh) || !(arch.geometry instanceof BufferGeometry))
      throw new Error('Missing passage');
    const geometry = arch.geometry as BufferGeometry;
    const shape = bakeEntrance(lift);
    expect(arch.position.toArray()).toEqual(position);
    expect(geometry.getAttribute('position').array).toEqual(shape.vertices);
    expect(geometry.getIndex()?.array).toEqual(shape.indices);
    expect(addCollider).toHaveBeenCalledWith({ position, shape, group: 'static' });
    const disposed = vi.spyOn(geometry, 'dispose');
    await world.prepareGround([513, 50, 1]);
    await vi.waitFor(() => {
      expect(remove).toHaveBeenCalledWith(arch);
    });
    expect(disposed).toHaveBeenCalledOnce();
    expect(removeCollider).toHaveBeenCalledTimes(2);
    world.dispose();
    expect(removeCollider).toHaveBeenCalledTimes(3);
  },
);

it('keeps a visible ledge at low detail and releases its static collider on demotion', async () => {
  const { services, add, remove, addCollider, removeCollider } = setup();
  const position = [-12, 1, 12] as const;
  const halfExtents = [2, 2, 2] as const;
  const world = await createWorld({
    ...services,
    ledges: [{ id: 'climb_test', position, halfExtents }],
  });
  expect(addCollider).toHaveBeenCalledWith({
    position,
    group: 'static',
    shape: { kind: 'box', halfExtents },
    userData: 'climb_test',
  });
  const shelf: unknown = add.mock.calls[1]?.[0];
  if (!(shelf instanceof Mesh)) throw new Error('Missing ledge');
  expect(shelf.position.toArray()).toEqual(position);
  const disposed = vi.spyOn(shelf.geometry as BufferGeometry, 'dispose');
  await world.prepareGround([513, 50, 1]);
  await vi.waitFor(() => {
    expect(remove).toHaveBeenCalledWith(shelf);
  });
  expect(disposed).toHaveBeenCalledOnce();
  expect(add.mock.calls.filter(([o]) => o instanceof Mesh && o.name === 'climb_test')).toHaveLength(
    2,
  );
  expect(removeCollider).toHaveBeenCalledTimes(2);
  world.dispose();
  expect(removeCollider).toHaveBeenCalledTimes(3);
});

it('batches stone by tile, matches the displayed collision and releases it on departure', async () => {
  const { services, add, remove, addCollider, removeCollider } = setup();
  const world = await createWorld({
    ...services,
    stones: [
      [[-18, 0, 10], [3, 4, 2], 0.45],
      [[-16, 0, 12], [2, 3, 2], 0.21],
      [[516, 0, 20], [2, 3, 3], 0.35],
    ],
  });
  const batch: unknown = add.mock.calls[1]?.[0];
  if (!(batch instanceof InstancedMesh)) throw new Error('Missing stone batch');
  expect(batch.count).toBe(2);
  const dispose = vi.spyOn(batch, 'dispose');
  const geometry = batch.geometry as BoxGeometry;
  const release = vi.spyOn(geometry, 'dispose');
  const { shape } = addCollider.mock.calls[0]?.[0] ?? {};
  if (shape?.kind !== 'trimesh') throw new Error('Missing stone collision');
  const pos = geometry.getAttribute('position');
  const index = geometry.getIndex();
  if (!index) throw new Error('No stone indices');
  const transform = new Matrix4();
  const point = new Vector3();
  for (let i = 0; i < batch.count; i++) {
    batch.getMatrixAt(i, transform);
    for (let j = 0; j < pos.count; j++) {
      point.fromBufferAttribute(pos, j).applyMatrix4(transform);
      expect(
        point.distanceTo(new Vector3().fromArray(shape.vertices, 3 * (i * pos.count + j))),
      ).toBeLessThan(0.00001);
    }
    for (let j = 0; j < index.count; j++)
      expect(shape.indices[i * index.count + j]).toBe(index.getX(j) + i * pos.count);
  }
  await world.prepareGround([513, 50, 1]);
  await vi.waitFor(() => {
    expect(remove).toHaveBeenCalledWith(batch);
  });
  expect(dispose).toHaveBeenCalledOnce();
  expect(release).toHaveBeenCalledOnce();
  expect(removeCollider).toHaveBeenCalledTimes(2);
  world.dispose();
  expect(removeCollider).toHaveBeenCalledTimes(4);
});

it('releases the approach geometry and material with its full tile', async () => {
  const { services, remove, addCollider } = setup();
  const world = await createWorld({
    ...services,
    // The test layout starts one tile west of the real pad.
    approach: (chunk, ground) => makeApproach({ ...chunk, x: chunk.x + 1 }, ground),
  });
  const trail: unknown = services.render.add.mock.calls[1]?.[0];
  if (!(trail instanceof Mesh)) throw new Error('Missing approach');
  const geometry = vi.spyOn(trail.geometry as BufferGeometry, 'dispose');
  const material = vi.spyOn(trail.material as Material, 'dispose');
  expect(addCollider).toHaveBeenCalledOnce();
  await world.prepareGround([513, 50, 1]);
  await vi.waitFor(() => {
    expect(remove).toHaveBeenCalledWith(trail);
  });
  world.dispose();
  expect(geometry).toHaveBeenCalledOnce();
  expect(material).toHaveBeenCalledOnce();
});

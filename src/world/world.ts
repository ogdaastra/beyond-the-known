import type { makeBearings } from './wayfinding';
import type { makeApproach } from './trail';
import { cutStone, stoneBatch, type Stone } from './stone';
import type { Ledge } from './ledges';
import {
  type BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Mesh,
  MeshLambertMaterial,
} from 'three';
import { z } from 'zod';
import {
  regionId,
  stableIdSchema,
  type GameServices,
  type RegionId,
  type Vec3,
  type AirPocket,
  type WaterMover,
  type WaterSample,
  type WorldService,
  type ColliderHandle,
} from '../contracts';
import { CHUNK_SIZE, chunkIndex, type Chunk } from './chunk-grid';
import type { Passage } from './shelf-passages';
import { bakeEntrance } from './entrance';
import { ChunkStream } from './chunk-stream';
import { TerrainMesher } from './terrain/mesher';
import { groundHeight, type TerrainMesh } from './terrain/mesh';
import { createPresence } from './places';

const index = z.int().min(-6).max(5);
const point = z.tuple([z.number(), z.number()]);
const layoutSchema = z.strictObject({
  start: stableIdSchema,
  tiles: z.array(
    z.strictObject({ x: index, z: index, file: z.string().regex(/^[a-z0-9_-]+\.bin$/) }),
  ),
  water: z.array(
    z
      .strictObject({
        min: point,
        max: point,
        surfaceY: z.number().min(-512).max(512),
        current: z.tuple([z.number(), z.number(), z.number()]).optional(),
      })
      .refine(({ min, max }) => min[0] < max[0] && min[1] < max[1], 'Empty water footprint'),
  ),
});
interface Services {
  ledges?: readonly Ledge[];
  stones?: readonly Stone[];
  bus: Pick<GameServices['bus'], 'emit'>;
  content: Pick<GameServices['content'], 'bundle'>;
  render: Pick<GameServices['render'], 'add' | 'remove' | 'quality'>;
  physics: Pick<GameServices['physics'], 'addCollider' | 'removeCollider'>;
  underwater?: readonly Passage[];
  passage?: Vec3;
  bearings?: typeof makeBearings;
  approach?: typeof makeApproach;
}
export interface StreamedWorld extends WorldService {
  prepareGround(position: Vec3): Promise<number>;
  /** Resolves when all the land around the last place asked for is standing. */
  settled(): Promise<void>;
  dispose(): void;
}

// Two regions share a line, not a door. Go this far past it before the new one is announced, so
// somebody drifting along the line is not told where they are over and over.
const PAST_THE_LINE = 5;

const dry: WaterSample = Object.freeze({
  submerged: false,
  depth: 0,
  surfaceY: null,
  current: null,
});

// Numeric keys avoid allocating strings on the hot path. Only valid in the grid.
function slot(x: number, z: number): number {
  return x >= -6 && x < 6 && z >= -6 && z < 6 ? (z + 6) * 12 + x + 6 : -1;
}

interface Waiter {
  slot: number;
  resolve: () => void;
  reject: (reason: unknown) => void;
}

/** Composition-root entry point. Resolve only after the spawn collider is live. */
export async function createWorld({
  bus,
  ledges = [],
  stones = [],
  content,
  render,
  physics,
  underwater = [],
  passage,
  bearings,
  approach,
}: Services): Promise<StreamedWorld> {
  const response = await fetch('/streamed/world.json');
  if (!response.ok) throw new Error(`World layout request failed (${response.status})`);
  const layout = layoutSchema.parse(await response.json());
  const arches = new Map<number, Passage>();
  const passages: readonly Passage[] = passage
    ? [{ name: 'basin-passage', position: passage, lift: 0 }, ...underwater]
    : underwater;
  for (const entry of passages) {
    const [x, , z] = entry.position;
    const key = slot(chunkIndex(x), chunkIndex(z));
    if (arches.has(key)) throw new Error('Overlapping passage tiles');
    arches.set(key, entry);
  }
  const sources = new Map<number, string>();
  for (const tile of layout.tiles) {
    const id = slot(tile.x, tile.z);
    if (sources.has(id)) throw new Error('Duplicate terrain tile');
    sources.set(id, `/streamed/${tile.file}`);
  }
  const regions = content.bundle.regions
    .filter((r) => !r.deprecated)
    .map((r) => ({ ...r, id: regionId(r.id) }));
  const start = regions.find((r) => r.id === layout.start)?.spawn;
  if (!start) throw new Error('Missing start region or spawn');
  const spawn: Vec3 = [...start];
  const pockets = new Set<AirPocket>();
  const movers = new Set<WaterMover>();
  const flow: [number, number, number] = [0, 0, 0];
  const push: [number, number, number] = [0, 0, 0];
  const inside: { -readonly [K in keyof WaterSample]: WaterSample[K] } = {
    submerged: false,
    depth: 0,
    surfaceY: null,
    current: null,
    around: 0,
    stale: false,
  };
  const water: { submerged: boolean; depth: number; surfaceY: number; current: Vec3 | null } = {
    submerged: false,
    depth: 0,
    surfaceY: 0,
    current: null,
  };
  const ground = new Map<number, TerrainMesh>();
  const mesher = new TerrainMesher(({ x, z }) => sources.get(slot(x, z)) ?? null);
  const material = new MeshLambertMaterial({ color: 0x84948b, emissive: 0x2b3839 });
  let previous: RegionId | null = null;
  let waiting: Waiter | undefined;
  let disposed = false;

  function install(chunk: Chunk, data: TerrainMesh) {
    let arch: Mesh | undefined;
    let fins: ReturnType<typeof makeBearings>;
    let trail: ReturnType<typeof makeApproach>;
    const id = slot(chunk.x, chunk.z);
    const position: Vec3 = [chunk.x * CHUNK_SIZE, 0, chunk.z * CHUNK_SIZE];
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(data.positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(data.normals, 3));
    geometry.setIndex(new BufferAttribute(data.indices, 1));
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...position);
    let collider: ColliderHandle | undefined;
    const shelves: Mesh<BoxGeometry>[] = [];
    const walls: ColliderHandle[] = [];
    let rocks: ReturnType<typeof stoneBatch> | undefined;
    function release() {
      for (const handle of walls) physics.removeCollider(handle);
      if (rocks) {
        render.remove(rocks.mesh);
        rocks.mesh.dispose();
        rocks.mesh.geometry.dispose();
      }
      for (const shelf of shelves) {
        render.remove(shelf);
        shelf.geometry.dispose();
      }
      if (ground.get(id) === data) ground.delete(id);
      if (collider) physics.removeCollider(collider);
      render.remove(mesh);
      geometry.dispose();
      if (fins) {
        render.remove(fins.mesh);
        fins.dispose();
      }
      if (trail) {
        render.remove(trail);
        trail.geometry.dispose();
        trail.material.dispose();
      }
      if (arch) {
        render.remove(arch);
        arch.geometry.dispose();
      }
    }
    try {
      render.add(mesh);
      fins = bearings?.(chunk, data, content.bundle.discoveries);
      if (fins) {
        render.add(fins.mesh);
        walls.push(
          physics.addCollider({
            shape: fins.shape,
            userData: 'route-stone',
            position: [0, 0, 0],
            group: 'static',
          }),
        );
      }
      trail = approach?.(chunk, data);
      if (trail) render.add(trail);
      const local = stones.filter(
        ([[x, , z]]) => chunkIndex(x) === chunk.x && chunkIndex(z) === chunk.z,
      );
      if (local.length) {
        rocks = stoneBatch(local, material, chunk.lod === 'full');
        render.add(rocks.mesh);
        if (rocks.shape)
          walls.push(
            physics.addCollider({ position: [0, 0, 0], shape: rocks.shape, group: 'static' }),
          );
      }
      for (const { id: userData, position: centre, halfExtents } of ledges) {
        if (chunkIndex(centre[0]) !== chunk.x || chunkIndex(centre[2]) !== chunk.z) continue;
        const [x, y, z] = halfExtents;
        const shelf = new Mesh(cutStone(true, chunk.lod === 'full').scale(x, y, z), material);
        shelf.name = userData;
        shelf.position.set(...centre);
        shelves.push(shelf);
        render.add(shelf);
        if (chunk.lod === 'full')
          walls.push(
            physics.addCollider({
              position: centre,
              shape: { kind: 'box', halfExtents },
              group: 'static',
              userData,
            }),
          );
      }
      const entry = arches.get(id);
      if (entry) {
        const shape = bakeEntrance(entry.lift);
        const shell = new BufferGeometry();
        shell.setAttribute('position', new BufferAttribute(shape.vertices, 3));
        shell.setIndex(new BufferAttribute(shape.indices, 1));
        shell.computeVertexNormals();
        arch = new Mesh(shell, material);
        arch.name = entry.name;
        arch.position.set(...entry.position);
        render.add(arch);
        if (chunk.lod === 'full')
          walls.push(physics.addCollider({ shape, position: entry.position, group: 'static' }));
      }
      if (chunk.lod === 'full') {
        collider = physics.addCollider({
          position,
          group: 'terrain',
          shape: { kind: 'trimesh', vertices: data.positions, indices: data.indices },
        });
        ground.set(id, data);
        if (waiting?.slot === id) {
          waiting.resolve();
          waiting = undefined;
        }
      }
      return release;
    } catch (error) {
      release();
      throw error;
    }
  }

  const stream = new ChunkStream({
    bus,
    quality: () => render.quality,
    prepare: mesher.prepare,
    install,
    onError(chunk, error) {
      if (waiting?.slot === slot(chunk.x, chunk.z)) {
        waiting.reject(error);
        waiting = undefined;
      } else console.error('Terrain load failed', chunk.key, error);
    },
  });

  function heightAt(x: number, z: number) {
    const cx = chunkIndex(x),
      cz = chunkIndex(z);
    const tile = ground.get(slot(cx, cz));
    return tile ? groundHeight(tile, x - cx * CHUNK_SIZE, z - cz * CHUNK_SIZE) : null;
  }
  function regionAt([x, y, z]: Vec3) {
    for (const region of regions) {
      const { min, max } = region.bounds;
      if (x >= min[0] && x < max[0] && y >= min[1] && y < max[1] && z >= min[2] && z < max[2])
        return region.id;
    }
    return null;
  }
  /** The region somebody has arrived in, which is the last one until they are well clear of it. */
  function arrivedAt(position: Vec3) {
    const region = regionAt(position);
    const last = regions.find((r) => r.id === previous);
    if (!region || !last || region === previous) return region;
    const { min, max } = last.bounds;
    const clear = [0, 2].some((axis) => {
      const at = position[axis] ?? 0;
      return at < (min[axis] ?? 0) - PAST_THE_LINE || at >= (max[axis] ?? 0) + PAST_THE_LINE;
    });
    const above = position[1] < min[1] || position[1] >= max[1];
    return clear || above ? region : previous;
  }
  function cancel() {
    waiting?.reject(new Error('Ground request cancelled'));
    waiting = undefined;
  }
  async function prepareGround(position: Vec3) {
    const [x, , z] = position;
    const id = slot(chunkIndex(x), chunkIndex(z));
    if (disposed || !sources.has(id)) throw new Error('Ground unavailable');
    cancel();
    if (!ground.has(id)) {
      await new Promise<void>((resolve, reject) => {
        waiting = { slot: id, resolve, reject };
        stream.setFocus(position, true);
      });
    } else stream.setFocus(position);
    const height = heightAt(x, z);
    if (height === null) throw new Error('Ground released');
    return height;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    cancel();
    stream.dispose();
    mesher.dispose();
    material.dispose();
  }
  try {
    const y = await prepareGround(spawn);
    if (Math.abs(y - spawn[1]) > 0.01 || regionAt(spawn) !== layout.start)
      throw new Error('Spawn must lie on ground in start region');
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    heightAt,
    regionAt,
    presenceAt: createPresence(regions),
    prepareGround,
    settled: () => stream.settled(),
    dispose,
    // Keep distant surfaces available independently of full terrain residency.
    waterSurfaces: Object.freeze(
      layout.water.map(({ min, max, surfaceY }) =>
        Object.freeze({ min: Object.freeze(min), max: Object.freeze(max), surfaceY }),
      ),
    ),
    spawnPoint: () => spawn,
    setFocus(position) {
      if (disposed) return;
      if (waiting && waiting.slot !== slot(chunkIndex(position[0]), chunkIndex(position[2])))
        cancel();
      stream.setFocus(position);
      const region = arrivedAt(position);
      if (region === previous) return;
      const from = previous;
      previous = region;
      if (region) bus.emit('world:region-entered', { region, previous: from });
    },
    addAirPocket(pocket) {
      pockets.add(pocket);
      return () => pockets.delete(pocket);
    },
    addWaterMover(mover) {
      movers.add(mover);
      return () => movers.delete(mover);
    },
    sampleWater(position) {
      const open = sampleSea(position);
      if (!open.submerged) return open;
      for (const pocket of pockets) {
        const air = pocket.sample(position);
        if (!air) continue;
        const { level } = air;
        inside.stale = air.stale;
        inside.around = open.depth;
        inside.submerged = position[1] < level;
        inside.depth = inside.submerged ? level - position[1] : 0;
        inside.surfaceY = Number.isFinite(level) ? level : null;
        return inside;
      }
      let still = true;
      for (const mover of movers) {
        if (!mover(position, push)) continue;
        for (const i of [0, 1, 2] as const)
          flow[i] = (still ? (open.current?.[i] ?? 0) : flow[i]) + push[i];
        still = false;
      }
      if (!still) water.current = flow;
      return open;
    },
  };

  function sampleSea([x, y, z]: Vec3): WaterSample {
    for (const { min, max, surfaceY, current } of layout.water) {
      if (x < min[0] || x >= max[0] || z < min[1] || z >= max[1]) continue;
      const floor = heightAt(x, z);
      if (floor === null || floor >= surfaceY || y < floor) continue;
      const submerged = y < surfaceY;
      water.surfaceY = surfaceY;
      water.submerged = submerged;
      water.depth = submerged ? surfaceY - y : 0;
      water.current = submerged && current ? current : null;
      return water;
    }
    return dry;
  }
}

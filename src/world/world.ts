import { BufferAttribute, BufferGeometry, Group, Mesh, MeshLambertMaterial, Sphere } from 'three';
import { z } from 'zod';
import {
  regionId,
  stableIdSchema,
  type AirPocket,
  type ColliderHandle,
  type GameServices,
  type LandSkin,
  type RegionId,
  type Vec3,
  type WaterMover,
  type WaterSample,
  type WorldService,
} from '../contracts';
import { CHUNK_SIZE, chunkIndex, ringOf, type Chunk } from './chunk-grid';
import { ChunkStream } from './chunk-stream';
import { gapTo, regionOf } from './patches';
import { SEA, within } from './hollow/plan';
import { createPresence } from './places';
import { Ground } from './terrain/ground';
import { TileLoader } from './terrain/loader';
import type { TerrainTile } from './terrain/tile-file';

const index = z.int().min(-6).max(5);
const point = z.tuple([z.number(), z.number()]);
const point3 = z.tuple([z.number(), z.number(), z.number()]);
const fileName = z.string().regex(/^[a-z0-9_-]+\.bin$/);
const airSchema = z.strictObject({
  file: fileName,
  min: point3,
  size: point3,
  pitch: z.number().positive(),
});
const layoutSchema = z.strictObject({
  start: stableIdSchema,
  tiles: z.array(
    z.strictObject({
      x: index,
      z: index,
      file: fileName,
      /** Lies below another tile of the same square. */
      under: z.boolean().optional(),
      /** So far under water that nobody sees it from anywhere but close by. */
      deep: z.boolean().optional(),
    }),
  ),
  /** How much of the sky can be seen from anywhere, on a coarse grid of points. */
  air: airSchema,
  /** The same for the hollow under it. */
  airUnder: airSchema,
  water: z.array(
    z
      .strictObject({
        min: point,
        max: point,
        surfaceY: z.number().min(-512).max(512),
        current: point3.optional(),
      })
      .refine(({ min, max }) => min[0] < max[0] && min[1] < max[1], 'Empty water footprint'),
  ),
});
export type WorldLayout = z.infer<typeof layoutSchema>;

interface Services {
  bus: Pick<GameServices['bus'], 'emit'>;
  content: Pick<GameServices['content'], 'bundle'>;
  render: Pick<GameServices['render'], 'add' | 'remove' | 'quality'>;
  physics: Pick<GameServices['physics'], 'addCollider' | 'removeCollider'>;
  skin?: LandSkin;
}
export interface StreamedWorld extends WorldService {
  readonly layout: WorldLayout;
  prepareGround(position: Vec3): Promise<number>;
  /** Resolves when all the land around the last place asked for is standing. */
  settled(): Promise<void>;
  dispose(): void;
}

// Two regions share a line, not a door. Go this far past it before the new one is announced, so
// somebody drifting along the line is not told where they are over and over.
const PAST_THE_LINE = 5;
/** Metres from the end of the charted sea at which a current begins to set back towards the land. */
const BACKWATER = 52;
/** How hard it runs at the very edge, in metres a second. Nothing here can hold against it. */
const BACKWASH = 9;
/** Feet sink this far into the ground without having gone through it. */
const SUNK = 0.4;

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

/** Tiles this near, counted from the one somebody is in, can always be stood on. */
const FIRM_RINGS = 1;
/** Frames between making one further tile solid and the next. It takes a moment to do. */
const FIRM_EVERY = 10;

interface Waiter {
  slot: number;
  resolve: () => void;
  reject: (reason: unknown) => void;
}

/** Composition-root entry point. Resolve only after the spawn collider is live. */
export async function createWorld({
  bus,
  content,
  render,
  physics,
  skin,
}: Services): Promise<StreamedWorld> {
  const response = await fetch('/streamed/world.json');
  if (!response.ok) throw new Error(`World layout request failed (${response.status})`);
  const layout = layoutSchema.parse(await response.json());
  const sources = new Map<number, { over: string; under?: string; deep: boolean }>();
  for (const { x, z, file, under, deep } of [...layout.tiles].sort(
    (a, b) => Number(a.under ?? false) - Number(b.under ?? false),
  )) {
    const id = slot(x, z);
    const known = sources.get(id);
    if (under ? !known || known.under : known) throw new Error('Duplicate terrain tile');
    if (known) known.under = `/streamed/${file}`;
    else sources.set(id, { over: `/streamed/${file}`, deep: deep ?? false });
  }
  const regions = content.bundle.regions
    .filter((r) => !r.deprecated)
    .map((r) => ({ ...r, id: regionId(r.id) }));
  const start = regions.find((r) => r.id === layout.start)?.spawn;
  if (!start) throw new Error('Missing start region or spawn');
  let spawn: Vec3 = [...start];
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
  const ground = new Ground();
  const heightAt = ground.heightAt.bind(ground);
  const groundAt = ground.groundAt.bind(ground);
  const loader = new TileLoader(({ x, z, lod }) => {
    const source = sources.get(slot(x, z));
    if (!source || (source.deep && lod !== 'full')) return [];
    // Nobody sees what is under the land from a long way off, either.
    return source.under && lod === 'full' ? [source.over, source.under] : [source.over];
  });
  const material =
    skin?.material ?? new MeshLambertMaterial({ color: 0x84948b, emissive: 0x2b3839 });
  let previous: RegionId | null = null;
  let waiting: Waiter | undefined;
  let disposed = false;
  /** Tiles that are drawn, but not yet solid, and how to make them so. */
  const loose = new Map<Pick<Chunk, 'x' | 'z'>, () => void>();
  let fx = NaN,
    fz = NaN,
    frames = 0;

  /** Everything around this place becomes solid now. The rest follows, nearest first. */
  function firm([x, , z]: Vec3) {
    const cx = chunkIndex(x),
      cz = chunkIndex(z);
    if (cx !== fx || cz !== fz) {
      fx = cx;
      fz = cz;
      for (const [chunk, make] of loose) if (ringOf(chunk, cx, cz) <= FIRM_RINGS) make();
    }
    if (!loose.size || ++frames % FIRM_EVERY) return;
    let nearest: (() => void) | undefined,
      least = Infinity;
    for (const [chunk, make] of loose) {
      const ring = ringOf(chunk, cx, cz);
      if (ring >= least) continue;
      least = ring;
      nearest = make;
    }
    nearest?.();
  }

  /** Drawn only from inside the hollow, or only from outside it. */
  const hidden = { over: new Set<Group>(), under: new Set<Group>() };
  const seen = { over: true, under: false };
  function show(position: Vec3) {
    const inside = within(position);
    const next = { over: !inside, under: inside || position[1] < SEA + 40 };
    for (const level of ['over', 'under'] as const) {
      if (next[level] === seen[level]) continue;
      seen[level] = next[level];
      for (const root of hidden[level]) root.visible = next[level];
    }
  }

  function install(chunk: Chunk, tiles: readonly TerrainTile[]) {
    const parts: (() => void)[] = [];
    const release = () => {
      for (const part of parts) part();
    };
    try {
      tiles.forEach((tile, i) => {
        const level = i ? 'under' : tiles.length > 1 ? 'over' : null;
        parts.push(lay(chunk, tile, level));
      });
      return release;
    } catch (error) {
      release();
      throw error;
    }
  }
  function lay(chunk: Chunk, tile: TerrainTile, level: 'over' | 'under' | null) {
    const id = slot(chunk.x, chunk.z);
    const position: Vec3 = [chunk.x * CHUNK_SIZE, 0, chunk.z * CHUNK_SIZE];
    const root = new Group();
    root.name = 'land';
    root.position.set(...position);
    if (level) {
      hidden[level].add(root);
      root.visible = seen[level];
    }
    // Every square at every level of detail draws from the same corners.
    const shared = {
      position: new BufferAttribute(tile.positions, 3),
      normal: new BufferAttribute(tile.normals, 4, true),
      color: new BufferAttribute(tile.colours, 4, true),
      floorOf: new BufferAttribute(tile.floors, 4, true),
    };
    const shapes: BufferGeometry[] = [];
    const [finest, ...simpler] = tile.levels;
    finest?.squares.forEach((list, n) => {
      if (!list.length) return;
      const middle = new Sphere();
      middle.center.fromArray(tile.spheres, 4 * n);
      middle.radius = tile.spheres[4 * n + 3] ?? 0;
      const shape = (faces: Uint16Array) => {
        const geometry = new BufferGeometry();
        for (const [name, attribute] of Object.entries(shared))
          geometry.setAttribute(name, attribute);
        geometry.setIndex(new BufferAttribute(faces, 1));
        geometry.boundingSphere = middle.clone();
        shapes.push(geometry);
        return geometry;
      };
      const geometry = shape(list);
      // Broken ground hides a change of shape well, so it may stray further than most things.
      geometry.userData['simpler'] = simpler.flatMap(({ stray, squares }) => {
        const faces = squares[n];
        return faces?.length ? [{ geometry: shape(faces), error: stray * 0.6 }] : [];
      });
      const mesh = new Mesh(geometry, material);
      mesh.name = 'land-square';
      root.add(mesh);
    });
    let collider: ColliderHandle | undefined;
    let undress: (() => void) | undefined;
    /** One for each tile, because two of them can share a square. */
    const piece = { x: chunk.x, z: chunk.z };
    function release() {
      undress?.();
      loose.delete(piece);
      if (level) hidden[level].delete(root);
      ground.remove(chunk.x, chunk.z, tile);
      if (collider) physics.removeCollider(collider);
      render.remove(root);
      for (const shape of shapes) shape.dispose();
    }
    try {
      if (tile.solid) ground.add(chunk.x, chunk.z, tile);
      undress = skin?.dress?.({ chunk, tile, root, groundAt });
      render.add(root);
      const { solid } = tile;
      if (solid) {
        const make = () => {
          loose.delete(piece);
          collider = physics.addCollider({
            position,
            group: 'terrain',
            shape: { kind: 'trimesh', vertices: tile.positions, indices: solid },
          });
        };
        const wanted = level !== 'under' && waiting?.slot === id;
        if (wanted || !(ringOf(chunk, fx, fz) > FIRM_RINGS)) make();
        else loose.set(piece, make);
        if (wanted) {
          waiting?.resolve();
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
    prepare: loader.prepare,
    install,
    onError(chunk, error) {
      if (waiting?.slot === slot(chunk.x, chunk.z)) {
        waiting.reject(error);
        waiting = undefined;
      } else console.error('Terrain load failed', chunk.key, error);
    },
  });

  const regionAt = ([x, y, z]: Vec3) => regionOf(regions, x, y, z)?.id ?? null;
  /** The region somebody has arrived in, which is the last one until they are well clear of it. */
  function arrivedAt(position: Vec3) {
    const [x, y, z] = position;
    const next = regionOf(regions, x, y, z);
    const last = regions.find((r) => r.id === previous);
    if (!next || !last || next === last) return next?.id ?? null;
    const { min, max } = last.bounds;
    // The way into what lies underneath is narrow, and nobody drifts along it.
    if (y < min[1] || y >= max[1] || next.under || last.under) return next.id;
    // One grows further off as fast as the other comes closer.
    const clear = gapTo(last, x, z) - gapTo(next, x, z) >= 2 * PAST_THE_LINE;
    return clear ? next.id : previous;
  }
  function cancel() {
    waiting?.reject(new Error('Ground request cancelled'));
    waiting = undefined;
  }
  async function prepareGround(position: Vec3) {
    const [x, y, z] = position;
    const id = slot(chunkIndex(x), chunkIndex(z));
    if (disposed || !sources.has(id)) throw new Error('Ground unavailable');
    cancel();
    firm(position);
    if (!ground.has(chunkIndex(x), chunkIndex(z))) {
      await new Promise<void>((resolve, reject) => {
        waiting = { slot: id, resolve, reject };
        stream.setFocus(position, true);
      });
    } else stream.setFocus(position);
    const height = heightAt(x, z, y + SUNK) ?? heightAt(x, z);
    if (height === null) throw new Error('Ground released');
    return height;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    cancel();
    stream.dispose();
    loader.dispose();
    if (!skin) material.dispose();
  }
  try {
    const y = await prepareGround(spawn);
    if (Math.abs(y - spawn[1]) > 0.3 || regionAt(spawn) !== layout.start)
      throw new Error('Spawn must lie on ground in start region');
    spawn = [spawn[0], y, spawn[2]];
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    layout,
    heightAt,
    groundAt,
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
      firm(position);
      show(position);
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
        if (air.apart) delete inside.around;
        else inside.around = open.depth;
        inside.submerged = position[1] < level;
        inside.depth = inside.submerged ? level - position[1] : 0;
        inside.surfaceY = Number.isFinite(level) ? level : null;
        return inside;
      }
      let still = !homeward(position, open.current);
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

  /** Close to the end of the chart the sea carries everybody back. Fills in `flow`. */
  function homeward([x, , z]: Vec3, current: Vec3 | null): boolean {
    let pushed = false;
    for (const axis of [0, 2] as const) {
      const at = axis ? z : x;
      for (const way of [-1, 1] as const) {
        const ahead = at + way * BACKWATER;
        if (
          sources.has(
            axis ? slot(chunkIndex(x), chunkIndex(ahead)) : slot(chunkIndex(ahead), chunkIndex(z)),
          )
        )
          continue;
        const edge = CHUNK_SIZE * (chunkIndex(ahead) + (way < 0 ? 1 : 0));
        const share = Math.max(0, Math.min(1, 1 - Math.abs(edge - at) / BACKWATER));
        if (!pushed) for (const i of [0, 1, 2] as const) flow[i] = current?.[i] ?? 0;
        flow[axis] -= way * BACKWASH * share * share;
        pushed = true;
      }
    }
    return pushed;
  }

  /** The sea runs into every cave below its level, so what counts is the floor under this point. */
  function sampleSea([x, y, z]: Vec3): WaterSample {
    let floor: number | null | undefined;
    for (const { min, max, surfaceY, current } of layout.water) {
      if (x < min[0] || x >= max[0] || z < min[1] || z >= max[1]) continue;
      floor ??= heightAt(x, z, y + SUNK);
      if (floor === null || floor >= surfaceY) continue;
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

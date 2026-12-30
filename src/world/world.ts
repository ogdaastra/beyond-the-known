import { Group, Mesh, MeshLambertMaterial } from 'three';
import { z } from 'zod';
import {
  regionId,
  stableIdSchema,
  type AirPocket,
  type ColliderHandle,
  type GameServices,
  type LandSkin,
  type RegionId,
  type SeaWaves,
  type SeaWell,
  type Vec3,
  type WaterMover,
  type WaterSample,
  type WorldService,
} from '../contracts';
import { pressing } from '../core';
import { createRest } from '../core/rest';
import { CHUNK_SIZE, chunkIndex, ringOf, type Chunk } from './chunk-grid';
import { ChunkStream } from './chunk-stream';
import { gapTo, regionOf } from './patches';
import { SEA, TOP, within } from './hollow/plan';
import { drawn as crackDrawn, field } from '../core/flue';
import { drawn, TOP as ROOMS, within as inRooms } from './sounding/plan';
import { createPresence } from './places';
import { reachesAt } from './shallows/plan';
import { Ground } from './terrain/ground';
import { TileLoader } from './terrain/loader';
import { shapeOf } from './terrain/shape';
import { facesOf, patchOf } from './terrain/solid';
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
  /** The land round a far place, to be measured and not seen or stood on. Nothing that is there moves. */
  peek(position: Vec3, metres: number): Promise<Pick<Ground, 'heightAt'>>;
  dispose(): void;
}

// Two regions share a line, not a door. Go this far past it before the new one is announced, so
// somebody drifting along the line is not told where they are over and over.
const PAST_THE_LINE = 5;
/** Metres from the end of the charted sea at which a current begins to set back towards the land. */
const BACKWATER = 52;
/** How hard it runs at the very edge, in metres a second. Nothing here can hold against it. */
const BACKWASH = 9;
/** Level of the open sea, and metres to either side of it between which waves are looked at. */
const OPEN_SEA = 0;
const [WAVES_UNDER, WAVES_OVER] = [14, 6];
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
/** Milliseconds of a frame that go into making the tiles further out solid, if there is no rest. */
const FIRM_MS = 1.5;
/** The same between two frames, where it holds nothing up. */
const REST_MS = 3;
/** Without any rest, tiles further out than the next to be stood on get their turn this seldom. */
const SELDOM = 8;

/** Rock with more land under it, and which of the two is drawn. */
interface Place {
  readonly hidden: Readonly<Record<'over' | 'under', Set<Group>>>;
  readonly seen: Record<'over' | 'under', boolean>;
  drawn(position: Vec3): Readonly<Record<'over' | 'under', boolean>>;
}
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
  const water: { -readonly [K in keyof WaterSample]: WaterSample[K] } & { surfaceY: number } = {
    submerged: false,
    depth: 0,
    surfaceY: 0,
    current: null,
  };
  let waves: SeaWaves | undefined;
  let well: SeaWell | undefined;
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
  /** Tiles that are drawn, but not yet solid all over, and how to make the next piece of each so. */
  const loose = new Map<Pick<Chunk, 'x' | 'z'>, () => void>();
  let fx = NaN,
    fz = NaN;
  const rest = createRest(REST_MS, harden);
  /** Frames without a rest after them. */
  let unrested = 0;
  /** Whether all of the ground here can be met by rays, and not only seen. */
  function firmAt(x: number, z: number): boolean {
    const [cx, cz] = [chunkIndex(x), chunkIndex(z)];
    for (const chunk of loose.keys()) if (chunk.x === cx && chunk.z === cz) return false;
    return ground.has(cx, cz);
  }

  /** Everything around this place becomes solid now. The rest follows, nearest first. */
  function firm([x, , z]: Vec3) {
    const cx = chunkIndex(x),
      cz = chunkIndex(z);
    if (cx !== fx || cz !== fz) {
      fx = cx;
      fz = cz;
      for (const [chunk, more] of loose)
        if (ringOf(chunk, cx, cz) <= FIRM_RINGS) while (loose.has(chunk)) more();
    }
    if (!loose.size) return;
    if (rest.ask()) return;
    // The next ones to be stood on cannot wait. The others hold up fewer frames.
    const soon = ringOf(nearest(), cx, cz) <= FIRM_RINGS + 1;
    if (soon || ++unrested % SELDOM === 0) harden(FIRM_MS);
  }

  /** The tile next to the last place asked for that is not yet solid. There has to be one. */
  function nearest(): Pick<Chunk, 'x' | 'z'> {
    let next = { x: fx, z: fz },
      least = Infinity;
    for (const chunk of loose.keys()) {
      const ring = ringOf(chunk, fx, fz);
      if (ring >= least) continue;
      least = ring;
      next = chunk;
    }
    return next;
  }

  /** Go on making tiles solid, nearest first. A whole one at once would hold up a frame. */
  function harden(budget: number) {
    const until = performance.now() + budget;
    while (loose.size) {
      loose.get(nearest())?.();
      if (performance.now() >= until) break;
    }
  }

  /**
   * Drawn only from inside what lies under the land, or only from outside it. There are three such
   * places, and each has its own squares of the map.
   */
  const places: [Place, Place, Place] = [
    {
      hidden: { over: new Set<Group>(), under: new Set<Group>() },
      seen: { over: true, under: false },
      drawn(position: Vec3) {
        const inside = within(position);
        return { over: !inside, under: inside || position[1] < SEA + 40 };
      },
    },
    {
      hidden: { over: new Set<Group>(), under: new Set<Group>() },
      seen: { over: true, under: false },
      drawn,
    },
    {
      hidden: { over: new Set<Group>(), under: new Set<Group>() },
      seen: { over: true, under: false },
      drawn: crackDrawn,
    },
  ];
  /** The rooms under the trench are in the north. Nothing of the hollow goes that far. */
  const placeOf = ({ x, z }: Pick<Chunk, 'x' | 'z'>) =>
    places[z < -3 ? 1 : x * CHUNK_SIZE === field.minX && z * CHUNK_SIZE === field.minZ ? 2 : 0];
  function show(position: Vec3) {
    for (const place of places) {
      const next = place.drawn(position);
      for (const level of ['over', 'under'] as const) {
        if (next[level] === place.seen[level]) continue;
        place.seen[level] = next[level];
        for (const root of place.hidden[level]) root.visible = next[level];
      }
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
    const { hidden, seen } = placeOf(chunk);
    if (level) {
      hidden[level].add(root);
      root.visible = seen[level];
    }
    const shape = shapeOf(tile);
    const mesh = new Mesh(shape, material);
    mesh.name = 'land-squares';
    // From far off only the upper of two is there, and it hides nothing that lies under it.
    if (level || !sources.get(id)?.under) shape.userData['lows'] = tile.lows;
    root.add(mesh);
    const colliders: ColliderHandle[] = [];
    let undress: (() => void) | undefined;
    /** One for each tile, because two of them can share a square. */
    const piece = { x: chunk.x, z: chunk.z };
    function release() {
      undress?.();
      loose.delete(piece);
      if (level) hidden[level].delete(root);
      ground.remove(chunk.x, chunk.z, tile);
      loader.forget(tile);
      for (const collider of colliders) physics.removeCollider(collider);
      render.remove(root);
      shape.dispose();
    }
    try {
      if (tile.solid) ground.add(chunk.x, chunk.z, tile);
      undress = skin?.dress?.({ chunk, tile, root, groundAt });
      render.add(root);
      if (tile.solid) {
        const left = facesOf(tile).reverse();
        const more = () => {
          const faces = left.pop();
          if (!left.length) loose.delete(piece);
          if (!faces) return;
          colliders.push(
            physics.addCollider({
              position,
              group: 'terrain',
              shape: { kind: 'trimesh', ...patchOf(tile.positions, faces) },
            }),
          );
        };
        loose.set(piece, more);
        const wanted = level !== 'under' && waiting?.slot === id;
        if (wanted || !(ringOf(chunk, fx, fz) > FIRM_RINGS)) while (loose.has(piece)) more();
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
  async function peek([x, , z]: Vec3, metres: number) {
    const far = new Ground();
    const wanted: Chunk[] = [];
    for (let cz = chunkIndex(z - metres); cz <= chunkIndex(z + metres); cz++)
      for (let cx = chunkIndex(x - metres); cx <= chunkIndex(x + metres); cx++)
        wanted.push({ key: `${String(cx)},${String(cz)}`, x: cx, z: cz, lod: 'full' });
    await Promise.all(
      wanted.map(async (chunk) => {
        for (const tile of (await loader.prepare(chunk)) ?? []) {
          far.add(chunk.x, chunk.z, tile);
          loader.forget(tile);
        }
      }),
    );
    return far;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    rest.dispose();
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
    firmAt,
    regionAt,
    presenceAt: createPresence(regions),
    reachesAt,
    prepareGround,
    settled: () => stream.settled(),
    peek,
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
    raiseSea(next) {
      waves = next;
    },
    partSea(next) {
      well = next;
    },
    get waves() {
      return waves;
    },
    sampleWater(position, flat) {
      const still = sampleSea(position);
      const open = well?.open ? sunken(position, still) : flat ? still : heave(position, still);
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
      water.homeward = homeward(position, open.current);
      let calm = !water.homeward;
      for (const mover of movers) {
        if (!mover(position, push)) continue;
        for (const i of [0, 1, 2] as const)
          flow[i] = (calm ? (open.current?.[i] ?? 0) : flow[i]) + push[i];
        calm = false;
      }
      if (!calm) water.current = flow;
      return open;
    },
  };

  /** Where the sea stands open there is no water over this point, or less of it. */
  function sunken([x, y, z]: Vec3, still: WaterSample): WaterSample {
    if (!well || still.surfaceY !== OPEN_SEA) return still;
    const level = OPEN_SEA + well.level(x, z);
    if (level === OPEN_SEA) return still;
    water.surfaceY = level;
    water.depth = Math.max(0, level - y);
    water.submerged = water.depth > 0;
    if (!water.submerged) water.current = null;
    return water;
  }

  /** Where the waves have the surface now. Far down, a crest overhead hardly counts as depth. */
  function heave([x, y, z]: Vec3, still: WaterSample): WaterSample {
    if (!waves?.height || still.surfaceY !== OPEN_SEA) return still;
    const under = OPEN_SEA - y;
    if (under > WAVES_UNDER || under < -WAVES_OVER) return still;
    const { rise } = waves.at(x, z);
    if (!rise) return still;
    water.surfaceY = OPEN_SEA + rise;
    water.depth = Math.max(0, under + rise * pressing(under));
    water.submerged = water.depth > 0;
    if (!water.submerged) water.current = null;
    return water;
  }

  /** Close to the end of the chart the sea carries everybody back. Fills in `flow`. */
  function homeward([x, y, z]: Vec3, current: Vec3 | null): boolean {
    // There is rock all round the rooms under the trench.
    if (y < ROOMS && inRooms([x, y, z])) return false;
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
      // From inside the rock the next floor down may be that of the hollow. The sea is not over it.
      if (floor < TOP && y > TOP && within([x, floor + 1, z])) continue;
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

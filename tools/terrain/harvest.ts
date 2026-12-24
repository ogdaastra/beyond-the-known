import { chromium, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import type { GameServices } from '../../src/contracts';
import type { Ground } from '../../src/world/terrain/ground';
import { kinds } from '../../src/scenery/kinds';
import { land as plan } from './land';
import { TILE } from './world';

/** One thing standing in the finished game: which shape it has, and where that shape was put. */
export interface Stood {
  readonly name: string;
  readonly shape: number;
  /** Sixteen numbers, by column, as three.js keeps them. */
  readonly pose: readonly number[];
  readonly stance: string;
}
export interface Shape {
  readonly points: readonly number[];
  readonly faces: readonly number[];
}
export interface Harvest {
  readonly shapes: Shape[];
  readonly things: Stood[];
}

/** The parts of the running game that this reaches into. */
interface Live {
  readonly __BTK_STATUS__?: { readonly ready: boolean };
  readonly __BTK__: Pick<GameServices, 'bus'> & {
    readonly scenery: Record<'large' | 'rest', { readonly plots: readonly unknown[] }> & {
      plant(budget: number): void;
    };
    readonly survival: object;
  };
}

/** What moves, shines or is only ever seen by whoever wears it has no business with the ground. */
const PASSING =
  /sky|^land\/|^water|^still-water|brook|pool|mist|midges|chips|spark|arc|plume|pings|beacon|flow|kit\/|^sea-|^land-|wildlife|drifter|scan|sounder|sail\/|stir-|far-world|inlay|city-roots|glass-weed|prism|needle|shadow|halo|hollows|survey-craft|veil-weed|^city-(strider|lamp|climber|glider|grazer)|bubble|rain|star|dish-pulse|light|cords|vehicle|atlas|horizon|strider|^Mesh|^Group|^Points|^Sprite/;

/** How every plant holds on. The page itself no longer knows. */
const stances = new Map(kinds.map(({ name, stance }) => [`scenery-${name}`, stance ?? 'up']));

/** Runs in the page. It takes what there is to see from here, and what has been planted. */
function gather(passing: string) {
  interface Mesh {
    isMesh?: boolean;
    isInstancedMesh?: boolean;
    name: string;
    type: string;
    parent: Mesh | null;
    count: number;
    visible: boolean;
    matrixWorld: { elements: number[] };
    instanceMatrix: { array: Float32Array };
    geometry: {
      uuid: string;
      index: { array: ArrayLike<number> } | null;
      attributes: {
        position?: {
          count: number;
          getX(i: number): number;
          getY(i: number): number;
          getZ(i: number): number;
        };
      };
    };
    updateWorldMatrix(up: boolean, down: boolean): void;
    traverse(visit: (mesh: Mesh) => void): void;
  }
  interface Page {
    __BTK__: {
      scenery: {
        beds: { full: Mesh }[];
        plots: { grown: (Float32Array | null)[] | null }[];
      };
    };
    __SENT__?: { shapes: Map<string, number>; seen: Set<string>; rows: Set<Float32Array> };
  }
  const host = window as unknown as Page;
  const sent = (host.__SENT__ ??= { shapes: new Map(), seen: new Set(), rows: new Set() });
  const skip = new RegExp(passing);
  const shapes: { points: number[]; faces: number[] }[] = [];
  const things: { name: string; shape: number; pose: number[]; stance: string }[] = [];
  const shapeOf = ({ geometry }: Mesh): number => {
    const known = sent.shapes.get(geometry.uuid);
    if (known !== undefined) return known;
    const { position } = geometry.attributes;
    const points: number[] = [];
    for (let i = 0; i < (position?.count ?? 0); i++)
      points.push(position?.getX(i) ?? 0, position?.getY(i) ?? 0, position?.getZ(i) ?? 0);
    const faces = geometry.index
      ? Array.from(geometry.index.array)
      : points.slice(0, points.length / 3).map((_, i) => i);
    shapes.push({ points, faces });
    sent.shapes.set(geometry.uuid, sent.shapes.size);
    return sent.shapes.size - 1;
  };
  const put = (name: string, mesh: Mesh, pose: number[]) => {
    // A large building is cut up into several drawings, all with one name and one place.
    const key = [name, mesh.geometry.uuid, pose[12], pose[13], pose[14]]
      .map((v) => (typeof v === 'number' ? v.toFixed(1) : v))
      .join();
    if (sent.seen.has(key) || pose.some((v) => !Number.isFinite(v))) return;
    sent.seen.add(key);
    things.push({ name, shape: shapeOf(mesh), pose, stance: '' });
  };
  const { beds, plots } = host.__BTK__.scenery;
  for (const plot of plots) {
    // A square is planted twice, the large first, so what is new is asked of each kind in it.
    plot.grown?.forEach((rows, k) => {
      const bed = beds[k];
      if (!bed || !rows || sent.rows.has(rows)) return;
      sent.rows.add(rows);
      for (let at = 0; at < rows.length; at += 16)
        put(bed.full.name, bed.full, Array.from(rows.subarray(at, at + 16)));
    });
  }
  const scene = beds[0]?.full.parent;
  scene?.traverse((mesh) => {
    if (!mesh.isMesh || mesh.name.startsWith('scenery-')) return;
    let top = mesh;
    const path = [mesh.name || mesh.type];
    let shown = mesh.visible;
    while (top.parent && top.parent !== scene) {
      top = top.parent;
      shown &&= top.visible;
      if (top.name) path.unshift(top.name);
    }
    const name = path.join('/');
    // Both drawings of a thing that has a plain one for far off lie in the same place.
    if (skip.test(name) || name.includes('-far')) return;
    if (!shown && !top.name.startsWith('slv_')) return;
    mesh.updateWorldMatrix(true, false);
    if (!mesh.isInstancedMesh) {
      put(name, mesh, [...mesh.matrixWorld.elements]);
      return;
    }
    const all = mesh.instanceMatrix.array;
    // Only batches that stand where they are drawn. A site is written down in the world's own metres.
    for (let i = 0; i < mesh.count; i++)
      put(name, mesh, Array.from(all.subarray(i * 16, i * 16 + 16)));
  });
  // As text, and to the millimetre: the browser gives up on a list of millions of numbers.
  return JSON.stringify({ shapes, things }, (_, value: unknown) =>
    typeof value === 'number' ? Math.round(value * 1000) / 1000 : value,
  );
}

type Place = readonly [x: number, y: number, z: number];
/** Metres between two places to stand. What grows and stands is made well past the half of this. */
const STRIDE = 160;

/** Places to stand all over the land, and on the ground that lies under it. */
function stands(land: Ground): Place[] {
  const list: Place[] = [];
  const tileAt = (x: number, z: number, under = false) =>
    plan.tiles.some(
      (tile) =>
        tile.x === Math.floor(x / TILE) &&
        tile.z === Math.floor(z / TILE) &&
        Boolean(tile.under) === under,
    );
  const add = (x: number, z: number, below?: number) => {
    const y = land.heightAt(x, z, below);
    if (y !== null) list.push([x, y + 0.5, z]);
  };
  const xs = plan.tiles.map(({ x }) => x * TILE),
    zs = plan.tiles.map(({ z }) => z * TILE);
  for (let z = Math.min(...zs) + 64; z < Math.max(...zs) + TILE; z += STRIDE)
    for (let x = Math.min(...xs) + 64; x < Math.max(...xs) + TILE; x += STRIDE)
      if (tileAt(x, z)) add(x, z);
  for (const { x, z, under, high } of plan.tiles)
    if (under) add((x + 0.5) * TILE, (z + 0.5) * TILE, high - 60);
  return list;
}

/** Several at once, because each spends most of its time waiting for things to grow. */
const WALKERS = 3;

/** Walks the finished game from place to place, without drawing it, and writes down what stands there. */
export async function harvest(land: Ground, address: string): Promise<Harvest> {
  const todo = stands(land);
  const count = todo.length;
  const all: Harvest = { shapes: [], things: [] };
  const seen = new Set<string>();
  let done = 0;
  const parts = await Promise.all(
    Array.from({ length: WALKERS }, (_, i) =>
      // Each keeps to one stretch, so that they do not all collect the same things.
      walk(todo.slice((i * count) / WALKERS, ((i + 1) * count) / WALKERS), address, () => {
        done++;
        if (done % 10 === 0) console.error(`  ${String(done)} of ${String(count)} places`);
      }),
    ),
  );
  for (const { shapes, things } of parts) {
    const from = all.shapes.length;
    for (const shape of shapes) all.shapes.push(shape);
    const looks = shapes.map(({ points, faces }) => [
      faces.length,
      ...points.slice(0, 6).map((v) => v.toFixed(1)),
    ]);
    for (const thing of things) {
      const key = [
        thing.name,
        ...(looks[thing.shape] ?? []),
        ...thing.pose.slice(12, 15).map((v) => v.toFixed(1)),
      ].join();
      if (seen.has(key)) continue;
      seen.add(key);
      all.things.push({ ...thing, shape: thing.shape + from });
    }
  }
  return all;
}

async function walk(places: readonly Place[], address: string, step: () => void): Promise<Harvest> {
  const installed = '/opt/pw-browsers/chromium';
  const browser = await chromium.launch({
    ...(existsSync(installed) ? { executablePath: installed } : {}),
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  const all: Harvest = { shapes: [], things: [] };
  try {
    const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
    // The tool that runs this file wraps the functions in it with a helper that the page lacks.
    await page.addInitScript('globalThis.__name = (made) => made');
    await page.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype as unknown as Record<string, () => void>;
      for (const name of [
        'drawArrays',
        'drawElements',
        'drawRangeElements',
        'drawArraysInstanced',
        'drawElementsInstanced',
      ])
        gl[name] = () => undefined;
    });
    await page.goto(`${address}/?debug`);
    await page.waitForFunction(() => (window as unknown as Live).__BTK_STATUS__?.ready, null, {
      timeout: 180_000,
    });
    // Whoever walks here is a tool, and needs neither air nor a suit.
    await page.evaluate(() => {
      const { survival } = (window as unknown as Live).__BTK__;
      Object.defineProperty(survival, 'rated', { get: () => 1e4 });
      for (const key of ['condition', 'warmth', 'food', 'water', 'air'])
        Object.defineProperty(survival, key, { get: () => 1, set: () => undefined });
    });
    for (const place of places) {
      await visit(page, place);
      const more = JSON.parse(await page.evaluate(gather, PASSING.source)) as Harvest;
      for (const shape of more.shapes) all.shapes.push(shape);
      for (const thing of more.things)
        all.things.push({ ...thing, stance: stances.get(thing.name) ?? thing.stance });
      step();
    }
  } finally {
    await browser.close();
  }
  return all;
}

async function visit(page: Page, position: Place): Promise<void> {
  await page.evaluate((to) => {
    (window as unknown as Live).__BTK__.bus.emit('debug:teleport-requested', { position: to });
  }, position);
  // Plants until nothing near is left to plant, or nothing more will come of it.
  let last = -1,
    still = 0;
  for (let i = 0; i < 40 && still < 3; i++) {
    await page.waitForTimeout(700);
    const waiting = await page.evaluate(() => {
      const { scenery } = (window as unknown as Live).__BTK__;
      scenery.plant(1500);
      // What is large in a square goes first, and then its small things wait in their turn.
      return 2 * scenery.large.plots.length + scenery.rest.plots.length;
    });
    still = waiting === last ? still + 1 : 0;
    last = waiting;
  }
}

import { readdirSync, readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import {
  emptyContentBundle,
  QUALITY_PRESETS,
  regionDefinitionSchema,
  type RegionDefinition,
  type Vec3,
} from '../../src/contracts';
import { createWorld } from '../../src/world';
import { meshTerrain } from '../../src/world/terrain/mesh';
import type { MeshReply, MeshRequest } from '../../src/world/terrain/mesher';
import layout from '../../public/streamed/world.json';
import { validateRegions } from './regions';

const root = new URL('../../content/regions/', import.meta.url);
const regions = readdirSync(root)
  .filter((f) => f.endsWith('.json'))
  .map((f) => regionDefinitionSchema.parse(JSON.parse(readFileSync(new URL(f, root), 'utf8'))));

it('checks every live region and rejects ambiguous or unreachable neighbours', () => {
  validateRegions(regions);
  const a: RegionDefinition = {
    schemaVersion: 1,
    id: 'a',
    name: 'A',
    biome: 'rock',
    bounds: { min: [-4, 0, 0], max: [0, 8, 4] },
    adjacent: ['b'],
  };
  const b: RegionDefinition = {
    ...a,
    id: 'b',
    bounds: { min: [0, 0, 0], max: [4, 8, 4] },
    adjacent: ['a'],
  };
  validateRegions([a, b]);
  for (const invalid of [
    { deprecated: true },
    { adjacent: [] },
    { adjacent: ['a', 'a'] },
    { spawn: [4, 1, 1] },
    { adjacent: ['b'] },
    { adjacent: ['missing'] },
  ]) {
    expect(() => {
      validateRegions([a, regionDefinitionSchema.parse({ ...b, ...invalid })]);
    }).toThrow();
  }
  for (const min of [
    [1, 0, 0],
    [0, 0, 4],
    [4, 0, 0],
    [-1, 0, 0],
  ] as const)
    expect(() => {
      validateRegions([a, { ...b, bounds: { min: [...min], max: [4, 8, 8] } }]);
    }).toThrow();
  expect(() => {
    validateRegions([
      { ...a, adjacent: [] },
      { ...b, adjacent: [], bounds: a.bounds },
    ]);
  }).toThrow(/Overlapping/);
});

it('streams both regions, upgrades the approach and releases every collider and mesh', async () => {
  class WorkerStub {
    onmessage?: (event: { data: MeshReply }) => void;
    postMessage({ heights, lod }: MeshRequest) {
      this.onmessage?.({ data: { mesh: meshTerrain(heights, lod) } });
    }
    terminate() {}
  }
  const fetchTile = vi.fn((url: string) => {
    if (url === '/streamed/world.json') return Promise.resolve(Response.json(layout));
    const data = readFileSync(new URL('../../public' + url, import.meta.url));
    return Promise.resolve(new Response(new Uint8Array(data)));
  });
  const add = vi.fn(),
    remove = vi.fn(),
    removeCollider = vi.fn(),
    emit = vi.fn();
  let n = 0;
  vi.stubGlobal('Worker', WorkerStub);
  vi.stubGlobal('fetch', fetchTile);
  try {
    const world = await createWorld({
      bus: { emit },
      content: { bundle: { ...emptyContentBundle(), regions } },
      render: { quality: QUALITY_PRESETS.low, add, remove },
      physics: { addCollider: () => ({ id: ++n }), removeCollider },
    });
    try {
      async function visit(point: Vec3, installations: number) {
        await world.prepareGround(point);
        world.setFocus(point);
        await vi.waitFor(() => {
          expect(add).toHaveBeenCalledTimes(installations);
        });
      }
      // The two far tiles start at low detail. Crossing the middle row
      // promotes both before the player reaches the regional boundary.
      await visit([16, 8, 80], 6);
      expect(n).toBe(4);
      expect(world.heightAt(0, -176)).toBeNull();
      await visit([16, 4, -2], 8);
      await visit([-2, 4, -2], 8);
      expect(n).toBe(6);
      for (let z = -256; z < 128; z += 2)
        for (let x = -128; x < 128; x += 2) {
          const region = z < -128 ? 'submerged_ruins' : layout.start;
          const y = world.heightAt(x, z);
          if (
            y === null ||
            world.regionAt([x, y, z]) !== region ||
            world.regionAt([x, y + 2, z]) !== region
          )
            throw new Error('Coverage gap at ' + [x, z].join(','));
        }
      expect(world.regionAt([-128, -40, -128])).toBe(layout.start);
      for (const p of [
        [128, 0, 0],
        [0, 96, 0],
        [0, -41, 0],
        [0, 0, 128],
      ] satisfies Vec3[])
        expect(world.regionAt(p)).toBeNull();
      await visit([-60, -1, -128], 8);
      await visit([-60, -1, -130], 10);
      expect(world.heightAt(16, 80)).toBeNull();
      expect(world.sampleWater([-60, -2, -130]).submerged).toBe(true);
      await visit([-60, -1, -126], 12);
      await visit([16, 8, 80], 14);
      expect(world.heightAt(16, 80)).toBe(8);
      expect(world.heightAt(0, -176)).toBeNull();
      expect(fetchTile).toHaveBeenCalledTimes(15);
      expect(emit.mock.calls.filter(([event]) => event === 'world:region-entered')).toEqual([
        ['world:region-entered', { region: layout.start, previous: null }],
        ['world:region-entered', { region: 'submerged_ruins', previous: layout.start }],
        ['world:region-entered', { region: layout.start, previous: 'submerged_ruins' }],
      ]);
    } finally {
      world.dispose();
    }
    expect(remove).toHaveBeenCalledTimes(add.mock.calls.length);
    expect(removeCollider).toHaveBeenCalledTimes(n);
    expect(emit.mock.calls.filter(([event]) => event === 'world:chunk-unloaded')).toHaveLength(6);
  } finally {
    vi.unstubAllGlobals();
  }
});

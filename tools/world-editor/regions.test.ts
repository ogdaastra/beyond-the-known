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

it('streams all basin tiles once across seams and releases every collider and mesh', async () => {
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
      await vi.waitFor(() => {
        expect(n).toBe(4);
      });
      const route: Vec3[] = [
        [16, 8, 80],
        [16, 4, -2],
        [-2, 4, -2],
        [-2, 4, 2],
        [16, 8, 80],
      ];
      for (const point of route) {
        await world.prepareGround(point);
        world.setFocus(point);
      }
      for (let z = -128; z < 128; z += 2)
        for (let x = -128; x < 128; x += 2) {
          const y = world.heightAt(x, z);
          if (
            y === null ||
            world.regionAt([x, y, z]) !== layout.start ||
            world.regionAt([x, y + 2, z]) !== layout.start
          )
            throw new Error('Coverage gap at ' + [x, z].join(','));
        }
      expect(world.regionAt([-128, -16, -128])).toBe(layout.start);
      for (const p of [
        [128, 0, 0],
        [0, 96, 0],
        [0, -17, 0],
        [0, 0, 128],
      ] satisfies Vec3[])
        expect(world.regionAt(p)).toBeNull();
      expect(fetchTile).toHaveBeenCalledTimes(5);
      expect(add).toHaveBeenCalledTimes(4);
      expect(emit.mock.calls.filter(([event]) => event === 'world:region-entered')).toHaveLength(1);
    } finally {
      world.dispose();
    }
    expect(remove).toHaveBeenCalledTimes(4);
    expect(removeCollider).toHaveBeenCalledTimes(4);
    expect(emit.mock.calls.filter(([event]) => event === 'world:chunk-unloaded')).toHaveLength(4);
  } finally {
    vi.unstubAllGlobals();
  }
});

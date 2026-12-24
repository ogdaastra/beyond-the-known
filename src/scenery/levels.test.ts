import { InstancedMesh, Matrix4, PerspectiveCamera, Vector3, type Object3D } from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameServices, Vec3 } from '../contracts';
import { kinds } from './kinds';
import { Scenery, type Hollow } from './scenery';

beforeEach(() => {
  vi.spyOn(performance, 'now').mockReturnValue(0);
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** Two rooms, one under the other, and somewhere for each kind of plant to have its reason. */
const FLOORS = [-424, -545] as const;
const HIGH = 70;
const BRINE = -544.5;
/** Something large comes by here. */
const LANE = [16, -505, 0, 12] as const;

function mount() {
  const drawn: Object3D[] = [];
  let here: number | null = 0;
  const camera = new PerspectiveCamera(70, 1, 0.1, 1000);
  camera.position.set(0, FLOORS[0] + 4, 0);
  const waves = (x: number, z: number) => 1.6 * Math.sin(x / 3) * Math.cos(z / 3);
  const heightAt = (x: number, z: number, below = Infinity) =>
    FLOORS.map((floor) => floor + waves(x, z)).find((y) => y < below) ?? null;
  const field = { minX: -32, maxX: 32, minZ: -32, maxZ: 32 };
  const hollows = FLOORS.map((floor, i): Hollow => {
    const [top, foot] = [floor + HIGH + 6, floor - 14];
    return {
      id: ['sounding_fall', 'sounding_wood'][i] ?? '',
      field,
      sea: 0,
      top,
      foot,
      heart: [0, floor + 20, 0],
      sun: 0.2,
      beat: 12,
      riches: () => 0.25,
      seam: () => 0,
      ...(i === 1 && { brine: BRINE, free: [LANE] }),
      doors: [[0, floor + HIGH, 0]],
      within: ([, y]) => y < top && y > foot,
      inside: () => here === i,
    };
  });
  const services = {
    render: {
      camera,
      quality: { preset: 'high' },
      add: (mesh: Object3D) => drawn.push(mesh),
      remove: () => undefined,
    },
    bus: { on: () => () => undefined },
    content: { bundle: { creatures: [] } },
    clock: { paused: false, elapsed: 5 },
    world: {
      spawnPoint: () => [0, FLOORS[0], 0],
      heightAt,
      groundAt: (x: number, z: number, below?: number) => {
        const y = heightAt(x, z, below);
        return Math.max(Math.abs(x), Math.abs(z)) > 60 || y === null
          ? null
          : { y, up: 0.99, toward: [0, 0], kind: 'sand', damp: 1, open: 0 };
      },
    },
    physics: {
      // Floors below, uneven roofs above, and no walls at all.
      raycast: ([x, y, z]: Vec3, [, along]: Vec3, far: number, groups: readonly string[]) => {
        if (!groups.includes('terrain') || !along) return null;
        const at =
          along < 0
            ? heightAt(x, z, y)
            : FLOORS.map((floor) => floor + HIGH + 3 * waves(x + 5, z)).findLast((v) => v > y);
        if (at === null || at === undefined || Math.abs(at - y) > far) return null;
        return { distance: Math.abs(at - y), point: [x, at, z], normal: [0, -along, 0] };
      },
      addCollider: () => ({ id: 0 }),
      removeCollider: () => undefined,
    },
  } as unknown as GameServices;
  const scenery = new Scenery({ open: [], built: () => [], still: () => true, hollows });
  scenery.init(services);
  /** Everything drawn from the middle of a room, all the way round. */
  const look = (room: number | null) => {
    here = room;
    camera.position.y = (FLOORS[room ?? 0] ?? 0) + 4;
    const seen = new Map<string, Matrix4[]>();
    for (const heading of [0, 1, 2, 3]) {
      camera.rotation.y = (heading * Math.PI) / 2;
      scenery.update(0);
      for (const mesh of drawn) {
        if (!(mesh instanceof InstancedMesh) || !mesh.visible) continue;
        const name = mesh.name.replace(/^scenery-|-far$/g, '');
        const list = seen.get(name) ?? [];
        for (let i = 0; i < mesh.count; i++) {
          const matrix = new Matrix4();
          mesh.getMatrixAt(i, matrix);
          list.push(matrix);
        }
        seen.set(name, list);
      }
    }
    return seen;
  };
  return { scenery, look };
}

const kindOf = (name: string) => kinds.find((kind) => kind.name === name);
const named = (seen: ReadonlyMap<string, readonly Matrix4[]>) =>
  [...seen].filter(([name, all]) => all.length && kindOf(name));

it('grows on every level only what lives there, and draws no level but the one somebody is on', () => {
  const { scenery, look } = mount();
  for (const [room, home] of ['sounding_fall', 'sounding_wood'].entries()) {
    const seen = named(look(room));
    expect(seen.length, home).toBeGreaterThan(2);
    for (const [name, all] of seen) {
      expect(kindOf(name)?.home, name).toEqual([home]);
      for (const { elements } of all) {
        expect(elements[13]).toBeGreaterThan((FLOORS[room] ?? 0) - 14);
        expect(elements[13]).toBeLessThan((FLOORS[room] ?? 0) + HIGH + 10);
      }
    }
  }
  expect(named(look(null)).filter(([name]) => kindOf(name)?.deep && kindOf(name)?.home)).toEqual(
    [],
  );
  scenery.dispose();
}, 30_000);

it('leaves room for whatever has to pass, and nothing in the brine', () => {
  const { scenery, look } = mount();
  const [bx, by, bz, r] = LANE;
  let [hanging, standing] = [0, 0];
  for (const [name, all] of named(look(1))) {
    const hangs = kindOf(name)?.stance === 'roof';
    for (const { elements } of all) {
      const [x = 0, y = 0, z = 0] = elements.slice(12, 15);
      const tall = new Vector3().fromArray(elements, 4).length();
      if (hangs) hanging++;
      else {
        standing++;
        expect(y, name).toBeGreaterThan(BRINE - 0.3 * tall);
      }
      if (Math.hypot(x - bx, z - bz) > r) continue;
      if (hangs) expect(y - tall, name).toBeGreaterThan(by + r - 0.01);
      else expect(y + tall, name).toBeLessThan(by - r + 0.01);
    }
  }
  expect(hanging).toBeGreaterThan(10);
  expect(standing).toBeGreaterThan(10);
  scenery.dispose();
}, 30_000);

it('grows in stands, with bare ground left between them', () => {
  const deep = kinds.filter(({ home }) => home?.some((id) => id.startsWith('sounding_')));
  expect(deep).toHaveLength(20);
  // Each has a place that it cannot do without, so none of them can be all over a floor.
  const plain = {
    x: 0,
    y: -500,
    z: 0,
    up: 0.99,
    ground: 'sand',
    damp: 1,
    open: 0,
    broad: 0.2,
    patch: 0.2,
    tuft: 0.2,
    rich: 0,
    brim: Infinity,
    seam: Infinity,
    rise: () => 0,
    crest: () => 0,
  } as const;
  for (const { name, stands, chance, perch } of deep) {
    expect(stands, name).toBe(true);
    for (const spot of [plain, { ...plain, broad: 0.8, patch: 0.8 }])
      expect(chance(spot) * (perch?.(0) ?? 1), name).toBeLessThan(0.02);
  }
});

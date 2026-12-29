import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BoxGeometry } from 'three';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import type { ColliderDesc, ColliderHandle, DiscoveryDefinition, Vec3 } from '../../src/contracts';
import { scannable } from '../../src/gameplay/scanner-system';
import { mountBasin } from '../../src/world/basin';
import { mountCity } from '../../src/world/city';
import type { CityServices } from '../../src/world/city/mason';
import { mountDescent } from '../../src/world/descent';
import { mountExpanse } from '../../src/world/expanse';
import { mountFlue } from '../../src/expedition/flue';
import { mountFracture } from '../../src/world/fracture';
import { mountHollow } from '../../src/world/hollow';
import { buildShelf } from '../../src/world/shelf';
import { shelfLight } from '../../src/world/shelf/light';
import { mountSoundingWorks } from '../../src/world/sounding/works-mount';
import { mountWrecks } from '../../src/world/wrecks';
import { readLand } from './scatter/survey';

/** Everything that somebody has to point the scanner at, and the space that its shapes take up. */
const shapes = new Map<string, { low: number[]; high: number[] }[]>();
/** What has its shape from elsewhere, because it is alive, moves, or is not part of a building. */
const elsewhere = new Set([
  // Animals: src/wildlife/ringer.ts and src/wildlife/pod.ts.
  'basin_chime_shell_echo',
  'ruins_phase_drifters',
  // src/wildlife/living-land.ts, case.ts, src/expedition/survey-craft.ts and src/gameplay/night-find.ts.
  'basin_silver_lines',
  'basin_empty_case',
  'basin_silent_craft',
  'city_pool_stars',
  // src/rendering/materials/mount-ribs.ts.
  'ruins_submerged_ribs',
  'ruins_acoustic_flutes',
  'ruins_deep_signal_clarity',
]);
const read = (folder: string) =>
  readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => {
      const text = readFileSync(join(folder, name), 'utf8').trim();
      return text ? (JSON.parse(text) as DiscoveryDefinition | DiscoveryDefinition[]) : [];
    });

const finds = read('content/discoveries').filter(
  ({ location, trigger, deprecated }) => location && !deprecated && scannable(trigger),
);

const extent = ({ shape, position }: ColliderDesc) => {
  const [low, high] = [
    [Infinity, Infinity, Infinity],
    [-Infinity, -Infinity, -Infinity],
  ];
  const take = (p: readonly number[], by = 0) => {
    for (let k = 0; k < 3; k++) {
      low[k] = Math.min(low[k] ?? 0, (p[k] ?? 0) - by);
      high[k] = Math.max(high[k] ?? 0, (p[k] ?? 0) + by);
    }
  };
  if (shape.kind === 'trimesh')
    for (let i = 0; i < shape.vertices.length; i += 3)
      take([0, 1, 2].map((k) => (shape.vertices[i + k] ?? 0) + (position[k] ?? 0)));
  else if (shape.kind === 'box') take(position, Math.max(...shape.halfExtents));
  else if (shape.kind === 'sphere') take(position, shape.radius);
  return { low, high };
};
const gap = ({ low, high }: ReturnType<typeof extent>, at: Vec3) =>
  Math.hypot(
    ...at.map((v, k) => Math.max(0, (low[k] ?? Infinity) - v, v - (high[k] ?? -Infinity))),
  );

const drop: (() => void)[] = [];
let left = 0;
beforeAll(async () => {
  const ground = await readLand();
  vi.stubGlobal('fetch', () =>
    Promise.resolve(new Response(readFileSync('public/streamed/brooks.json', 'utf8'))),
  );
  let next = 0;
  const services = {
    render: { add: () => undefined, remove: () => undefined },
    physics: {
      addCollider(collider: ColliderDesc) {
        left++;
        const { userData } = collider;
        if (userData) shapes.set(userData, [...(shapes.get(userData) ?? []), extent(collider)]);
        return { id: ++next } as unknown as ColliderHandle;
      },
      removeCollider: () => left--,
      // The land below, and a roof over whatever looks up.
      raycast([x, y, z]: Vec3, [, down]: Vec3) {
        const floor = ground.heightAt(x, z, y);
        const level = down > 0 ? y + 5 : floor;
        return level === null ? null : { point: [x, level, z], normal: [0, -down, 0] };
      },
    },
    bus: { emit: () => undefined, on: () => () => undefined },
    world: {
      heightAt: (x: number, z: number, y?: number) => ground.heightAt(x, z, y),
      sampleWater: () => ({ surfaceY: null }),
    },
  } as unknown as CityServices;
  const city = mountCity(services);
  // Plants take root when somebody comes near.
  for (const x of [220, 300, 380])
    for (const z of [60, 140, 220]) city.update(1, 1, false, [x, 0, z]);
  // These are put down when somebody comes near, too.
  const works = mountSoundingWorks(services);
  for (const { location } of finds) if (location) works.update(1, 1, true, location.position);
  for (const part of [
    mountBasin(services, new BoxGeometry(0.1, 0.1, 0.1)),
    city,
    mountExpanse(services),
    mountFracture(services),
    mountFlue(services),
    mountHollow(services),
    mountWrecks(services),
    mountDescent(services),
    works,
  ])
    drop.push(() => {
      part.dispose();
    });
  drop.push(buildShelf(services, shelfLight()));
}, 60_000);
afterAll(() => {
  vi.unstubAllGlobals();
});

it('gives everything that can be scanned a shape of its own to point at', () => {
  expect(finds.length).toBeGreaterThan(90);
  expect(finds.map(({ id }) => id).filter((id) => !shapes.has(id) && !elsewhere.has(id))).toEqual(
    [],
  );
});

it('has the shape of a find where its page says that it is', () => {
  const far = finds.flatMap(({ id, location }) => {
    const all = shapes.get(id);
    // The largest thing of all is looked at from the other end of the place it is in.
    if (!all || !location || id === 'hollow_anchor_first_sight') return [];
    const away = Math.min(...all.map((one) => gap(one, location.position)));
    return away > location.radius ? [`${id}: ${away.toFixed(1)} m`] : [];
  });
  expect(far).toEqual([]);
});

it('takes every shape away again', () => {
  for (const off of drop) off();
  expect(left).toBe(0);
});

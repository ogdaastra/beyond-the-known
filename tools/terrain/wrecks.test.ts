import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Mesh, type BufferGeometry, type Object3D } from 'three';
import { beforeAll, expect, it } from 'vitest';
import type { ColliderHandle } from '../../src/contracts';
import { wreckModel } from '../../src/expedition/wreck-models';
import type { CityServices } from '../../src/world/city/mason';
import type { Ground } from '../../src/world/terrain/ground';
import { mountWrecks } from '../../src/world/wrecks';
import { footprints } from '../../src/world/wrecks/plan';
import { readLand } from './scatter/survey';

interface Part {
  readonly name: string;
  readonly triangles: number;
  /** The lowest corner over the ground, in metres, and how many corners are in the ground. */
  readonly gap: number;
  readonly buried: number;
  readonly finite: boolean;
}
/** They hang in the water, and nothing of them is meant to touch the bed. */
const hanging = /lights|eyes|gravel/;

let ground: Ground;
const parts: Part[] = [];
const added = new Set<Object3D>();
let colliders = 0;
beforeAll(async () => {
  ground = await readLand();
  const services = {
    render: { add: (o: Object3D) => added.add(o), remove: (o: Object3D) => added.delete(o) },
    physics: {
      addCollider: () => ({ id: ++colliders }) as unknown as ColliderHandle,
      removeCollider: () => colliders--,
    },
    bus: { emit: () => undefined },
    world: {},
  } as unknown as CityServices;
  const wrecks = mountWrecks(services);
  for (const part of added) {
    if (!(part instanceof Mesh)) continue;
    const shape = part.geometry as BufferGeometry;
    const position = shape.getAttribute('position');
    let [gap, buried, finite] = [Infinity, 0, true];
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      finite &&= Number.isFinite(x + y + z);
      const over = y - (ground.heightAt(x, z, y + 3) ?? -Infinity);
      gap = Math.min(gap, over);
      if (over < 0) buried++;
    }
    parts.push({
      name: part.name,
      triangles: (shape.index?.count ?? position.count) / 3,
      gap,
      buried: buried / position.count,
      finite,
    });
  }
  wrecks.dispose();
}, 30_000);

it('stands every wreck in the sand, and leaves most of it to see', () => {
  for (const { name, gap, buried, finite } of parts) {
    expect(finite, name).toBe(true);
    if (hanging.test(name)) continue;
    expect(gap, name).toBeLessThan(0.05);
    expect(buried, name).toBeLessThan(0.35);
  }
});

it('keeps each of them cheap to draw, and takes all of it away again', () => {
  expect(parts.length).toBeGreaterThan(10);
  for (const { name, triangles } of parts) expect(triangles, name).toBeLessThan(12_000);
  for (const model of ['sled_carrier', 'carrier_motor']) {
    const shape = wreckModel(model).body();
    expect((shape.index?.count ?? shape.getAttribute('position').count) / 3, model).toBeLessThan(
      6000,
    );
  }
  expect(added.size).toBe(0);
  expect(colliders).toBe(0);
});

it('has nothing to gather growing through a wreck', () => {
  const folder = join(import.meta.dirname, '../../content/deposits');
  const inside: string[] = [];
  for (const file of readdirSync(folder)) {
    if (!file.endsWith('.json')) continue;
    const kinds = JSON.parse(readFileSync(join(folder, file), 'utf8')) as {
      id: string;
      sites: [x: number, z: number, scale: number, below?: number][];
    }[];
    for (const { id, sites } of kinds)
      for (const [x, z, , below] of sites) {
        const y = ground.heightAt(x, z, below) ?? 0;
        for (const { at, y: level, radius } of footprints)
          if (Math.hypot(x - at[0], z - at[1]) < radius * 0.8 && Math.abs(y - level) < 6)
            inside.push(`${id} at ${String(x)}, ${String(z)}`);
      }
  }
  expect(inside).toEqual([]);
});

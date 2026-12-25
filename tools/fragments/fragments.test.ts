import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Quaternion, Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import type {
  DepositDefinition,
  DiscoveryDefinition,
  FragmentSiteDefinition,
  SalvageDefinition,
} from '../../src/contracts';
import type { Ground } from '../../src/world/terrain/ground';
import { footprints } from '../../src/world/wrecks/plan';
import { readLand } from '../terrain/scatter/survey';
import { cornersOf, unpack, type Packed } from './glb';
import { carriedBack, inPylon } from './open-water';
import { sites } from './sites';

const root = join(import.meta.dirname, '../..');
const read = <T>(folder: string): T[] =>
  readdirSync(join(root, 'content', folder))
    .filter((file) => file.endsWith('.json'))
    .flatMap(
      (file) => JSON.parse(readFileSync(join(root, 'content', folder, file), 'utf8')) as T[],
    );

const laid = read<FragmentSiteDefinition>('fragments');
const pieces = laid.flatMap(({ id, pieces }) =>
  pieces.map((piece) => ({ ...piece, name: `${id}:${piece.piece}` })),
);
let ground: Ground;
let shapes: Map<string, Packed>;
beforeAll(async () => {
  ground = await readLand();
  const glb = readFileSync(join(root, 'assets/models/fragments.glb'));
  shapes = new Map((await unpack(glb)).map((shape) => [shape.name, shape]));
}, 30_000);

it('has laid out every site, with everything that it holds', () => {
  const held = (list: readonly { readonly id: string }[]) => list.map(({ id }) => id).sort();
  const planned = Object.values(sites).flat();
  expect(held(laid)).toEqual(held(planned));
  for (const { id, holds } of planned) {
    const there = laid.find((site) => site.id === id)?.pieces.filter(({ blueprint }) => blueprint);
    expect(there?.map(({ piece }) => piece).sort(), id).toEqual(
      holds.map((what) => what.replace(':', '_')).sort(),
    );
  }
});

it('rests every piece on the ground, under water, with most of it to see', () => {
  const point = new Vector3();
  const turned = new Quaternion();
  for (const { name, model, at, turn } of pieces) {
    const shape = shapes.get(model);
    if (!shape) throw new Error(`${name} has no shape called ${model}`);
    const corners = cornersOf(shape);
    turned.fromArray(turn).normalize();
    let [lowest, under, many] = [Infinity, 0, 0];
    for (let i = 0; i < corners.length; i += 9) {
      point.fromArray(corners, i).applyQuaternion(turned);
      const [x, y, z] = [point.x + at[0], point.y + at[1], point.z + at[2]];
      const over = y - (ground.heightAt(x, z, y + 3) ?? -Infinity);
      lowest = Math.min(lowest, over);
      if (over < 0) under++;
      many++;
      expect(y, name).toBeLessThan(-0.5);
    }
    expect(lowest, name).toBeLessThan(0.02);
    expect(under / many, name).toBeLessThan(0.45);
  }
});

it('keeps clear of finds, wrecks, anything to gather, and other sites', () => {
  type Spot = readonly [x: number, y: number, z: number, clear: number, what: string];
  const spots: Spot[] = [
    ...read<DiscoveryDefinition>('discoveries').flatMap(({ id, location }): Spot[] =>
      location ? [[...location.position, 3, id]] : [],
    ),
    ...read<SalvageDefinition & { below?: number }>('salvage').map(
      ({ id, at: [x, z], below }): Spot => [x, ground.heightAt(x, z, below) ?? 0, z, 4, id],
    ),
    ...read<DepositDefinition>('deposits').flatMap(({ id, sites: all }) =>
      all.map(([x, z, , below]): Spot => [x, ground.heightAt(x, z, below) ?? 0, z, 0.9, id]),
    ),
    ...footprints.map(({ at: [x, z], y, radius }): Spot => [x, y, z, 0.8 * radius, 'a wreck']),
  ];
  const clashes = pieces.flatMap(({ name, at: [x, y, z] }) =>
    spots
      .filter(([px, py, pz, clear]) => Math.hypot(px - x, pz - z) < clear && Math.abs(py - y) < 6)
      .map(([, , , , what]) => `${name} is on ${what}`),
  );
  expect(clashes).toEqual([]);
});

it('lies where somebody can swim to it: not at the end of the chart, and not inside a pylon', () => {
  const lost = pieces.filter(({ at: [x, y, z] }) => carriedBack(x, z) || inPylon(x, y, z, 1));
  expect(lost.map(({ name }) => name)).toEqual([]);
});

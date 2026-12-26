import { readdirSync, readFileSync } from 'node:fs';
import { Mesh, type BufferGeometry, type Object3D } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ColliderHandle } from '../../src/contracts';
import type { CityServices } from '../../src/world/city/mason';
import { mountDescent } from '../../src/world/descent';
import { fallen, steps } from '../../src/world/descent/beds';
import { bowl, bowls, fall, levelOf, row, spills, standing } from '../../src/world/descent/plan';
import type { Ground } from '../../src/world/terrain/ground';
import { readLand } from './scatter/survey';

let ground: Ground;
beforeAll(async () => {
  ground = await readLand();
}, 30_000);

const read = <T>(folder: string) =>
  readdirSync(`content/${folder}`).flatMap(
    (name) => JSON.parse(readFileSync(`content/${folder}/${name}`, 'utf8')) as T[],
  );

/** The bed under a height, or far down where there is none. */
const bed = (x: number, z: number, y: number) => ground.heightAt(x, z, y) ?? -Infinity;
const about = (r: number, many = 12) =>
  Array.from({ length: many }, (_, i) => {
    const a = (2 * Math.PI * i) / many;
    return [r * Math.cos(a), r * Math.sin(a)] as const;
  });

describe('the bowls of air on the slopes', () => {
  it('has them in open water, with room to swim in from below', () => {
    for (const one of bowls) {
      const [y, name] = [levelOf(one), `${one.stage} at ${one.x}, ${one.z}`];
      // Nothing solid from its crown up, and none of the slope inside it.
      for (const [dx, dz] of about(bowl.outer))
        expect(bed(one.x + dx, one.z + dz, 0), name).toBeLessThan(y - 0.1);
      expect(bed(one.x, one.z, y), name).toBeLessThan(y - 1.3);
      const open = about(bowl.outer + 0.8).filter(
        ([dx, dz]) => bed(one.x + dx, one.z + dz, 0) < y - 1.3,
      );
      expect(open.length, name).toBeGreaterThan(5);
    }
  });

  it('stands each on the bed, or hangs it from an arm that does', () => {
    for (const { arm, ...one } of bowls) {
      const name = `${one.stage} at ${one.x}, ${one.z}`;
      if (arm) expect(Math.abs(bed(arm[0], arm[2], arm[1] + 4) - arm[1]), name).toBeLessThan(0.8);
      else
        for (let i = 0; i < 3; i++) {
          const a = (2 * Math.PI * i) / 3 + 0.3 - one.turn;
          const r = bowl.outer + 0.08 + 7 * 0.17;
          const foot = bed(one.x + r * Math.cos(a), one.z + r * Math.sin(a), levelOf(one));
          expect(foot, name).toBeGreaterThan(levelOf(one) - 7.3);
        }
    }
  });

  it('lets what they spill rise to the surface', () => {
    for (const { at } of spills) expect(bed(at[0], at[2], 0)).toBeLessThan(at[1]);
  });

  it('has nothing else where they stand', () => {
    const placed: { what: string; x: number; z: number }[] = [];
    for (const { what, spots } of [
      ...read<{ id: string; sites: number[][] }>('deposits').map(({ id, sites }) => ({
        what: id,
        spots: sites.map(([x = 0, z = 0]) => [x, z]),
      })),
      ...read<{ id: string; at: number[] }>('salvage').map(({ id, at }) => ({
        what: id,
        spots: [at],
      })),
      ...read<{ id: string; pieces: { at: number[] }[] }>('fragments').map(({ id, pieces }) => ({
        what: id,
        spots: pieces.map(({ at: [x = 0, , z = 0] }) => [x, z]),
      })),
    ])
      for (const [x = 0, z = 0] of spots) placed.push({ what, x, z });
    expect(placed.length).toBeGreaterThan(300);
    for (const { at } of standing)
      for (const { what, x, z } of placed)
        expect(Math.hypot(x - at[0], z - at[1]), `${what} by ${at.join()}`).toBeGreaterThan(2.6);
  });

  it('is cheap to draw, and takes all of it away again', () => {
    const added = new Set<Object3D>();
    let colliders = 0;
    const services = {
      render: { add: (o: Object3D) => added.add(o), remove: (o: Object3D) => added.delete(o) },
      physics: {
        addCollider: () => ({ id: ++colliders }) as unknown as ColliderHandle,
        removeCollider: () => colliders--,
      },
      bus: { emit: () => undefined },
      world: {},
    } as unknown as CityServices;
    const all = mountDescent(services);
    let most = 0;
    for (const part of added)
      if (part instanceof Mesh) {
        const { index, attributes } = part.geometry as BufferGeometry;
        most = Math.max(most, (index?.count ?? attributes.position?.count ?? 0) / 3);
      }
    expect(most).toBeGreaterThan(100);
    expect(most).toBeLessThan(6500);
    all.update([0, 0, 0]);
    expect([...added].some((part) => part.visible)).toBe(false);
    all.dispose();
    expect(added.size).toBe(0);
    expect(colliders).toBe(0);
  });
});

describe('what else lies down there', () => {
  it('rests on the bed as the bed is now', () => {
    const { middle, step, rows } = fallen;
    const half = ((rows.length - 1) * step) / 2;
    for (const [k, line] of rows.entries())
      for (const [i, y] of line.entries()) {
        const [x, z] = [middle[0] - half + i * step, middle[1] - half + k * step];
        expect(Math.abs(bed(x, z, -90) - y), `bones at ${x}, ${z}`).toBeLessThan(0.06);
      }
    for (const [x, y, z] of steps)
      expect(Math.abs(bed(x, z, y + 5) - y), `print at ${x}, ${z}`).toBeLessThan(0.05);
  });

  it('lies on a shelf with nothing over it, and in a hall with a roof', () => {
    for (const [dx, dz] of about(9))
      expect(Math.abs(bed(fall[0] + dx, fall[2] + dz, 0) - fall[1])).toBeLessThan(1.5);
    expect(bed(row[0], row[2], 0)).toBeGreaterThan(row[1] + 20);
  });
});

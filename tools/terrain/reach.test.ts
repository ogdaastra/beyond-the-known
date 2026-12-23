import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { survey } from './reach';

const content = join(import.meta.dirname, '../../content');
const read = <T>(folder: string): T[] =>
  readdirSync(join(content, folder))
    .filter((file) => file.endsWith('.json'))
    .flatMap((file) => {
      const data = JSON.parse(readFileSync(join(content, folder, file), 'utf8')) as T | T[];
      return Array.isArray(data) ? data : [data];
    });

interface Found {
  readonly id: string;
  readonly region: string;
  readonly deprecated?: boolean;
  readonly location?: { readonly position: [number, number, number] };
}
interface Sites {
  readonly id: string;
  readonly sites: readonly (readonly [x: number, z: number, scale: number, below?: number])[];
}
interface Wreck {
  readonly id: string;
  readonly at: readonly [number, number];
  readonly below?: number;
}

/** East of this everything stands on stone that somebody laid, which is not part of the land. */
const CITY = 150;
/** So does this one, at the front of the rooms in the headland. */
const ON_STONE = new Set(['basin_northern_rim_datum']);

let land: Awaited<ReturnType<typeof survey>>;
beforeAll(async () => {
  land = await survey([16, 8, 80]);
});

describe('the land', () => {
  it('has a way out of every place that anybody can get into', () => {
    expect(land.traps(4)).toEqual([]);
  });

  it('leaves nothing worth finding out of reach', () => {
    const lost = read<Found>('discoveries')
      .filter(({ region, deprecated }) => region !== 'silent_city' && !deprecated)
      .filter(({ id }) => !ON_STONE.has(id))
      .filter(({ location }) => location && !land.reaches(...location.position))
      .map(({ id }) => id);
    expect(lost).toEqual([]);
  });

  it('has a way to every piece of material and every wreck', async () => {
    const { readLand } = await import('./scatter/survey');
    const ground = await readLand();
    const lost: string[] = [];
    const visit = (id: string, x: number, z: number, below?: number) => {
      if (x > CITY) return;
      const y = ground.heightAt(x, z, below);
      if (y === null || !land.reaches(x, y, z)) lost.push(`${id} at ${String(x)},${String(z)}`);
    };
    for (const { id, sites } of read<Sites>('deposits'))
      for (const [x, z, , below] of sites) visit(id, x, z, below);
    for (const { id, at, below } of read<Wreck>('salvage')) visit(id, at[0], at[1], below);
    expect(lost).toEqual([]);
  });
});

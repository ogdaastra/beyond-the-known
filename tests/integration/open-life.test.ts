import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import type { CreatureDefinition } from '../../src/contracts';
import { chunkIndex } from '../../src/world/chunk-grid';
import { SEA as UNDERSEA, within } from '../../src/world/hollow/plan';
import { readTile } from '../../src/world/terrain/decode';
import { Ground } from '../../src/world/terrain/ground';

const tiles = join(import.meta.dirname, '../../public/streamed');
const creature = (name: string) =>
  JSON.parse(readFileSync(`content/creatures/${name}.json`, 'utf8')) as CreatureDefinition;
const homes = (name: string) =>
  (creature(name).grounds ?? []).map((one) => ({ ...one, name: `${name} ${one.at.join(' ')}` }));

const swim = [
  ...homes('basin_thatchback'),
  ...homes('city_drover'),
  ...homes('city_tagalong'),
  ...homes('basin_burble'),
  ...homes('fracture_foldfin'),
  ...homes('expanse_evenrise'),
  ...homes('hollow_hushling'),
  ...homes('expanse_bloom'),
];
const walk = homes('basin_picker');
const { cos, PI, sin } = Math;

describe('where the animals of the open sea live', () => {
  const land = new Ground();
  const under = new Ground();

  beforeAll(async () => {
    const wanted = new Set<string>();
    for (const { at, radius } of [...swim, ...walk])
      for (const x of [at[0] - radius, at[0] + radius])
        for (const z of [at[2] - radius, at[2] + radius])
          wanted.add([within(at) ? 'under' : 'land', chunkIndex(x), chunkIndex(z)].join());
    for (const key of wanted) {
      const [level, ...at] = key.split(',');
      const [x = 0, z = 0] = at.map(Number);
      const side = `${x < 0 ? 'w' : 'e'}${String(Math.abs(x))}_${z < 0 ? 'n' : 's'}${String(Math.abs(z))}`;
      const name = `${String(level)}_${side}.bin`;
      const file = join(tiles, name);
      if (!existsSync(file)) continue;
      const tile = await readTile(gunzipSync(readFileSync(file)), false);
      (level === 'under' ? under : land).add(x, z, tile);
    }
  });

  const bed = (x: number, y: number, z: number) =>
    (within([x, y, z]) ? under : land).heightAt(x, z, y + 1);

  it.each(swim)('there is water round $name', ({ at: [x, y, z], radius }) => {
    expect(y).toBeLessThan(within([x, y, z]) ? UNDERSEA - 3 : -3);
    let open = 0;
    for (let i = 0; i < 24; i++) {
      const turn = (i / 24) * 2 * PI;
      const out = radius * (0.35 + 0.3 * (i % 3));
      const under = bed(x + sin(turn) * out, y, z + cos(turn) * out);
      if (under !== null && under < y - 0.4) open++;
    }
    expect(open / 24).toBeGreaterThan(0.6);
  });

  it.each(homes('basin_burble'))('nothing dangerous lives near $name', ({ at: [x, y, z] }) => {
    const harms = ['rears_up', 'haunts_walls', 'keeps_ground', 'gnaws_hulls', 'stands_ground'];
    const near = readdirSync('content/creatures')
      .filter((file) => file.endsWith('.json'))
      .map((file) => creature(file.slice(0, -5)))
      .flatMap(({ id, habit = '', grounds = [] }) =>
        grounds.map(({ at, radius }) => ({
          id,
          habit,
          radius,
          far: Math.hypot(at[0] - x, at[2] - z),
        })),
      )
      .filter(
        ({ habit, radius, far }) =>
          (harms.includes(habit) && far < 65) ||
          (habit === 'hunts' && far < 65 + radius) ||
          (habit === 'drives_shoals' && far < 28 + radius),
      );
    expect(near.map(({ id }) => id)).toEqual([]);
    // Shallow enough for the first suit that anybody wears.
    expect(y).toBeGreaterThan(-20);
  });

  it.each(walk)('there is a bed to walk on at $name', ({ at: [x, y, z], radius }) => {
    let even = 0;
    for (let i = 0; i < 24; i++) {
      const turn = (i / 24) * 2 * PI;
      const out = radius * (0.35 + 0.3 * (i % 3));
      const under = bed(x + sin(turn) * out, y + 5, z + cos(turn) * out);
      if (under !== null && Math.abs(under - y) < 0.35 * out + 1) even++;
    }
    expect(even / 24).toBeGreaterThan(0.7);
  });

  it('leaves no region empty', () => {
    const regions = new Set(
      ['basin_thatchback', 'basin_picker', 'city_drover', 'city_tagalong', 'expanse_bloom'].flatMap(
        (name) => creature(name).regions,
      ),
    );
    expect(regions.size).toBe(6);
  });
});

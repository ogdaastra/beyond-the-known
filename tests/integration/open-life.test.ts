import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import type { CreatureDefinition } from '../../src/contracts';
import { chunkIndex } from '../../src/world/chunk-grid';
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
  ...homes('fracture_foldfin'),
  ...homes('expanse_evenrise'),
  ...homes('hollow_hushling'),
  ...homes('expanse_bloom'),
];
const walk = homes('basin_picker');
/** Where the sea under the island stands. */
const UNDERSEA = -236;
const { cos, PI, sin } = Math;

describe('where the animals of the open sea live', () => {
  const land = new Ground();
  const under = new Ground();

  beforeAll(async () => {
    const wanted = new Set<string>();
    for (const { at, radius } of [...swim, ...walk])
      for (const x of [at[0] - radius, at[0] + radius])
        for (const z of [at[2] - radius, at[2] + radius])
          wanted.add([at[1] < UNDERSEA ? 'under' : 'land', chunkIndex(x), chunkIndex(z)].join());
    for (const key of wanted) {
      const [level = '', x = 0, z = 0] = key.split(',').map((v, i) => (i ? Number(v) : v)) as [
        string,
        number,
        number,
      ];
      const name = `${level}_${x < 0 ? 'w' : 'e'}${String(Math.abs(x))}_${z < 0 ? 'n' : 's'}${String(Math.abs(z))}.bin`;
      const file = join(tiles, name);
      if (!existsSync(file)) continue;
      const tile = await readTile(gunzipSync(readFileSync(file)), false);
      (level === 'under' ? under : land).add(x, z, tile);
    }
  });

  const bed = (x: number, y: number, z: number) =>
    (y < UNDERSEA ? under : land).heightAt(x, z, y + 1);

  it.each(swim)('there is water round $name', ({ at: [x, y, z], radius }) => {
    expect(y).toBeLessThan(y < -200 ? UNDERSEA - 3 : -3);
    let open = 0;
    for (let i = 0; i < 24; i++) {
      const turn = (i / 24) * 2 * PI;
      const out = radius * (0.35 + 0.3 * (i % 3));
      const under = bed(x + sin(turn) * out, y, z + cos(turn) * out);
      if (under !== null && under < y - 0.4) open++;
    }
    expect(open / 24).toBeGreaterThan(0.6);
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

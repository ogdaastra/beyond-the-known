import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { Walls } from '../../src/core/walls';
import type { CreatureDefinition } from '../../src/contracts';
import { chunkIndex } from '../../src/world/chunk-grid';
import { readTile } from '../../src/world/terrain/decode';
import { Ground } from '../../src/world/terrain/ground';
import { SPLAY } from '../../src/wildlife/giant-bodies';
import { Overcast, PACE } from '../../src/wildlife/overcast';
import { Round, type Point } from '../../src/wildlife/round';
import type { Sea } from '../../src/wildlife/sea';

const tiles = join(import.meta.dirname, '../../public/streamed');
const creature = (name: string) =>
  JSON.parse(readFileSync(`content/creatures/${name}.json`, 'utf8')) as CreatureDefinition;
const [walker, flier, sleeper] = ['ruins_hoopback', 'expanse_overcast', 'hollow_underhill'].map(
  (name) => new Round(creature(name).round ?? []),
) as [Round, Round, Round];
const { cos, max, min, PI, sin } = Math;

describe('the ways of the giants', () => {
  const land = new Ground();
  const under = new Ground();
  const spot: Point = [0, 0, 0];
  const next: Point = [0, 0, 0];

  beforeAll(async () => {
    const wanted = new Set<string>();
    for (const [level, round, wide] of [
      ['land', walker, 8],
      ['land', flier, 12],
      ['under', sleeper, 4],
    ] as const)
      for (let s = 0; s < round.length; s += 8) {
        const [x, , z] = round.sample(s, spot);
        for (const dx of [-wide, wide])
          for (const dz of [-wide, wide])
            wanted.add([level, chunkIndex(x + dx), chunkIndex(z + dz)].join());
      }
    await Promise.all(
      [...wanted].map(async (key) => {
        const [level, ...at] = key.split(',');
        const [x = 0, z = 0] = at.map(Number);
        const side = `${x < 0 ? 'w' : 'e'}${String(Math.abs(x))}_${z < 0 ? 'n' : 's'}${String(Math.abs(z))}`;
        const file = join(tiles, `${String(level)}_${side}.bin`);
        if (!existsSync(file)) return;
        const tile = await readTile(gunzipSync(readFileSync(file)), false);
        (level === 'under' ? under : land).add(x, z, tile);
      }),
    );
  }, 20_000);

  it('gives the one that walks a bed for every foot, and water over its back', () => {
    const steep: string[] = [];
    for (let s = 0; s < walker.length; s += 3) {
      const [x, , z] = walker.sample(s, spot);
      walker.sample(s + 2, next);
      const turn = Math.atan2(next[0] - x, next[2] - z);
      const feet = [-3, 0, 3.5].flatMap((along) =>
        [-SPLAY, SPLAY].map(
          (out) =>
            land.heightAt(
              x + sin(turn) * along + cos(turn) * out,
              z + cos(turn) * along - sin(turn) * out,
            ) ?? 99,
        ),
      );
      const name = `${x.toFixed(0)}, ${z.toFixed(0)}: ${feet.map((y) => y.toFixed(1)).join(' ')}`;
      if (max(...feet) > -4 || min(...feet) < -48 || max(...feet) - min(...feet) > 6.2)
        steep.push(name);
    }
    expect(steep).toEqual([]);
  });

  it('gives the one that flies room under both of its wings, wherever it turns over', () => {
    const blooms = (creature('expanse_bloom').grounds ?? []).map(({ at }) => at);
    const one = new Overcast(flier, 0, blooms);
    const water = { still: true, walls: new Walls() } as Sea;
    let turns = 0;
    let least = 99;
    for (let s = 0; s < flier.length; s += 5) {
      one.update(water, 0.1, s / PACE, flier.sample(s, spot));
      if (one.top[1] < 0) turns++;
      for (const { at, girth } of one.balls) {
        const bed = land.heightAt(at[0], at[2]);
        if (bed !== null) least = min(least, at[1] - girth - bed);
        expect(at[1] + girth).toBeLessThan(-2);
      }
    }
    expect(turns).toBeGreaterThan(6);
    expect(least).toBeGreaterThan(3);
  });

  it('gives the one that sleeps an even bed, and a way round the lake', () => {
    const lies: number[] = [];
    for (let s = -18; s < sleeper.length - 18; s += 1.5) {
      const [x, y, z] = sleeper.sample(s, spot);
      expect(y).toBeLessThan(-240);
      for (let i = 0; i < 6; i++) {
        const turn = (i / 6) * 2 * PI;
        const out = s <= 0 ? 1.5 : 2.4;
        const bed = under.heightAt(x + sin(turn) * out, z + cos(turn) * out, y + 3) ?? -300;
        if (s <= 0) lies.push(y - bed);
        else expect(y - bed, `${x.toFixed(0)}, ${z.toFixed(0)}`).toBeGreaterThan(0.6);
      }
    }
    expect(min(...lies)).toBeGreaterThan(0.6);
    expect(max(...lies)).toBeLessThan(2);
  });
});

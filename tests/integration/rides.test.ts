import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { Back, find, spot } from '../../src/player/back';
import { Round, type Point } from '../../src/wildlife/round';
import { chunkIndex } from '../../src/world/chunk-grid';
import { readTile } from '../../src/world/terrain/decode';
import { Ground } from '../../src/world/terrain/ground';
import { creatures, lay, stage } from './sea-stage';

/** Metres between two looks, along the whole round of each. */
const APART = 6;
const side = (n: number, [low, high]: string) =>
  `${(n < 0 ? low : high) ?? ''}${String(Math.abs(n))}`;

/** The bed of the land under the land, along a way. */
async function deepBed(way: Round): Promise<Ground> {
  const ground = new Ground();
  const at: Point = [0, 0, 0];
  for (let s = 0; s < way.length; s += 20) {
    way.sample(s, at);
    for (const dx of [-12, 12])
      for (const dz of [-12, 12]) {
        const [x, z] = [at[0] + dx, at[2] + dz];
        const [i, j] = [chunkIndex(x), chunkIndex(z)];
        const file = `public/streamed/under_${side(i, 'we')}_${side(j, 'ns')}.bin`;
        if (ground.has(x, z) || !existsSync(file)) continue;
        ground.add(i, j, await readTile(gunzipSync(readFileSync(file)), false));
      }
  }
  return ground;
}

it.each([
  ['roams', 1.8, false],
  ['walks_shelf', 1.2, false],
  ['soars_under', 2.6, false],
  ['breathes_slowly', 0.6, true],
] as const)(
  'takes nobody who holds on to the one that %s through rock',
  async (habit, pace, deep) => {
    const one = creatures.find((kind) => kind.habit === habit);
    const way = new Round(one?.round ?? []);
    const at: Point = [0, 0, 0];
    const bed = deep ? await deepBed(way) : null;
    if (!deep)
      for (let s = 0; s < way.length; s += 60)
        await lay([...way.sample(s, at)] as [number, number, number], 40);
    const here = await stage([...way.sample(0, at)] as [number, number, number], 1, 1);
    const mount = [...here.living.mounts, ...here.giants.mounts].find(
      ({ kind }) => kind === one?.id,
    );
    if (!mount) throw new Error('Nobody can hold on to it');
    const back = new Back(mount.skin(), mount.back);
    const { fore, aft, wide } = mount.back;
    const eye = spot();
    let [closest, looks] = [Infinity, 0];
    for (let s = 0; s < way.length; s += APART) {
      // One that walks feels its way from step to step, and these are far too long for that.
      for (const walker of here.giants.hoopbacks) walker.reset();
      here.step(APART / pace);
      mount.place(0, 1, (fore + aft) / 2, at);
      here.camera.position.set(...at);
      if (mount.far === Infinity) {
        // It was somewhere else altogether, so go and look for it.
        here.camera.position.set(...way.sample(s, at));
        continue;
      }
      for (const x of [-wide, 0, wide])
        for (const z of [fore, (fore + aft) / 2, aft]) {
          if (back.height(x, z - 0.52) === null) continue;
          const [ex, ey, ez] = find(mount, back, x, z - 0.52, eye)
            .at.addScaledVector(eye.off, 0.4)
            .toArray();
          const floor = bed
            ? bed.heightAt(ex, ez, ey)
            : (here.living.sea.floor(ex, ez, Infinity) ?? null);
          if (floor === null) continue;
          closest = Math.min(closest, ey - floor);
          looks++;
        }
    }
    expect(looks).toBeGreaterThan(200);
    expect(closest, 'metres of water under their eyes').toBeGreaterThan(1);
  },
);

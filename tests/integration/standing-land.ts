import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { PhysicsService } from '../../src/contracts';
import { createRapierPhysics } from '../../src/physics';
import { CHUNK_SIZE } from '../../src/world/chunk-grid';
import { readTile } from '../../src/world/terrain/decode';
import { Ground } from '../../src/world/terrain/ground';

export interface StandingLand {
  readonly ground: Ground;
  /** The same land again, without anything that was put on it since the last call. */
  fresh(): PhysicsService;
}

/**
 * The real land, laid down once for all the tests in a file. Making it solid takes seconds, so do
 * not build it again for each test: take `fresh()` in `beforeEach`. With `under` the land under the
 * land is made solid too.
 */
export async function layLand(
  wanted: (x: number, z: number) => boolean,
  { under = false } = {},
): Promise<StandingLand> {
  const [physics, ground] = [await createRapierPhysics(), new Ground()];
  const from = join(import.meta.dirname, '../../public/streamed');
  for (const file of readdirSync(from)) {
    const name = /^(?:land|(under))_([ew])(\d+)_([ns])(\d+)\.bin$/.exec(file);
    if (!name || (name[1] && !under)) continue;
    const x = Number(name[3]) * (name[2] === 'w' ? -1 : 1);
    const z = Number(name[5]) * (name[4] === 'n' ? -1 : 1);
    if (!wanted(x, z)) continue;
    const tile = await readTile(gunzipSync(readFileSync(join(from, file))), false);
    if (!name[1]) ground.add(x, z, tile);
    if (!tile.solid) continue;
    physics.addCollider({
      group: 'terrain',
      position: [x * CHUNK_SIZE, 0, z * CHUNK_SIZE],
      shape: { kind: 'trimesh', vertices: tile.positions, indices: tile.solid },
    });
  }
  let clear: (() => void)[] = [];
  return {
    ground,
    fresh() {
      for (const remove of clear) remove();
      const added: (() => void)[] = (clear = []);
      return {
        ...physics,
        addCollider(desc) {
          const handle = physics.addCollider(desc);
          added.push(() => {
            physics.removeCollider(handle);
          });
          return handle;
        },
        createCharacter(desc) {
          const body = physics.createCharacter(desc);
          added.push(() => {
            body.dispose();
          });
          return body;
        },
      };
    },
  };
}

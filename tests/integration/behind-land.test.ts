import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { beforeAll, expect, it } from 'vitest';
import type { PhysicsService } from '../../src/contracts';
import { createRapierPhysics } from '../../src/physics';
import { createBehindLand } from '../../src/rendering/behind-land';
import { dice } from '../../src/scenery/growth';
import { CHUNK_SIZE } from '../../src/world/chunk-grid';
import { readTile } from '../../src/world/terrain/decode';
import { rockOf } from '../../src/world/terrain/rock';

const land = createBehindLand();
let physics: PhysicsService;

beforeAll(async () => {
  physics = await createRapierPhysics();
  const from = join(import.meta.dirname, '../../public/streamed');
  for (const file of readdirSync(from)) {
    const name = /^land_([ew])(\d+)_([ns])(\d+)\.bin$/.exec(file);
    if (!name) continue;
    const x = Number(name[2]) * (name[1] === 'w' ? -1 : 1);
    const z = Number(name[4]) * (name[3] === 'n' ? -1 : 1);
    if (Math.abs(x + 0.5) > 1 || Math.abs(z + 1) > 1) continue;
    const { positions, solid, levels } = await readTile(
      gunzipSync(readFileSync(join(from, file))),
      false,
    );
    land.add({}, x * CHUNK_SIZE, z * CHUNK_SIZE, rockOf(positions, levels[0]));
    if (solid)
      physics.addCollider({
        group: 'terrain',
        position: [x * CHUNK_SIZE, 0, z * CHUNK_SIZE],
        shape: { kind: 'trimesh', vertices: positions, indices: solid },
      });
  }
}, 60_000);

it('hides much of what stands behind land, and never anything that can be seen', () => {
  const roll = dice(11);
  let [hidden, behind] = [0, 0];
  for (const [x, y, z] of [
    [-46, -9, -100],
    [-60, -6, -60],
    [16, 30, 80],
  ] as const) {
    // It learns a few tiles at a time.
    for (let i = 0; i < 12; i++) land.look(x, y, z, 0, Math.PI, 0.001);
    // What was found from a little to the side still holds here.
    land.look(x + 0.02, y, z, 0, Math.PI, 0.001);
    land.look(x + 0.002, y + 0.002, z - 0.002, 0, Math.PI, 0.001);
    land.look(x, y, z, 0, Math.PI, 0.001);
    for (let i = 0; i < 1500; i++) {
      const [turn, far, radius] = [roll() * 2 * Math.PI, 6 + 120 * roll(), 0.3 + 4 * roll()];
      const at = [
        x + far * Math.cos(turn),
        y + 50 * (roll() - 0.6),
        z + far * Math.sin(turn),
      ] as const;
      const seen = (up: number, side: number) => {
        const way = [
          at[0] - side * radius * Math.sin(turn) - x,
          at[1] + up * radius - y,
          at[2] + side * radius * Math.cos(turn) - z,
        ] as const;
        // As far as the near side of it.
        const reach = Math.hypot(...way) - radius;
        return reach <= 0 || !physics.raycast([x, y, z], [...way], reach, ['terrain']);
      };
      const shows = [
        [1, 0],
        [0, 0],
        [0, 1],
        [0, -1],
        [0.7, 0.7],
        [0.7, -0.7],
        [-1, 0],
      ].some(([up = 0, side = 0]) => seen(up, side));
      if (!shows) behind++;
      if (!land.hides(...at, radius)) continue;
      hidden++;
      expect(shows, `${String(radius)} m at ${at.join()} from ${[x, y, z].join()}`).toBe(false);
    }
  }
  expect(hidden).toBeGreaterThan(behind * 0.4);
}, 30_000);

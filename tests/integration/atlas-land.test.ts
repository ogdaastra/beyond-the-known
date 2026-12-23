import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PhysicsService } from '../../src/contracts';
import { Atlas, type Pilot, type WalkerTraits } from '../../src/expedition/atlas';
import type { Terrain } from '../../src/expedition/strider';
import { createRapierPhysics } from '../../src/physics';
import { CHUNK_SIZE } from '../../src/world/chunk-grid';
import { readTile } from '../../src/world/terrain/decode';
import { Ground } from '../../src/world/terrain/ground';

const traits: WalkerTraits = { depth: 340, speed: 3.4, drain: 0.32, noise: 1, wear: 1, grip: 1 };
const on = { powered: true, sound: true };

/** The ground as it is around the landing and the bay below it. The sea lies at 0. */
let physics: PhysicsService;
let land: Terrain;
beforeAll(async () => {
  physics = await createRapierPhysics();
  const ground = new Ground();
  const tiles = join(import.meta.dirname, '../../public/streamed');
  for (const file of readdirSync(tiles)) {
    const name = /^land_([ew])(\d+)_([ns])(\d+)\.bin$/.exec(file);
    if (!name) continue;
    const x = Number(name[2]) * (name[1] === 'w' ? -1 : 1);
    const z = Number(name[4]) * (name[3] === 'n' ? -1 : 1);
    if (Math.max(Math.abs(x), Math.abs(z)) > 2) continue;
    const tile = await readTile(gunzipSync(readFileSync(join(tiles, file))), false);
    ground.add(x, z, tile);
    if (!tile.solid) continue;
    physics.addCollider({
      group: 'terrain',
      position: [x * CHUNK_SIZE, 0, z * CHUNK_SIZE],
      shape: { kind: 'trimesh', vertices: tile.positions, indices: tile.solid },
    });
  }
  land = {
    ray: (from, way, metres) => physics.raycast(from, way, metres, ['terrain']),
    footing: (x, y, z) => ground.groundAt(x, z, y + 0.5) ?? { kind: 'rock', damp: 0 },
    water: (_x, y) => Math.max(0, -y),
    charted: (x, z) => ground.heightAt(x, z) !== null,
  };
}, 60_000);

const ahead: Omit<Pilot, 'yaw'> = {
  ...{ forward: 1, right: 0, rise: false, drop: false, fast: false, quiet: false },
  ...{ pitch: 0, work: null, grasp: null },
};

/** Walks to a place, looking at it all the way. Returns the seconds it took, or null. */
function walk(suit: Atlas, x: number, z: number, seconds: number, fast = false): number | null {
  const held = new Vector3();
  for (let i = 0; i < seconds * 60; i++) {
    const [dx, dz] = [x - suit.position.x, z - suit.position.z];
    if (Math.hypot(dx, dz) < 3) return i / 60;
    const [first] = suit.legs;
    const planted = first.down;
    held.copy(first.at);
    suit.step(1 / 60, { ...ahead, fast, yaw: Math.atan2(-dx, -dz) }, traits, on);
    if (![...suit.hip, ...suit.turn].every(Number.isFinite)) throw new Error('Not a number');
    if (planted && first.down && !suit.footfalls.length && held.distanceTo(first.at) > 1e-6)
      throw new Error('A planted foot slid');
    expect(suit.harm).toBe(0);
  }
  return null;
}
function landed(): Atlas {
  const suit = new Atlas(land);
  const pose = Atlas.rest(land, 16, 14, 80, 0);
  if (!pose) throw new Error('No room at the landing');
  suit.place(pose);
  for (let i = 0; i < 180; i++) suit.step(1 / 60, { ...ahead, forward: 0, yaw: 0 }, traits, on);
  return suit;
}

describe('the Atlas on the real land', () => {
  it('kneels at the landing, stands up and walks about there', () => {
    const suit = landed();
    expect(suit.position.y).toBeGreaterThan(6);
    for (const [x, z] of [
      [30, 90],
      [10, 100],
      [16, 80],
    ] as const)
      expect(walk(suit, x, z, 40)).not.toBeNull();
  });

  it('walks down into the bay, along its floor and out again', () => {
    const suit = landed();
    expect(walk(suit, -30, -60, 120)).not.toBeNull();
    const { x, y, z } = suit.position;
    expect(land.water(x, y, z)).toBeGreaterThan(4);
    expect(suit.legs.some(({ down }) => down)).toBe(true);
    expect(walk(suit, 16, 80, 180, true)).not.toBeNull();
    expect(suit.position.y).toBeGreaterThan(6);
  });
});

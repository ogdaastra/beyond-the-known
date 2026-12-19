import { expect, it } from 'vitest';
import { groundHeight, meshTerrain } from '../../../src/world/terrain/mesh';
import { bake } from './basin';
import layout from '../../../public/streamed/world.json';

const tiles = layout.tiles.map(({ x, z }) => ({
  x,
  z,
  mesh: meshTerrain(new Float32Array(bake(x, z).buffer), 'full'),
}));
function ground(x: number, z: number) {
  const tile = tiles.find((t) => t.x === Math.floor(x / 128) && t.z === Math.floor(z / 128));
  if (!tile) throw new RangeError('Outside terrain');
  return groundHeight(tile.mesh, x - tile.x * 128, z - tile.z * 128);
}

type Site = [number, number];
function clear([x, z]: Site, [u, v]: Site, targetY = ground(u, v) + 0.25) {
  const eye = ground(x, z) + 1.55;
  const steps = Math.ceil(Math.hypot(u - x, v - z) * 4);
  let clearance = Infinity;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const a = x + t * (u - x),
      b = z + t * (v - z);
    // Distant silhouettes use provisional tips. Only test the authored foreground.
    if (Math.max(Math.abs(a), Math.abs(b)) >= 128) break;
    clearance = Math.min(clearance, eye + t * (targetY - eye) - ground(a, b));
  }
  expect(clearance, `${x},${z} to ${u},${v}`).toBeGreaterThan(0.1);
}

it('keeps the five standing views open across the full collision mesh', () => {
  const pad: Site = [16, 80],
    bend: Site = [8, 48],
    rim: Site = [64, 64],
    east: Site = [32, -24],
    north: Site = [-26, -56],
    deep: Site = [-48, -32];
  clear(pad, [24, 84]);
  clear(pad, bend);
  clear(pad, [-20, -32], 0);
  clear(bend, [-8, 28]);
  clear(bend, [-20, 12]);
  clear(bend, east);
  clear(rim, deep);
  clear(rim, [-86, -300], 60);
  clear(rim, [340, -50], 60);
  clear(rim, [-300, 64], 16);
  clear(east, deep);
  clear(east, north);
  clear(north, [-22, -52]);
  clear(north, bend);
  clear(north, deep);
});

it('frames both branches from spawn and preserves clearance on the submerged approach', () => {
  clear([16, 80], [32, -24], 15);
  clear([16, 80], [-46, -14], 0);
  clear([16, 80], [-64, -18]);
  clear([8, 48], [0, 12]);
  clear([32, -24], [-46, -14]);
  clear([-46, -14], [-68, -44], -17);
});

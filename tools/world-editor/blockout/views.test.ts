import { DoubleSide, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { basinStones } from '../../../src/world/basin-sites';
import { stoneBatch } from '../../../src/world/stone';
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

it('seats the rock pivots and keeps the main walking and dive lanes clear', () => {
  for (const [[x, y, z]] of basinStones) expect(ground(x, z)).toBeCloseTo(y, 2);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const { mesh } = stoneBatch(basinStones, material, true);
  const ray = new Raycaster();
  const check = (from: Vector3, to: Vector3) => {
    ray.far = from.distanceTo(to);
    ray.set(from, to.clone().sub(from).normalize());
    expect(ray.intersectObject(mesh), from.toArray().join(',')).toHaveLength(0);
  };
  const pad = new Vector3(16, 9.55, 80);
  check(pad, new Vector3(8, 6.25, 48));
  check(pad, new Vector3(-46, 0, -14));
  check(pad, new Vector3(32, 15, -24));
  for (const [x, z] of [
    [-46, -14],
    [-50, -22],
    [-68, -44],
  ] as const)
    check(new Vector3(x, ground(x, z), z), new Vector3(x, 1, z));
  // Test the centre of the descent and both shoulders of the swimming lane.
  for (const offset of [-1, 0, 1]) {
    const side = new Vector3(0.8 * offset, 0, -0.6 * offset);
    const start = new Vector3(-46, -8.45, -14).add(side);
    const end = new Vector3(-68, -17, -44).add(side);
    check(start, end);
    for (let step = 0; step <= 150; step++) {
      const { x, y, z } = start.clone().lerp(end, step / 150);
      expect(y - ground(x, z), `${x},${z}`).toBeGreaterThan(0.65);
    }
  }
  for (const side of [-0.5, 0, 0.5]) {
    check(new Vector3(16 + side, 8.4, 80), new Vector3(8 + side, 6.4, 48));
    check(new Vector3(8 + side, 6.4, 48), new Vector3(-8 + side, 3.525, 28));
    check(new Vector3(26 + side, 8.4, 72), new Vector3(26 + side, 8.4, 70));
  }
  // The first descent from the beach used to run straight into a rock.
  for (const offset of [-0.45, 0, 0.45]) {
    for (const y of [-3.65, -3, -2.1]) {
      check(new Vector3(-33 + offset, y, -6.7), new Vector3(-46 + offset, y, -14));
    }
    check(new Vector3(-8 + offset, 3.55, 28), new Vector3(-20 + offset, 0.6, 12));
  }
  mesh.dispose();
  mesh.geometry.dispose();
  material.dispose();
});

it('clears the entire northward sightline from each rim gap at standing height', () => {
  for (const [x, z, u, v] of [
    [16, -80, -40, -160],
    [16, -80, -8, -182],
    [16, -80, 8, -176],
    [62, -78, 8, -176],
    [62, -78, 48, -208],
  ] as const) {
    const eye = ground(x, z) + 1.55,
      tip = ground(u, v) + 0.25;
    const length = Math.hypot(u - x, v - z);
    let clearance = Infinity;
    for (let distance = 0; distance < length; distance += 0.25) {
      const t = distance / length;
      clearance = Math.min(
        clearance,
        eye + (tip - eye) * t - ground(x + (u - x) * t, z + (v - z) * t),
      );
    }
    expect(clearance, [x, z, u, v].join(',')).toBeGreaterThan(0.1);
  }
});

import { Group, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { GameServices, OwnEyes, Vec3 } from '../../src/contracts';
import { MaskEyes } from '../../src/expedition/mask-eyes';
import { dazzles } from '../../src/rendering/face-light';

const eye = new Vector3(0, -8, 0);
const ahead = new Vector3(0, 0, -1);

it('has a lamp in their eyes only when it points at them, and is near', () => {
  const lamp = (at: Vec3, way: Vec3) => dazzles(eye, ahead, at, way);
  expect(lamp([0.3, -8, -3], [0, 0, 1])).toBeGreaterThan(0.9);
  // From the side it lights up the sea and not their face.
  expect(lamp([0.3, -8, -3], [1, 0, 0])).toBe(0);
  expect(lamp([0.3, -8, -3], [0, 0, -1])).toBe(0);
  expect(lamp([0, -8, -14], [0, 0, 1])).toBe(0);
  // It shines on the back of their head.
  expect(lamp([0, -8, 3], [0, 0, -1])).toBe(0);
});

/** Somebody at `at` with their mask on, and how much of their eyes there is to be seen after a while. */
function dive(at: Vec3, daylight: number, sun: Vec3, wall = false, up = 0) {
  const lens = new Mesh();
  new Group().add(lens);
  const camera = new PerspectiveCamera();
  camera.position.fromArray(at);
  camera.rotation.x = up;
  camera.updateMatrixWorld();
  const eyes = new MaskEyes(
    () => ({ mesh: lens, worn: 1 }),
    () => 0,
  );
  eyes.init({
    render: { camera, setOwnEyes: () => undefined },
    clock: { paused: false },
    sky: { daylight, sun, cloud: 0 },
    world: { sampleWater: () => ({ depth: Math.max(0, -at[1]) }) },
    physics: { raycast: () => (wall ? {} : null) },
  } as unknown as GameServices);
  const own = eyes as unknown as { strength: number; eyes: OwnEyes };
  return (level: number, from: Vec3 = [0, at[1], -3]) => {
    for (let i = 0; i < 20; i++) {
      own.eyes.light.level = level;
      own.eyes.light.from.fromArray(from);
      eyes.update(0.05);
    }
    return own.strength;
  };
}
const low: Vec3 = [0, 0.3, -0.954];

it('shows nothing in the dark until a lamp shines into them', () => {
  const night = dive([0, -8, 0], 0, [0, -1, 0]);
  expect(night(0)).toBe(0);
  expect(night(1)).toBeGreaterThan(0.9);
  expect(night(0)).toBeLessThan(0.2);
});

it('shows nothing of a light behind a wall', () => {
  expect(dive([0, -8, 0], 0, [0, -1, 0], true)(1)).toBe(0);
});

it('shows them when they look into the sun, less the deeper they are', () => {
  const air = dive([0, 0, 0], 1, low, false, 0.3)(0);
  // From under water it stands higher.
  const [sea, deep] = [-1, -30].map((y) => dive([0, y, 0], 1, low, false, 0.75)(0));
  expect(air).toBeGreaterThan(0.5);
  expect(sea).toBeGreaterThan(0.5);
  expect(sea).toBeLessThan(air);
  expect(deep).toBeLessThan(0.02);
  expect(dive([0, 0, 0], 1, [0, 0.3, 0.954])(0)).toBe(0);
});

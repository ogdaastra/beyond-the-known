import { expect, it } from 'vitest';
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { createSweep } from './sweep';

const FRAME = 1 / 60;
const up = new Vector3(0, 1, 0);
const eye = () => new PerspectiveCamera(70, 16 / 9, 0.1, 100);

/** Turn to the left for a third of a second, and say how far the middle of the picture came. */
function came(speed: number, frame = FRAME, hull?: Quaternion): number | null {
  const camera = eye();
  const sweep = createSweep();
  for (let time = 0; time < 1 / 3; time += frame) {
    camera.rotation.y = speed * time;
    hull?.copy(camera.quaternion);
    sweep.follow(camera, hull ?? null, frame);
  }
  const trail = sweep.trail(camera);
  if (!trail) return null;
  const { x, y, z } = new Vector3(0.5, 0.5, 1).applyMatrix3(trail);
  expect(y / z).toBeCloseTo(0.5);
  return x / z - 0.5;
}

it('smears the way the picture goes, by a quarter of a frame at 60 a second', () => {
  const camera = eye();
  const from = new Vector3(0, 0, -1).applyAxisAngle(up, -1 / 240).project(camera).x / 2;
  // To the left of them everything goes to the right, so it was further left before.
  expect(came(1)).toBeCloseTo(-Math.abs(from), 4);
  expect(came(-1)).toBeCloseTo(Math.abs(from), 4);
});

it('is as long on a slow computer as on a fast one, and never long', () => {
  expect(came(2, 1 / 20)).toBeCloseTo(came(2, 1 / 90) ?? 0, 4);
  expect(came(60)).toBeCloseTo(came(20) ?? 0, 6);
  expect(Math.abs(came(60) ?? 1)).toBeLessThan(0.006);
});

it('has nothing to show for a still head, or in a cabin that turns with them', () => {
  expect(came(0)).toBeNull();
  expect(came(0.02)).toBeNull();
  expect(came(2, FRAME, new Quaternion())).toBeNull();
});

it('forgets the view from before it was switched off', () => {
  const camera = eye();
  const sweep = createSweep();
  sweep.follow(camera, null, FRAME);
  sweep.stop();
  camera.rotation.y = 2;
  sweep.follow(camera, null, FRAME);
  expect(sweep.trail(camera)).toBeNull();
});

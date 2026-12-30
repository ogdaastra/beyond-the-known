import { PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Cradle } from './cradle';

const DT = 1 / 60;

it('lifts something out of a bowl into both hands, and puts it back', () => {
  const camera = new PerspectiveCamera();
  camera.position.set(0, 1.6, 0);
  camera.rotation.order = 'YXZ';
  let now = 0;
  const cradle = new Cradle({
    ...{ camera: () => camera, elapsed: () => now, still: () => false },
    turn: (_yaw, pitch) => {
      camera.rotation.x += pitch;
      camera.updateMatrixWorld();
    },
  });
  const step = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) {
      now += DT;
      cradle.step(DT);
      cradle.pose(DT, (point, out) => camera.worldToLocal(out.copy(point)));
    }
  };
  step(0.1);
  expect(cradle.rests).toBeNull();
  cradle.take([0.2, 0.8, -0.8], [0.14, 0.18]);
  expect(cradle.on).toBe(true);
  step(2);
  // In front of their eyes, where they look, with a hand on each side of it.
  const at = camera.worldToLocal(new Vector3(...cradle.at));
  expect(-at.z).toBeGreaterThan(0.35);
  expect(at.length()).toBeLessThan(0.6);
  expect(Math.abs(at.x)).toBeLessThan(0.01);
  expect(camera.rotation.x).toBeCloseTo(-0.62, 1);
  for (const { amount, landed } of cradle.grasps) expect([amount, landed]).toEqual([1, true]);
  expect(cradle.touches).toBe(2);
  expect(cradle.among.visible).toBe(true);

  cradle.leave();
  step(1.2);
  expect(cradle.amount).toBe(0);
  expect(cradle.rests).toBeNull();
  expect(cradle.among.visible).toBe(false);
  expect(cradle.at[1]).toBeCloseTo(0.8, 1);
  cradle.dispose();
});

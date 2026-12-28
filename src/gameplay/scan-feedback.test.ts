import { Mesh, PerspectiveCamera, Scene, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { ScanFeedback } from './scan-feedback';

it('fills whole segments, follows the view and releases owned geometry', () => {
  const scene = new Scene(),
    camera = new PerspectiveCamera(70, 16 / 9, 0.1, 500);
  const scanner = { progress: 0 };
  let wet = false;
  const display = new ScanFeedback(scanner, () => wet);
  display.init({
    render: {
      camera,
      add: (object, layer) => {
        // What only the player sees leaves nothing in the eyes of the explorer.
        expect(layer).toBe('signs');
        scene.add(object);
      },
      remove: (object) => scene.remove(object),
    },
  });
  const root = scene.getObjectByName(display.id);
  const fill = scene.getObjectByName('scan-progress');
  if (!root || !(fill instanceof Mesh)) throw new Error('Missing readout');
  const geometry = (fill as Mesh).geometry;
  const dispose = vi.fn();
  geometry.addEventListener('dispose', dispose);
  expect(root.visible).toBe(false);
  camera.position.set(15, 6, 18);
  camera.rotation.set(-1, 1, 0, 'YXZ');
  camera.updateMatrixWorld();
  scanner.progress = 0.5;
  display.update();
  expect(root.visible).toBe(true);
  expect(geometry.drawRange.count).toBe(32 * 6);
  const view = root.getWorldPosition(new Vector3()).project(camera);
  expect(view.x).toBeCloseTo(0);
  expect(view.y).toBeCloseTo(0.095);
  const dryScale = root.scale.x;
  wet = true;
  display.update();
  expect(root.scale.x).toBeGreaterThan(dryScale);
  scanner.progress = 1;
  display.update();
  expect(geometry.drawRange.count).toBe(64 * 6);
  scanner.progress = 0;
  display.update();
  expect(root.visible).toBe(false);
  display.dispose();
  display.dispose();
  expect(dispose).toHaveBeenCalledOnce();
  expect(scene.children).toHaveLength(0);
});

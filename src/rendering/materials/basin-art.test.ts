import { Scene, Mesh, Group, type Object3D } from 'three';
import { expect, it, vi } from 'vitest';
import { TypedEventBus } from '../../core/event-bus';
import { attachBasinArt } from './basin-art';

it('ignores stale tile loads and removes clones before releasing the last lease', async () => {
  const bus = new TypedEventBus();
  const scene = new Scene();
  const source = new Group();
  const far = new Mesh();
  far.name = 'landing-1';
  source.add(far);
  const release = vi.fn();
  const loadModel = vi.fn(() => Promise.resolve({ asset: { scene: source }, release }));
  const art = attachBasinArt(
    bus,
    {
      add: (obj: Object3D) => scene.add(obj),
      remove: (obj: Object3D) => scene.remove(obj),
      assets: { loadModel, loadTexture: vi.fn() },
    },
    [{ id: 'basin_site_01', position: [-1, 3, 2], yawDegrees: 90 }],
    [[{ form: 'cup', foot: [-2, 0, 0], yaw: 0, height: 0.3 }]],
    128,
  );
  const chunk = '-1,0';
  bus.emit('world:chunk-loaded', { chunk, lod: 'full' });
  bus.emit('world:chunk-loaded', { chunk, lod: 'low' });
  await Promise.resolve();
  expect(release).toHaveBeenCalledTimes(1);
  const mesh = scene.getObjectByName('basin_site_01');
  expect(mesh).toBeInstanceOf(Mesh);
  expect(mesh?.position.toArray()).toEqual([-1, 3, 2]);
  expect(mesh?.rotation.y).toBeCloseTo(Math.PI / 2);
  expect(far.parent).toBe(source);
  expect(scene.getObjectByName('coastal-cup')).toBeDefined();
  bus.emit('world:chunk-unloaded', { chunk });
  expect(scene.children).toHaveLength(0);
  art.dispose();
  bus.emit('world:chunk-loaded', { chunk, lod: 'full' });
  expect(loadModel).toHaveBeenCalledTimes(2);
  expect(release).toHaveBeenCalledTimes(2);
});

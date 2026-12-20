import { ClampToEdgeWrapping, MeshLambertMaterial, RepeatWrapping, Scene, Texture } from 'three';
import { expect, it, vi } from 'vitest';
import { TypedEventBus } from '../../core/event-bus';
import { createCoastFinishes } from './coast';

function fixture() {
  const scene = new Scene();
  const bus = new TypedEventBus();
  const original = new Texture();
  const release = vi.fn();
  const loadTexture = vi.fn(() => Promise.resolve({ asset: original, release }));
  const coast = createCoastFinishes(bus, {
    assets: { loadTexture, loadModel: vi.fn() },
    add: (object) => scene.add(object),
    remove: (object) => scene.remove(object),
  });
  return { scene, bus, original, release, loadTexture, coast };
}

it('shares the sampler between tiles, skips evicted surfaces and hides clouds on immersion', async () => {
  const { scene, bus, original, release, loadTexture, coast } = fixture();
  const a = new MeshLambertMaterial(),
    b = a.clone(),
    gone = a.clone();
  coast.finish(a, 'grain');
  coast.finish(gone, 'rock');
  gone.dispose();
  bus.emit('player:medium-changed', { medium: 'water', depth: 1 });
  await Promise.resolve();
  coast.finish(b, 'grain');
  expect(loadTexture).toHaveBeenCalledTimes(5);
  expect(a.map).toBe(b.map);
  expect(a.map?.wrapS).toBe(RepeatWrapping);
  expect(original.wrapS).toBe(ClampToEdgeWrapping);
  expect(gone.map).toBeNull();
  const clouds = scene.getObjectByName('coast-cloud');
  expect(clouds?.visible).toBe(false);
  bus.emit('player:medium-changed', { medium: 'air', depth: 0 });
  expect(clouds?.visible).toBe(true);
  const dispose = vi.fn();
  a.map?.addEventListener('dispose', dispose);
  a.dispose();
  expect(dispose).not.toHaveBeenCalled();
  coast.dispose();
  coast.dispose();
  expect(scene.children).toHaveLength(0);
  expect(dispose).toHaveBeenCalledOnce();
  expect(b.map).toBeNull();
  expect(release).toHaveBeenCalledTimes(5);
});

it('returns all late leases even when the world fails during boot', async () => {
  const { scene, release, coast } = fixture();
  coast.dispose();
  await Promise.resolve();
  expect(scene.children).toHaveLength(0);
  expect(release).toHaveBeenCalledTimes(5);
});

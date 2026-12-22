import { ClampToEdgeWrapping, MeshLambertMaterial, RepeatWrapping, Texture } from 'three';
import { expect, it, vi } from 'vitest';
import { createCoastFinishes } from './coast';

function fixture() {
  const original = new Texture();
  const release = vi.fn();
  const loadTexture = vi.fn(() => Promise.resolve({ asset: original, release }));
  const coast = createCoastFinishes({ assets: { loadTexture, loadModel: vi.fn() } });
  return { original, release, loadTexture, coast };
}

it('shares the sampler between tiles and skips evicted surfaces', async () => {
  const { original, release, loadTexture, coast } = fixture();
  const a = new MeshLambertMaterial(),
    b = a.clone(),
    gone = a.clone();
  coast.finish(a, 'grain');
  coast.finish(gone, 'rock');
  gone.dispose();
  await Promise.resolve();
  coast.finish(b, 'grain');
  expect(loadTexture).toHaveBeenCalledTimes(5);
  expect(a.map).toBe(b.map);
  expect(a.map?.wrapS).toBe(RepeatWrapping);
  expect(original.wrapS).toBe(ClampToEdgeWrapping);
  expect(gone.map).toBeNull();
  const dispose = vi.fn();
  a.map?.addEventListener('dispose', dispose);
  a.dispose();
  expect(dispose).not.toHaveBeenCalled();
  coast.dispose();
  coast.dispose();
  expect(dispose).toHaveBeenCalledOnce();
  expect(b.map).toBeNull();
  expect(release).toHaveBeenCalledTimes(5);
});

it('returns all late leases even when the world fails during boot', async () => {
  const { release, coast } = fixture();
  coast.dispose();
  await Promise.resolve();
  expect(release).toHaveBeenCalledTimes(5);
});

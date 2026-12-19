import { Box3, CompressedTexture, Mesh, type WebGLRenderer } from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { afterEach, expect, it, vi } from 'vitest';
import doorway from '../../assets/models/modular/doorway-lod0.glb?url&inline';
import { createAssetLoader } from './asset-loader';

const renderer = { extensions: { has: () => false } } as unknown as WebGLRenderer;
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('shares a meshopt GLB until the last placement releases it', async () => {
  vi.stubGlobal('ProgressEvent', Event);
  const loader = createAssetLoader(renderer);
  const [a, b] = await Promise.all([loader.loadModel(doorway), loader.loadModel(doorway)]);
  expect(a.asset).toBe(b.asset);
  const bounds = new Box3().setFromObject(a.asset.scene);
  expect(bounds.min.toArray()).toEqual([-1.5, 0, -0.5]);
  expect(bounds.max.toArray()).toEqual([1.5, 3.5, 0.5]);
  const mesh = a.asset.scene.getObjectByName('doorway-lod0');
  if (!(mesh instanceof Mesh)) throw new Error('Missing doorway');
  const dispose = vi.spyOn((mesh as Mesh).geometry, 'dispose');
  a.release();
  a.release();
  expect(dispose).not.toHaveBeenCalled();
  b.release();
  expect(dispose).toHaveBeenCalledOnce();
  expect((await loader.loadModel(doorway)).asset).not.toBe(a.asset);
  await loader.dispose();
  expect(dispose).toHaveBeenCalledOnce();
});

it('evicts a failed KTX2 request and drains outstanding work once on shutdown', async () => {
  const texture = new CompressedTexture([], 1, 1);
  const release = vi.spyOn(texture, 'dispose');
  const load = vi
    .spyOn(KTX2Loader.prototype, 'loadAsync')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(texture);
  const close = vi.spyOn(KTX2Loader.prototype, 'dispose');
  const loader = createAssetLoader(renderer);
  await expect(loader.loadTexture('rock.ktx2')).rejects.toThrow('offline');
  const a = loader.loadTexture('rock.ktx2');
  const b = loader.loadTexture('rock.ktx2');
  const end = loader.dispose();
  await expect(a).rejects.toThrow('disposed');
  await expect(b).rejects.toThrow('disposed');
  await end;
  await loader.dispose();
  expect(load).toHaveBeenCalledTimes(2);
  expect(close).toHaveBeenCalledOnce();
  expect(release).toHaveBeenCalledOnce();
  await expect(loader.loadTexture('other.ktx2')).rejects.toThrow('disposed');
});

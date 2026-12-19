import { Object3D, Texture, type WebGLRenderer } from 'three';
import { expect, it, vi } from 'vitest';
import { createRenderAssets } from './render-assets';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function setup() {
  const dispose = vi.fn();
  const renderer = { dispose } as unknown as WebGLRenderer;
  const scene = new Object3D();
  const model = { scene, animations: [] };
  const texture = new Texture();
  const loader = {
    loadModel: vi.fn(() => Promise.resolve({ asset: model, release: vi.fn() })),
    loadTexture: vi.fn(() => Promise.resolve({ asset: texture, release: vi.fn() })),
    dispose: vi.fn(async () => {}),
  };
  const start = vi.fn(() => Promise.resolve(loader));
  return { ...createRenderAssets(renderer, start), loader, start, scene, texture, webgl: dispose };
}

it('never opens unused decoders and closes WebGL once', () => {
  const r = setup();
  r.dispose();
  r.dispose();
  expect(r.start).not.toHaveBeenCalled();
  expect(r.webgl).toHaveBeenCalledOnce();
});

it('shares first use across asset kinds, exposing only the default scene', async () => {
  const r = setup();
  const [a, b, t] = await Promise.all([
    r.assets.loadModel('a'),
    r.assets.loadModel('a'),
    r.assets.loadTexture('b'),
  ]);
  expect(r.start).toHaveBeenCalledOnce();
  expect(a.asset.scene).toBe(b.asset.scene);
  expect(Object.keys(a.asset)).toEqual(['scene']);
  expect(t.asset).toBe(r.texture);
  a.release();
  expect(a.release === b.release).toBe(false);
  b.release();
  t.release();
  r.dispose();
});

it('rejects all waiters and retries failed initialisation', async () => {
  const r = setup();
  r.start.mockRejectedValueOnce(new Error('offline'));
  const results = await Promise.allSettled([r.assets.loadModel('a'), r.assets.loadTexture('b')]);
  expect(results.map((v) => v.status)).toEqual(['rejected', 'rejected']);
  expect((await r.assets.loadModel('a')).asset.scene).toBe(r.scene);
  expect(r.start).toHaveBeenCalledTimes(2);
  r.dispose();
});

it('closes admission during import and drains before WebGL disposal', async () => {
  const r = setup();
  const opening = deferred<typeof r.loader>();
  const closing = deferred<undefined>();
  r.start.mockReturnValueOnce(opening.promise);
  r.loader.dispose.mockReturnValueOnce(closing.promise);
  const model = r.assets.loadModel('a');
  r.dispose();
  await expect(r.assets.loadTexture('b')).rejects.toThrow('disposed');
  opening.resolve(r.loader);
  await expect(model).rejects.toThrow('disposed');
  expect(r.loader.loadModel).not.toHaveBeenCalled();
  expect(r.loader.dispose).toHaveBeenCalledOnce();
  expect(r.webgl).not.toHaveBeenCalled();
  closing.resolve(undefined);
  await vi.waitFor(() => {
    expect(r.webgl).toHaveBeenCalledOnce();
  });
});

it('rejects a late lease when shutdown starts during decode', async () => {
  const r = setup();
  const decoding = deferred<Awaited<ReturnType<typeof r.loader.loadTexture>>>();
  r.loader.loadTexture.mockReturnValueOnce(decoding.promise);
  const texture = r.assets.loadTexture('a');
  await vi.waitFor(() => {
    expect(r.loader.loadTexture).toHaveBeenCalledOnce();
  });
  r.dispose();
  const release = vi.fn();
  decoding.resolve({ asset: r.texture, release });
  await expect(texture).rejects.toThrow('disposed');
  expect(release).toHaveBeenCalledOnce();
});

import { expect, it, vi } from 'vitest';
import { DataUtils, Texture } from 'three';
import { bindBasinSky, createSkyStudy } from './basin-sky';

it('keeps above-white radiance and a continuous 2:1 panorama', () => {
  const texture = createSkyStudy();
  expect(texture.image.width).toBe(2 * texture.image.height);
  const pixels = texture.image.data as Uint16Array;
  expect(DataUtils.fromHalfFloat(Math.max(...pixels))).toBeGreaterThan(1);
  texture.dispose();
});

it.each([true, false])(
  'releases a sky exactly once, even on early teardown (%s)',
  async (early) => {
    const bind = vi.fn();
    const release = vi.fn();
    const asset = new Texture();
    const assets = {
      loadModel: vi.fn(),
      loadTexture: vi.fn().mockResolvedValue({ asset, release }),
    };
    const close = bindBasinSky(assets, bind, 'sky.ktx2');
    if (early) close();
    await Promise.resolve();
    if (!early) expect(bind).toHaveBeenCalledWith(asset);
    else expect(bind).not.toHaveBeenCalledWith(asset);
    close();
    close();
    expect(bind).toHaveBeenLastCalledWith(null);
    expect(release).toHaveBeenCalledOnce();
  },
);

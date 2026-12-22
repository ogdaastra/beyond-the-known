import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  RepeatWrapping,
  RGBAFormat,
  type Texture,
} from 'three';
import type { AssetLease, RenderAssets } from '../contracts';

// The sky texture is optional. Vite resolves the hashed URL relative to the build base.
const skies = import.meta.glob<string>('../../assets/textures/basin-sky.ktx2', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** Low-frequency HDR sky fill. The sky texture is the only cloud layer. */
export function createSkyStudy() {
  const width = 64,
    height = 32;
  const data = new Uint16Array(width * height * 4);
  for (let x = 0; x < width; x++) {
    const a = ((x + 0.5) / width - 0.5) * Math.PI * 2;
    const azimuth = Math.cos(a) * 0.433 - Math.sin(a) * 0.902;
    for (let y = 0; y < height; y++) {
      const elevation = (0.5 - (y + 0.5) / height) * Math.PI;
      const glow =
        Math.max(0, azimuth * Math.cos(elevation) * 0.98 + Math.sin(elevation) * 0.2) ** 12;
      const i = (y * width + x) * 4;
      data[i] = DataUtils.toHalfFloat(0.13 + 1.45 * glow);
      data[i + 1] = DataUtils.toHalfFloat(0.16 + 0.68 * glow);
      data[i + 2] = DataUtils.toHalfFloat(0.26 + 0.32 * glow);
      data[i + 3] = DataUtils.toHalfFloat(1);
    }
  }
  const texture = new DataTexture(data, width, height, RGBAFormat, HalfFloatType);
  texture.colorSpace = LinearSRGBColorSpace;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.wrapS = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

/** Keep the gradient available during load and on failure, including late shutdown. */
export function bindBasinSky(
  assets: RenderAssets,
  bind: (sky: Texture | null) => void,
  url = Object.values(skies)[0],
) {
  let closed = false;
  let lease: AssetLease<Texture> | undefined;
  if (url) {
    void assets.loadTexture(url).then(
      (result) => {
        if (closed) {
          result.release();
          return;
        }
        lease = result;
        // Raw half-float KTX2 loads as nearest/clamped. Interpolate the
        // low-frequency light and cross the longitude seam like the study.
        result.asset.magFilter = result.asset.minFilter = LinearFilter;
        result.asset.wrapS = RepeatWrapping;
        bind(result.asset);
      },
      () => {
        /* Keep the gradient. */
      },
    );
  } else {
    const study = createSkyStudy();
    lease = {
      asset: study,
      release() {
        study.dispose();
      },
    };
    bind(study);
  }
  return () => {
    if (closed) return;
    closed = true;
    bind(null);
    lease?.release();
  };
}

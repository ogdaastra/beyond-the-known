import type { WebGLRenderer } from 'three';
import type { AssetLease, RenderAssets } from '../contracts';

type Loader = RenderAssets & { dispose(): Promise<void> };

async function open(renderer: WebGLRenderer): Promise<Loader> {
  const { createAssetLoader } = await import('./asset-loader');
  return createAssetLoader(renderer);
}

/** One lazy decoder set per WebGL context. Keep its lifetime private to the renderer. */
export function createRenderAssets(renderer: WebGLRenderer, start = open) {
  let pending: Promise<Loader> | undefined;
  let closed = false;
  function checkOpen() {
    if (closed) throw new Error('Render assets disposed');
  }
  async function acquire<T>(request: (loader: Loader) => Promise<AssetLease<T>>) {
    checkOpen();
    const loader = await (pending ??= start(renderer).catch((error: unknown) => {
      pending = undefined;
      throw error;
    }));
    checkOpen();
    const lease = await request(loader);
    // Shutdown may have won the race between decode and this continuation.
    if (closed) {
      lease.release();
      throw new Error('Render assets disposed');
    }
    return lease;
  }
  const assets: RenderAssets = {
    async loadModel(url) {
      const lease = await acquire((loader) => loader.loadModel(url));
      checkOpen();
      return {
        asset: { scene: lease.asset.scene },
        release() {
          lease.release();
        },
      };
    },
    loadTexture: (url) => acquire((loader) => loader.loadTexture(url)),
  };
  return {
    assets,
    dispose() {
      if (closed) return;
      closed = true;
      if (!pending) {
        renderer.dispose();
        return;
      }
      // The engine's teardown is synchronous. Drain even an import still in flight.
      void pending
        .then((loader) => loader.dispose())
        .finally(() => {
          renderer.dispose();
        })
        .catch((error: unknown) => {
          console.error('Render asset shutdown failed', error);
        });
    },
  };
}

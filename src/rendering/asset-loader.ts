import { Mesh, Texture, SkinnedMesh, type Material, type WebGLRenderer } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

export interface AssetLease<T> {
  /** Shared source. Clone the scene before placing it. */
  readonly asset: T;
  release(): void;
}

function disposeModel(model: GLTF): void {
  const resources = new Set<{ dispose(): void }>();
  const images = new Set<ImageBitmap>();
  function collect(material: Material) {
    if (resources.has(material)) return;
    resources.add(material);
    for (const value of Object.values(material) as unknown[]) {
      if (!(value instanceof Texture)) continue;
      resources.add(value);
      const image: unknown = value.image;
      if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) images.add(image);
    }
  }
  for (const scene of model.scenes) {
    scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const mesh = object as Mesh;
      resources.add(mesh.geometry);
      if (Array.isArray(mesh.material)) mesh.material.forEach(collect);
      else collect(mesh.material);
      if (mesh instanceof SkinnedMesh) resources.add(mesh.skeleton);
    });
  }
  for (const item of resources) item.dispose();
  for (const image of images) image.close();
}

function cache<T>(load: (url: string) => Promise<T>, destroy: (asset: T) => void) {
  const entries = new Map<string, { pending: Promise<T>; refs: number }>();
  let closed = false;
  return {
    acquire: async (url: string): Promise<AssetLease<T>> => {
      if (closed) throw new Error('Asset loader disposed');
      let entry = entries.get(url);
      if (!entry) {
        const pending = load(url).catch((error: unknown) => {
          entries.delete(url);
          throw error;
        });
        entry = { pending, refs: 0 };
        entries.set(url, entry);
      }
      entry.refs++;
      const asset = await entry.pending;
      if (!entries.has(url)) throw new Error('Asset loader disposed');
      let released = false;
      return {
        asset,
        release() {
          if (released || closed) return;
          released = true;
          if (--entry.refs === 0) {
            entries.delete(url);
            destroy(asset);
          }
        },
      };
    },
    async close() {
      closed = true;
      const pending = Array.from(entries.values(), (entry) =>
        entry.pending.then(destroy, () => undefined),
      );
      entries.clear();
      await Promise.all(pending);
    },
  };
}

/** One loader per renderer. Three resolves its bundled Basis files relative to KTX2Loader. */
export function createAssetLoader(renderer: WebGLRenderer) {
  const ktx = new KTX2Loader().detectSupport(renderer);
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx);
  const models = cache((url) => gltf.loadAsync(url), disposeModel);
  const textures = cache(
    (url) => ktx.loadAsync(url),
    (texture) => {
      texture.dispose();
    },
  );
  let closing: Promise<void> | undefined;
  return {
    loadModel: models.acquire,
    loadTexture: textures.acquire,
    dispose(): Promise<void> {
      // Let pending transcodes finish before terminating workers.
      return (closing ??= Promise.all([models.close(), textures.close()]).then(() => {
        ktx.dispose();
      }));
    },
  };
}

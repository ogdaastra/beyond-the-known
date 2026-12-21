import { LOD, Mesh, Vector3, type BufferGeometry, type Object3D } from 'three';
import {
  QUALITY_PRESETS,
  type GameServices,
  type QualityPreset,
  type RenderService,
} from '../contracts';

const hysteresis = 0.1;

interface Level {
  readonly object: Object3D;
  /** Switch distance in metres at full drawing resolution. Start with zero. */
  readonly distance: number;
}

/**
 * One placement, with an aligned local origin across all levels. The caller owns
 * the detached clones and their leases. Three updates visibility during traversal.
 */
export function createStaticLod(
  { render, bus }: Pick<GameServices, 'render' | 'bus'>,
  levels: readonly Level[],
) {
  if (levels.length < 2 || levels[0]?.distance !== 0) {
    throw new RangeError('Expected at least two levels starting at zero');
  }
  // Validate everything before parenting the first clone.
  const seen = new Set<Object3D>();
  let previous = -1;
  for (const { object, distance } of levels) {
    if (object.parent || seen.has(object)) throw new Error('Provide distinct detached clones');
    if (!Number.isFinite(distance) || distance <= previous)
      throw new RangeError('Expected increasing finite distances');
    previous = distance;
    seen.add(object);
  }

  const root = new LOD();
  const distances = levels.map(({ object, distance }) => {
    object.visible = distance === 0;
    root.addLevel(object, distance, hysteresis);
    return distance;
  });
  function apply(preset: QualityPreset) {
    const factor = QUALITY_PRESETS[preset].resolutionScale;
    root.levels.forEach((level, i) => {
      const distance = distances[i];
      if (distance !== undefined) level.distance = distance * factor;
    });
  }
  apply(render.quality.preset);
  const off = bus.on('engine:quality-changed', ({ preset }) => {
    apply(preset);
  });
  return {
    root,
    dispose() {
      off();
      root.removeFromParent();
      root.clear();
      root.levels.length = 0;
    },
  };
}

// These placements must keep their individual mesh identity for scene
// lookups. Apply the same distance and hysteresis rules to geometry only.
// A4's adjusted skirts and unpaired shapes keep their authored geometry.
export function landmarkDetail(
  render: RenderService,
): Pick<RenderService, 'add' | 'remove' | 'assets'> {
  const assets = render.assets;
  if (!assets) return render;
  const levels = new WeakMap<BufferGeometry, { near: BufferGeometry; far: BufferGeometry }>();
  const release = new WeakMap<Object3D, () => void>();
  const centre = new Vector3();
  function attach(object: Object3D) {
    if (
      !(object instanceof Mesh) ||
      object.intersectsFrustum !== Mesh.prototype.intersectsFrustum ||
      release.has(object)
    )
      return;
    const mesh = object as Mesh;
    const source = mesh.geometry;
    const pair = levels.get(source);
    if (!pair) return;
    const original = mesh.intersectsFrustum.bind(mesh);
    mesh.intersectsFrustum = (frustum) => {
      const camera = render.camera;
      const distance =
        centre.setFromMatrixPosition(mesh.matrixWorld).distanceTo(camera.position) / camera.zoom;
      const threshold =
        112 * render.quality.resolutionScale * (mesh.geometry === pair.far ? 1 - hysteresis : 1);
      mesh.geometry = distance < threshold ? pair.near : pair.far;
      return original(frustum);
    };
    release.set(mesh, () => {
      mesh.geometry = source;
      Reflect.deleteProperty(mesh, 'intersectsFrustum');
    });
  }
  function detach(object: Object3D) {
    release.get(object)?.();
    release.delete(object);
  }
  return {
    assets: {
      loadTexture: assets.loadTexture.bind(assets),
      async loadModel(url) {
        const lease = await assets.loadModel(url);
        const scene = lease.asset.scene;
        scene.traverse((node) => {
          if (!(node instanceof Mesh) || !node.name.endsWith('-0')) return;
          const lower = scene.getObjectByName(node.name.slice(0, -1) + '1');
          if (!(lower instanceof Mesh)) return;
          const pair = { near: (node as Mesh).geometry, far: (lower as Mesh).geometry };
          levels.set(pair.near, pair);
          levels.set(pair.far, pair);
        });
        return lease;
      },
    },
    add(root, layer) {
      root.traverse(attach);
      render.add(root, layer);
    },
    remove(root) {
      root.traverse(detach);
      render.remove(root);
    },
  };
}

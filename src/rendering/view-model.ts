import {
  DirectionalLight,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  type Object3D,
  type WebGLRenderer,
} from 'three';

import type { RenderService } from '../contracts';

const FOREGROUND = 3;
function markForeground(child: Object3D) {
  child.layers.set(FOREGROUND);
}

/** A camera-local scene. The world depth buffer is disposable once the world is complete. */
export function createViewLayer() {
  const scene = new Scene();
  const roots = new Group();
  const posed = new Group();
  posed.matrixAutoUpdate = false;
  let eye: PerspectiveCamera | undefined;
  const camera = new PerspectiveCamera(58, 1, 0.01, 3);
  const fill = new HemisphereLight(0xfff4df, 0x6a7291, 1.45);
  const key = new DirectionalLight(0xffe1b2, 2.3);
  key.position.set(-2, 4, 1);
  camera.layers.enable(FOREGROUND);
  fill.layers.set(FOREGROUND);
  key.layers.set(FOREGROUND);
  scene.add(roots, fill, key);
  let fallback: { root: Object3D; dispose(): void } | undefined;
  function clearFallback() {
    if (!fallback) return;
    roots.remove(fallback.root);
    fallback.dispose();
    fallback = undefined;
  }
  return {
    scene,
    camera,
    // Transitional adapter for the registered kit only. Its current effects
    // root is posed in world space. Retain scene lookup for the debug tools
    // while excluding all its meshes and lights from the world camera.
    forKit(base: RenderService): RenderService {
      return {
        ...base,
        get quality() {
          return base.quality;
        },
        add(object, layer) {
          if (layer !== 'effects') {
            base.add(object, layer);
            return;
          }
          clearFallback();
          if (!posed.parent) {
            eye = base.camera;
            roots.add(posed);
            base.scene.add(scene);
          }
          object.traverse(markForeground);
          posed.add(object);
        },
        remove(object) {
          if (object.parent !== posed) {
            base.remove(object);
            return;
          }
          posed.remove(object);
          if (posed.children.length === 0) {
            posed.removeFromParent();
            scene.removeFromParent();
            eye = undefined;
          }
        },
      };
    },
    preview(model: { root: Object3D; dispose(): void }) {
      if (roots.children.length) {
        model.dispose();
        return;
      }
      fallback = model;
      model.root.traverse(markForeground);
      roots.add(model.root);
    },
    add(root: Object3D) {
      clearFallback();
      root.traverse(markForeground);
      roots.add(root);
    },
    remove(root: Object3D) {
      if (root.parent === roots) roots.remove(root);
    },
    resize(aspect: number) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
    draw(renderer: WebGLRenderer) {
      if (roots.children.length === 0) return;
      // The world draw just updated the inverted eye pose. Cancel it once,
      // including pitch, without altering any animated node or allocating.
      if (eye) {
        posed.matrix.copy(eye.matrixWorldInverse);
        posed.matrixWorldNeedsUpdate = true;
      }
      const clear = renderer.autoClear;
      const reset = renderer.info.autoReset;
      try {
        renderer.autoClear = false;
        renderer.info.autoReset = false;
        renderer.clearDepth();
        renderer.render(scene, camera);
      } finally {
        renderer.autoClear = clear;
        renderer.info.autoReset = reset;
      }
    },
    dispose() {
      clearFallback();
      scene.removeFromParent();
      eye = undefined;
      posed.clear();
      roots.clear();
      fill.dispose();
      key.dispose();
      scene.clear();
    },
  };
}

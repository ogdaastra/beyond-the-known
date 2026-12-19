import {
  DirectionalLight,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  type Object3D,
  type WebGLRenderer,
} from 'three';

/** A camera-local scene. The world depth buffer is disposable once the world is complete. */
export function createViewLayer() {
  const scene = new Scene();
  const roots = new Group();
  const camera = new PerspectiveCamera(58, 1, 0.01, 3);
  const fill = new HemisphereLight(0xfff4df, 0x6a7291, 1.45);
  const key = new DirectionalLight(0xffe1b2, 2.3);
  key.position.set(-2, 4, 1);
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
    preview(model: { root: Object3D; dispose(): void }) {
      if (roots.children.length) {
        model.dispose();
        return;
      }
      fallback = model;
      roots.add(model.root);
    },
    add(root: Object3D) {
      clearFallback();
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
      roots.clear();
      fill.dispose();
      key.dispose();
      scene.clear();
    },
  };
}

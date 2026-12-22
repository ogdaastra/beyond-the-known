import {
  DirectionalLight,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  type Object3D,
  type WebGLRenderer,
} from 'three';

const FOREGROUND = 3;
const TOOL_FOV = 58;
function markForeground(child: Object3D) {
  child.layers.set(FOREGROUND);
}

/** A camera-local scene. The world depth buffer is disposable once the world is complete. */
export function createViewLayer() {
  const scene = new Scene();
  const roots = new Group();
  const camera = new PerspectiveCamera(TOOL_FOV, 1, 0.01, 3);
  let cockpit = false;
  const fill = new HemisphereLight(0xfff4df, 0x6a7291, 1.45);
  const key = new DirectionalLight(0xffe1b2, 2.3);
  key.position.set(-2, 4, 1);
  camera.layers.enable(FOREGROUND);
  fill.layers.set(FOREGROUND);
  key.layers.set(FOREGROUND);
  scene.add(roots, fill, key);
  return {
    scene,
    camera,
    add(root: Object3D) {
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
    /** A cockpit surrounds the camera, so it has to turn and scale exactly as the world does. */
    setCockpit(on: boolean) {
      cockpit = on;
      camera.near = on ? 0.05 : 0.01;
      camera.far = on ? 9 : 3;
      camera.fov = TOOL_FOV;
      camera.updateProjectionMatrix();
    },
    draw(renderer: WebGLRenderer, worldFov = TOOL_FOV) {
      if (roots.children.length === 0) return;
      if (cockpit && camera.fov !== worldFov) {
        camera.fov = worldFov;
        camera.updateProjectionMatrix();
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
      roots.clear();
      fill.dispose();
      key.dispose();
      scene.clear();
    },
  };
}

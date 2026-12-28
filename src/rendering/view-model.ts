import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  PerspectiveCamera,
  Scene,
  type Object3D,
  type Vector3,
  type WebGLRenderer,
} from 'three';
import type { HeldLight } from '../contracts';

const FOREGROUND = 3;
/** The mask and all that is nearer to the eyes than that. What is drawn this late belongs to it. */
const GLASS = 4;
const FIRST_GLASS = 38;
const TOOL_FOV = 58;
const hue = new Color();
const FILL = new Color(0xfff4df);
const KEY = new Color(0xffe1b2);
const NIGHT = new Color(0x93a6dc);
const ROOM = new Color(0xffd9a6);
function markForeground(child: Object3D) {
  child.layers.set(child.renderOrder < FIRST_GLASS ? FOREGROUND : GLASS);
}

/** What is held, what is on the eyes, or both. */
export type HeldPart = 'hands' | 'glass' | 'all';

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
  camera.layers.enable(GLASS);
  for (const lamp of [fill, key]) {
    lamp.layers.set(FOREGROUND);
    lamp.layers.enable(GLASS);
  }
  scene.add(roots, fill, key);
  const light = {
    sky: new Color(),
    ground: new Color(),
    key: new Color(),
    toward: key.position.clone().normalize(),
  } satisfies HeldLight;
  const tell = () => {
    light.sky.copy(fill.color).multiplyScalar(fill.intensity);
    light.ground.copy(fill.groundColor).multiplyScalar(fill.intensity);
    light.key.copy(key.color).multiplyScalar(key.intensity);
  };
  tell();
  return {
    light,
    scene,
    camera,
    add(root: Object3D) {
      root.traverse(markForeground);
      roots.add(root);
    },
    /** On the glass itself, in front of everything that is held. */
    addGlass(object: Object3D) {
      object.traverse(markForeground);
      scene.add(object);
    },
    /** Whether `draw` has anything to draw. */
    get filled() {
      return roots.children.length > 0;
    },
    get inCockpit() {
      return cockpit;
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
    /**
     * Light on whatever is held. `level` 1 is the open ground on a bright morning, `dark` 1 is
     * starlight, and a lit room looks the same at any hour. Far below, `deep` is the light there,
     * and `under` how much of it there is instead of the light from above.
     */
    setLight(level: number, dark: number, room: boolean, under = 0, deep?: Vector3) {
      const power = room ? 0.92 : level;
      fill.color.copy(FILL).lerp(NIGHT, room ? 0 : dark);
      key.color.copy(KEY).lerp(room ? ROOM : NIGHT, room ? 0.6 : dark);
      fill.intensity = 1.45 * power;
      key.intensity = 2.3 * power;
      if (!room && deep && under > 0) {
        const most = Math.max(deep.x, deep.y, deep.z, 1e-3);
        hue.setRGB(deep.x / most, deep.y / most, deep.z / most);
        fill.color.lerp(hue, under);
        key.color.lerp(hue, under);
        fill.intensity = MathUtils.lerp(fill.intensity, 1.45 * most, under);
        key.intensity = MathUtils.lerp(key.intensity, 1.7 * most, under);
      }
      tell();
    },
    /** Water in a small room goes between the hands and the glass. The glass comes last then. */
    draw(renderer: WebGLRenderer, worldFov = TOOL_FOV, part: HeldPart = 'all') {
      if (roots.children.length === 0) return;
      if (cockpit && camera.fov !== worldFov) {
        camera.fov = worldFov;
        camera.updateProjectionMatrix();
      }
      const clear = renderer.autoClear;
      const reset = renderer.info.autoReset;
      const { mask } = camera.layers;
      try {
        renderer.autoClear = false;
        renderer.info.autoReset = false;
        // What a hand picks up later is on no layer of its own, and goes with the hands.
        if (part === 'hands') camera.layers.disable(GLASS);
        if (part === 'glass') camera.layers.set(GLASS);
        else renderer.clearDepth();
        renderer.render(scene, camera);
      } finally {
        renderer.autoClear = clear;
        renderer.info.autoReset = reset;
        camera.layers.mask = mask;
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

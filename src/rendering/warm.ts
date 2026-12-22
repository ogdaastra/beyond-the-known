import { LOD, type Camera, type Object3D, type Scene, type WebGLRenderer } from 'three';
import { picture } from './sea-view';

/** Longest wait for the driver, in seconds. Whatever is left compiles when it is first drawn. */
const PATIENCE = 12;

/**
 * Get everything that stands in the scene ready to be drawn, seen or not: its shaders built and its
 * shapes on the graphics card. Without this the first look at a new place stops the game while the
 * driver catches up, which is felt most when crossing into it at speed.
 */
export async function warmScene(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, PATIENCE * 1000);
  });
  await Promise.race([renderer.compileAsync(scene, camera), late]);
  clearTimeout(timer);

  const undo: (() => void)[] = [];
  const reveal = (object: Object3D) => {
    const { visible, frustumCulled } = object;
    if (object instanceof LOD) {
      const { autoUpdate } = object;
      const further: unknown = object.userData['further'];
      // Some only shape their finest detail when they are first close. Do that now.
      object.userData['further'] = Infinity;
      object.update(camera);
      object.userData['further'] = further;
      object.autoUpdate = false;
      undo.push(() => {
        object.autoUpdate = autoUpdate;
      });
    }
    // A light that is off has to stay off, or everything would be built for one more of them.
    if (visible && !frustumCulled) return;
    if (!('isLight' in object)) object.visible = true;
    object.frustumCulled = false;
    undo.push(() => {
      object.visible = visible;
      object.frustumCulled = frustumCulled;
    });
  };
  scene.traverse(reveal);
  // Nobody sees this one. The point is what it leaves behind.
  const scrap = picture(false);
  const target = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(scrap);
    renderer.render(scene, camera);
  } finally {
    renderer.setRenderTarget(target);
    scrap.dispose();
    for (const step of undo.reverse()) step();
  }
}

/** Something that arrives during play has its shaders built then, in the background, not when it is first seen. */
export function prepare(
  renderer: WebGLRenderer,
  object: Object3D,
  camera: Camera,
  scene: Scene,
): void {
  // If this fails, so does the first draw, which says why.
  renderer.compileAsync(object, camera, scene).catch(() => undefined);
}

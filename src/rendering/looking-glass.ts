import { Color, LinearFilter, WebGLRenderTarget, type Camera, type WebGLRenderer } from 'three';
import type { Reflection } from '../contracts';

/** Lines of the picture in a pane. It is faint and never sharp. */
const LINES = 600;
const black = new Color(0);

/**
 * What a window gives back, in a picture of its own with its own distances. It is drawn before the
 * world, because a graphics chip that works in tiles would have to stop halfway for it.
 */
export function createLookingGlass() {
  let target: WebGLRenderTarget | null = null;
  let shown: Reflection | null = null;
  const was = new Color();
  return {
    set(next: Reflection | null) {
      shown = next;
    },
    /** `width` and `height` are those of the picture that the pane is a part of. */
    draw(renderer: WebGLRenderer, camera: Camera, width: number, height: number) {
      if (!shown) return;
      target ??= new WebGLRenderTarget(1, 1, {
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        // Each pane of a window keeps to its own part of the picture.
        stencilBuffer: true,
        // A lamp is a thin line in it, which would crawl as they walk.
        samples: 4,
      });
      const share = Math.min(1, LINES / height);
      const [w, h] = [
        Math.max(1, Math.round(width * share)),
        Math.max(1, Math.round(height * share)),
      ];
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      shown.image.value = target.texture;
      shown.size.set(width, height);
      const { info } = renderer;
      const { autoReset } = info;
      const alpha = renderer.getClearAlpha();
      renderer.getClearColor(was);
      renderer.setClearColor(black, 0);
      renderer.setRenderTarget(target);
      info.autoReset = false;
      renderer.render(shown.root, camera);
      info.autoReset = autoReset;
      renderer.setRenderTarget(null);
      renderer.setClearColor(was, alpha);
    },
    dispose() {
      target?.dispose();
    },
  };
}

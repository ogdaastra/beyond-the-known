import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Photograph } from '../contracts';
import type { createFrame } from './frame';
import { picture } from './sea-view';

/** Points across a photograph, and from its top to its foot. */
export const PHOTO = [640, 480] as const;

/** How much of the width and the height of a picture is in a photograph that shows `high` of it. */
export function framed(high: number, aspect: number): readonly [wide: number, high: number] {
  const wide = (high * PHOTO[0]) / PHOTO[1] / aspect;
  // In a narrow window there may be less at the sides than it wants.
  const fits = Math.min(1, 1 / wide, 1 / high);
  return [wide * fits, high * fits];
}

/**
 * Keeps what has just been drawn, once in a while. It is brought over from the graphics card a frame
 * or two later, so that nothing waits for it.
 */
export function createShutter() {
  const target = picture(false);
  target.setSize(...PHOTO);
  let asked: { readonly share: number; readonly done: (result: Photograph | null) => void }[] = [];
  let gone = false;
  const refuse = () => {
    for (const { done } of asked.splice(0)) done(null);
  };
  return {
    get wanted() {
      return asked.length > 0;
    },
    ask(share: number): Promise<Photograph | null> {
      if (gone) return Promise.resolve(null);
      return new Promise((done) => {
        asked.push({ share, done });
      });
    },
    /** The world is drawn, and nothing else. Without a `frame` it is drawn a second time. */
    take(
      renderer: WebGLRenderer,
      frame: ReturnType<typeof createFrame> | undefined,
      scene: Scene,
      camera: PerspectiveCamera,
    ): void {
      const orders = asked;
      asked = [];
      for (const { share, done } of orders) {
        const part = framed(share, camera.aspect);
        if (!frame?.crop(renderer, target, part)) {
          const [w, h] = PHOTO;
          const [full, high] = [w / part[0], h / part[1]];
          camera.setViewOffset(full, high, (full - w) / 2, (high - h) / 2, w, h);
          renderer.setRenderTarget(target);
          renderer.render(scene, camera);
          renderer.setRenderTarget(null);
          camera.clearViewOffset();
        }
        const pixels = new Uint8Array(PHOTO[0] * PHOTO[1] * 4);
        renderer.readRenderTargetPixelsAsync(target, 0, 0, ...PHOTO, pixels).then(
          () => {
            done({ width: PHOTO[0], height: PHOTO[1], pixels });
          },
          () => {
            done(null);
          },
        );
      }
    },
    /** There is nothing to keep a picture of. */
    refuse,
    dispose(): void {
      gone = true;
      refuse();
      target.dispose();
    },
  };
}

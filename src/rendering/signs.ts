import {
  Color,
  NoColorSpace,
  WebGLRenderTarget,
  type Object3D,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { picture } from './sea-view';

/** Lines of the picture of where the signs are. The eye keeps no more of the world. */
const LINES = 270;

/** The world as somebody in it sees it, and where the finished picture has a sign over that. */
export interface Bare {
  readonly world: Texture;
  readonly signs: Texture;
}

/**
 * What is only there for the player: a ring that fills, a marker through the rock. It is a part of
 * the picture, but nobody in the world sees it, so it must not leave a mark in their eyes. For that,
 * the picture is kept as it was before any of it, along with where it is.
 */
export function createSigns() {
  const all = new Set<Object3D>();
  let under: WebGLRenderTarget | undefined;
  let where: WebGLRenderTarget | undefined;
  let kept = false;
  const clear = new Color();
  const draw = (renderer: WebGLRenderer, camera: PerspectiveCamera) => {
    for (const sign of all) if (sign.visible) renderer.render(sign, camera);
  };
  /** Whatever has been drawn already stays, and nothing casts a shadow. */
  const over = (renderer: WebGLRenderer, use: () => void) => {
    const { autoClear, shadowMap } = renderer;
    const shadows = shadowMap.autoUpdate;
    renderer.autoClear = shadowMap.autoUpdate = false;
    try {
      use();
    } finally {
      renderer.autoClear = autoClear;
      shadowMap.autoUpdate = shadows;
    }
  };
  return {
    add: (sign: Object3D) => all.add(sign),
    remove: (sign: Object3D) => all.delete(sign),
    get shown(): boolean {
      for (const { visible } of all) if (visible) return true;
      return false;
    },
    /** Keep the picture as it is now, before any of them is in it. */
    keep(target: WebGLRenderTarget, copy: (into: WebGLRenderTarget) => void): void {
      const { width, height } = target;
      under ??= picture(true);
      if (under.width !== width || under.height !== height) under.setSize(width, height);
      copy(under);
      kept = true;
    },
    draw(renderer: WebGLRenderer, camera: PerspectiveCamera): void {
      over(renderer, () => {
        draw(renderer, camera);
      });
    },
    /** Find where they are in the picture. `more` draws whatever else is one of them. */
    find(renderer: WebGLRenderer, camera: PerspectiveCamera, more: (() => void) | null): void {
      if (!under || !kept) return;
      where ??= new WebGLRenderTarget(1, 1, { colorSpace: NoColorSpace, depthBuffer: false });
      const width = Math.max(1, Math.round((LINES * under.width) / under.height));
      if (where.width !== width || where.height !== LINES) where.setSize(width, LINES);
      const target = renderer.getRenderTarget();
      const alpha = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      const into = where;
      over(renderer, () => {
        renderer.setRenderTarget(into);
        renderer.setClearColor(0, 0);
        renderer.clear(true, false, false);
        renderer.setClearColor(clear, alpha);
        more?.();
        draw(renderer, camera);
      });
      renderer.setRenderTarget(target);
    },
    /** What they cover in this picture, or null if there is none in it. Asked once for each. */
    bare(): Bare | null {
      const was = kept;
      kept = false;
      return was && under && where ? { world: under.texture, signs: where.texture } : null;
    },
    dispose() {
      under?.depthTexture?.dispose();
      under?.dispose();
      where?.dispose();
    },
  };
}

import {
  Color,
  LinearFilter,
  MathUtils,
  Vector3,
  WebGLRenderTarget,
  type Camera,
  type WebGLRenderer,
} from 'three';
import type { OwnEyes, Vec3 } from '../contracts';

/** Metres from which a lamp fills their eyes, and from which it does nothing to them any more. */
const NEAR = [3.5, 11] as const;
/** Cosines of how far a lamp may point past them, for a first gleam and for all of it. */
const POINTED = [0.86, 0.97] as const;
/** The same for how far they may look past the lamp. Their hood and the skirt of the mask are in the way. */
const FACED = [0.3, 0.65] as const;
/** Size in pixels of the picture of their eyes. It is never sharp. */
const [WIDE, HIGH] = [256, 128];

const off = new Vector3();
const beam = new Vector3();

/** How much of a lamp gets right into eyes at `eye` that look along `look`, from 0 to 1. */
export function dazzles(eye: Vector3, look: Vector3, at: Vec3, way: Vec3): number {
  off.fromArray(at).sub(eye);
  const far = off.length();
  if (far >= NEAR[1] || far < 0.01) return 0;
  off.divideScalar(far);
  return (
    MathUtils.smoothstep(-off.dot(beam.fromArray(way)), ...POINTED) *
    MathUtils.smoothstep(off.dot(look), ...FACED) *
    (1 - MathUtils.smoothstep(far, ...NEAR))
  );
}

/** The lamps that point into the face of somebody with a mask on, and their own eyes in its glass. */
export function createFaceLight() {
  const was = new Color();
  const black = new Color(0);
  const look = new Vector3();
  let target: WebGLRenderTarget | null = null;
  let eyes: OwnEyes | null = null;
  /** Their shaders are built. */
  let ready = false;
  let asked = false;

  function into(renderer: WebGLRenderer, to: WebGLRenderTarget, draw: () => void) {
    const { info } = renderer;
    const { autoReset } = info;
    const before = renderer.getRenderTarget();
    info.autoReset = false;
    renderer.setRenderTarget(to);
    draw();
    renderer.setRenderTarget(before);
    info.autoReset = autoReset;
  }

  return {
    set(next: OwnEyes | null) {
      if (next === eyes) return;
      if (eyes) eyes.light.level = 0;
      if (next && next.root !== eyes?.root) ready = asked = false;
      eyes = next;
    },
    /** Only the lamp that shines the most into them counts. */
    shine(camera: Camera, at: Vec3, way: Vec3, power: number) {
      if (!eyes) return;
      const { light } = eyes;
      const level =
        Math.min(1, power) * dazzles(camera.position, camera.getWorldDirection(look), at, way);
      if (level <= light.level) return;
      light.level = level;
      light.from.fromArray(at);
    },
    /** Before the world is drawn, and only while there is something to be seen of them. */
    draw(renderer: WebGLRenderer) {
      if (!eyes || (asked && !(ready && eyes.shown))) return;
      const { root, camera } = eyes;
      target ??= new WebGLRenderTarget(WIDE, HIGH, {
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        samples: 4,
      });
      if (!asked) {
        asked = true;
        into(renderer, target, () => {
          void renderer.compileAsync(root, camera).then(() => {
            ready = true;
          });
        });
        return;
      }
      eyes.image.value = target.texture;
      const alpha = renderer.getClearAlpha();
      renderer.getClearColor(was);
      renderer.setClearColor(black, 0);
      into(renderer, target, () => {
        renderer.render(root, camera);
      });
      renderer.setClearColor(was, alpha);
    },
    dispose() {
      eyes = null;
      target?.dispose();
    },
  };
}

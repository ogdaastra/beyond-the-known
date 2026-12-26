import {
  BufferGeometry,
  Float32BufferAttribute,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Camera,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import type { Drawn } from './room-water';
import { picture } from './sea-view';

/** How many looks at every pixel smooth its edges. */
const SAMPLES = 4;

/** The parts of three's own record of a target that say which framebuffers belong to it. */
interface Held {
  __webglFramebuffer?: WebGLFramebuffer;
  __webglMultisampledFramebuffer?: WebGLFramebuffer;
}

/**
 * The picture that the world is drawn into before it goes to the screen. It can be coarser than the
 * screen, and what has been drawn so far can be copied out of it halfway, so nothing has to be
 * drawn a second time only to be looked at through the water.
 */
export function createFrame() {
  let target: WebGLRenderTarget | undefined;
  const size = new Vector2();
  const texel = { value: new Vector2() };
  const image = { value: null as Texture | null };
  const crisp = { value: 0 };
  /** How far the colours come apart, how much the picture sways, and the time that goes by in it. */
  const reel = { value: new Vector3() };
  /** Only the finished picture reels, and not the copies that are made on the way. */
  const reels = new Vector3();
  const material = new ShaderMaterial({
    uniforms: { image, texel, crisp, reel },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 at;
      void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    // Gives edges back the contrast that enlarging takes from them, without going past the
    // brightest and darkest of what is already there.
    fragmentShader: `
      varying vec2 at;
      uniform sampler2D image;
      uniform vec2 texel;
      uniform float crisp;
      uniform vec3 reel;
      void main() {
        vec3 here;
        if (reel.x > 0.0) {
          vec2 off = at - 0.5;
          float t = reel.z;
          // A little larger, so that the sway never shows what is past the edge.
          vec2 sway = vec2(sin(at.y * 5.0 + t * 1.1), cos(at.x * 4.0 + t * 0.8)) * 0.009;
          vec2 p = 0.5 + off * (1.0 - 0.03 * reel.y) + sway * reel.y;
          // Apart from the middle outwards, and to both sides as eyes do that look past each other.
          vec2 apart = reel.x * (off * 0.03 + vec2(0.0032, 0.001) * (1.0 + reel.y * sin(t * 0.7)));
          vec4 far = vec4(texture2D(image, p + apart).r, texture2D(image, p + apart * 0.5).rg, 0.0);
          vec4 near = vec4(texture2D(image, p - apart * 0.5).gb, texture2D(image, p - apart).b, 0.0);
          here = vec3(mix(far.x, far.y, 0.4), mix(far.z, near.x, 0.5), mix(near.z, near.y, 0.4));
        } else here = texture2D(image, at).rgb;
        float sharp = crisp * (1.0 - min(1.0, reel.x * 5.0));
        if (sharp > 0.0) {
          vec3 n = texture2D(image, at + vec2(0.0, texel.y)).rgb;
          vec3 s = texture2D(image, at - vec2(0.0, texel.y)).rgb;
          vec3 e = texture2D(image, at + vec2(texel.x, 0.0)).rgb;
          vec3 w = texture2D(image, at - vec2(texel.x, 0.0)).rgb;
          vec3 low = min(here, min(min(n, s), min(e, w)));
          vec3 high = max(here, max(max(n, s), max(e, w)));
          here = clamp(here + sharp * (4.0 * here - n - s - e - w), low, high);
        }
        gl_FragColor = vec4(here, 1.0);
      }`,
  });
  const triangle = new BufferGeometry().setAttribute(
    'position',
    new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const sheet = new Mesh(triangle, material);
  sheet.frustumCulled = false;
  const scene = new Scene();
  scene.add(sheet);
  const camera = new OrthographicCamera();
  /** The world without what is held in front of it, first as it is and then smaller. */
  let whole: WebGLRenderTarget | undefined;
  const soft = picture(false);
  soft.texture.minFilter = LinearMipmapLinearFilter;
  soft.texture.generateMipmaps = true;
  return {
    /** Start drawing into the picture. `scale` is its share of the screen's width and height. */
    open(renderer: WebGLRenderer, scale: number): WebGLRenderTarget {
      renderer.getDrawingBufferSize(size);
      const width = Math.max(1, Math.round(size.x * scale));
      const height = Math.max(1, Math.round(size.y * scale));
      if (!target) {
        target = picture(false);
        target.samples = SAMPLES;
        target.resolveDepthBuffer = false;
      }
      if (target.width !== width || target.height !== height) target.setSize(width, height);
      renderer.setRenderTarget(target);
      crisp.value = scale < 0.98 ? 0.22 : 0;
      texel.value.set(1 / width, 1 / height);
      return target;
    },
    /**
     * For a drawing that another one goes on top of. Three smooths the edges of the whole picture
     * after each of them, and only the last time counts.
     */
    unfinished(draw: () => void) {
      if (!target) {
        draw();
        return;
      }
      const { samples } = target;
      target.samples = 0;
      try {
        draw();
      } finally {
        target.samples = samples;
      }
    },
    /** Copy the colours and distances drawn so far, or the distances alone, into another picture of the same size. */
    copy(renderer: WebGLRenderer, into: WebGLRenderTarget, onlyDepth = false) {
      if (!target) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      renderer.initRenderTarget(into);
      const from = renderer.properties.get(target) as Held;
      const to = renderer.properties.get(into) as Held;
      const drawn = from.__webglMultisampledFramebuffer ?? from.__webglFramebuffer;
      if (!drawn || !to.__webglFramebuffer) return;
      const { state } = renderer;
      // Three forgets that making or resizing a target also lets go of the one that is read from.
      state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      state.bindFramebuffer(gl.READ_FRAMEBUFFER, drawn);
      state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.__webglFramebuffer);
      const { width, height } = target;
      gl.blitFramebuffer(
        ...([0, 0, width, height, 0, 0, width, height] as const),
        onlyDepth ? gl.DEPTH_BUFFER_BIT : gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT,
        gl.NEAREST,
      );
      state.bindFramebuffer(gl.FRAMEBUFFER, drawn);
    },
    /** Make a half-sized picture of what has been drawn so far, and go on drawing in the first. */
    soften(renderer: WebGLRenderer): Texture | null {
      if (!target) return null;
      const { width, height } = target;
      whole ??= picture(true);
      if (whole.width !== width || whole.height !== height) {
        whole.setSize(width, height);
        soft.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
      }
      this.copy(renderer, whole);
      const sharp = crisp.value;
      crisp.value = 0;
      image.value = whole.texture;
      renderer.setRenderTarget(soft);
      const { info, autoClear } = renderer;
      const { autoReset } = info;
      info.autoReset = renderer.autoClear = false;
      renderer.render(scene, camera);
      info.autoReset = autoReset;
      renderer.autoClear = autoClear;
      crisp.value = sharp;
      // Halfway through an unfinished drawing it says that its edges are not smoothed, and three would
      // go on in the finished picture, where nobody looks for it.
      const { samples } = target;
      target.samples = SAMPLES;
      renderer.setRenderTarget(target);
      target.samples = samples;
      return soft.texture;
    },
    /**
     * Lay one more picture over what is finished. `prepare` gets all of that as it was, sharp and
     * soft, with the distances of whatever was drawn last.
     */
    overlay(
      renderer: WebGLRenderer,
      { scene: sheet, camera: flat }: { readonly scene: Scene; readonly camera: Camera },
      prepare: (drawn: Drawn) => void,
    ) {
      const softer = this.soften(renderer);
      if (!target || !whole || !softer) return;
      prepare({ sharp: whole.texture, distances: whole.depthTexture, soft: softer });
      const { info, autoClear } = renderer;
      const { autoReset } = info;
      info.autoReset = renderer.autoClear = false;
      renderer.render(sheet, flat);
      info.autoReset = autoReset;
      renderer.autoClear = autoClear;
    },
    /** What is wrong with the eyes that look at it, each from 0 to 1. */
    reel(split: number, swim: number, seconds: number) {
      reels.set(split < 0.004 ? 0 : split, swim, seconds);
    },
    /** Put the finished picture on the screen. */
    show(renderer: WebGLRenderer) {
      if (!target) return;
      reel.value.copy(reels);
      image.value = target.texture;
      renderer.setRenderTarget(null);
      const reset = renderer.info.autoReset;
      renderer.info.autoReset = false;
      renderer.render(scene, camera);
      renderer.info.autoReset = reset;
      reel.value.x = 0;
    },
    dispose() {
      target?.dispose();
      whole?.depthTexture?.dispose();
      whole?.dispose();
      soft.dispose();
      triangle.dispose();
      material.dispose();
    },
  };
}

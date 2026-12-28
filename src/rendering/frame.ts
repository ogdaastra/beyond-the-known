import {
  BufferGeometry,
  Float32BufferAttribute,
  LinearMipmapLinearFilter,
  Matrix3,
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

/** Places along the way of each point that are looked at for motion blur. */
const TAPS = 8;

/** Places round each point that are looked at where the eye is not sharp. */
const SOFT = 12;
/** How far apart those are at most, on a picture of 1080 lines: behind what is in the hand, and in fear. */
const [BEHIND, RIM] = [5, 6] as const;

/** What the eyes that look at the picture do to it. Each from 0 to 1. */
export interface Seeing {
  /** How much they see without colours, wherever it is dark. */
  readonly rods: number;
  /** How far fear has narrowed what they see. */
  readonly fear: number;
  /** How far they are set on something in their hand, with the world behind it out of focus. */
  readonly near: number;
  /** What bright light has left in them, and how much of it shows. */
  readonly marks: Texture | null;
}

/** The parts of three's own record of a target that say which framebuffers belong to it. */
interface Held {
  __webglFramebuffer?: WebGLFramebuffer;
  __webglMultisampledFramebuffer?: WebGLFramebuffer;
}

/** Takes the middle out of a picture. Four looks at every point, because it gets smaller. */
function cutter() {
  const image = { value: null as Texture | null };
  const share = { value: new Vector2(1, 1) };
  const texel = { value: new Vector2() };
  const material = new ShaderMaterial({
    uniforms: { image, share, texel },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 at;
      void main() { at = position.xy * 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      varying vec2 at;
      uniform sampler2D image;
      uniform vec2 share, texel;
      vec3 look(vec2 off) { return texture2D(image, 0.5 + share * (at + off * texel * 0.25)).rgb; }
      void main() {
        vec3 sum = look(vec2(-1.0, -1.0)) + look(vec2(1.0, -1.0)) + look(vec2(-1.0, 1.0)) + look(vec2(1.0, 1.0));
        gl_FragColor = vec4(sum * 0.25, 1.0);
      }`,
  });
  return { image, share, texel, material };
}

/**
 * The picture that the world is drawn into before it goes to the screen. It can be coarser than the
 * screen, and what has been drawn so far can be copied out of it halfway, so nothing has to be
 * drawn a second time only to be looked at through the water.
 */
export function createFrame() {
  let target: WebGLRenderTarget | undefined;
  let smooth: number = SAMPLES;
  let speck = false;
  const size = new Vector2();
  const texel = { value: new Vector2() };
  const image = { value: null as Texture | null };
  const crisp = { value: 0 };
  /** How far the colours come apart, how much the picture sways, and the time that goes by in it. */
  const reel = { value: new Vector3() };
  /** Only the finished picture reels, and not the copies that are made on the way. */
  const reels = new Vector3();
  /** Where everything was as the picture began, and whether that is far enough away to show. */
  const trail = { value: new Matrix3() };
  const trails = { value: false };
  const eye = { value: new Vector3() };
  const eyes = new Vector3();
  const marks = { value: null as Texture | null };
  const marked = { value: false };
  let kept: Texture | null = null;
  /** What is held can be told from the world by its alpha. */
  const held = { value: false };
  /** Lines of the picture for each one of 1080. */
  const grain = { value: 1 };
  const material = new ShaderMaterial({
    uniforms: { image, texel, crisp, reel, trail, trails, eye, marks, marked, held, grain },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      uniform mat3 trail;
      varying vec2 at;
      varying vec3 was;
      void main() { at = position.xy * 0.5 + 0.5; was = trail * vec3(at, 1.0); gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    // Gives edges back the contrast that enlarging takes from them, without going past the
    // brightest and darkest of what is already there.
    fragmentShader: `
      varying vec2 at;
      varying vec3 was;
      uniform bool trails;
      uniform sampler2D image;
      uniform vec2 texel;
      uniform float crisp;
      uniform vec3 reel;
      uniform vec3 eye; // Without colours in the dark, narrowed by fear, and set on the hand.
      uniform bool held;
      uniform float grain;
      uniform sampler2D marks;
      uniform bool marked;
      // The colours of a mark in the eye, from one that has just been made to the last of it.
      vec3 markHue(float mark) {
        vec3 hue = mix(vec3(0.2, 0.16, 0.62), vec3(0.78, 0.12, 0.56), smoothstep(0.06, 0.3, mark));
        hue = mix(hue, vec3(0.96, 0.42, 0.16), smoothstep(0.32, 0.56, mark));
        return mix(hue, vec3(0.52, 0.92, 0.42), smoothstep(0.58, 0.86, mark));
      }
      void main() {
        vec3 here;
        float still = 1.0;
        vec2 rimAt = (at - 0.5) * vec2(1.85, 1.7);
        // Wide open in the middle, and further out than wide.
        float rim = eye.y > 0.0 ? eye.y * smoothstep(0.42, 1.15, length(rimAt)) : 0.0;
        float own = held ? texture2D(image, at).a : 0.0;
        float soft = grain * max(${BEHIND.toFixed(1)} * eye.z * (1.0 - own), ${RIM.toFixed(1)} * rim);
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
        } else if (soft > 0.6) {
          // Round spots, as an eye makes them. What is held does not run out into what is behind it.
          vec4 sum = vec4(texture2D(image, at).rgb, 1.0);
          for (int i = 0; i < ${SOFT}; i++) {
            float turn = float(i) * 2.399963;
            float far = sqrt((float(i) + 0.5) / ${SOFT.toFixed(1)});
            vec4 one = texture2D(image, at + soft * far * vec2(cos(turn), sin(turn)) * texel);
            float part = held ? max(1.0 - abs(one.a - own), 0.001) : 1.0;
            sum += vec4(one.rgb, 1.0) * part;
          }
          here = sum.rgb / sum.a;
          still = 1.0 - min(1.0, soft / 1.5);
        } else if (trails) {
          // What is held in front of the world has left its cover in the alpha. It keeps its edges,
          // and does not rub off on what is behind it.
          vec4 own = texture2D(image, at);
          vec2 way = at - was.xy / was.z;
          vec4 sum = vec4(0.0);
          for (int i = 0; i < ${TAPS}; i++) {
            vec4 one = texture2D(image, at + way * ((float(i) + 0.5) / ${TAPS.toFixed(1)} - 0.5));
            sum += vec4(one.rgb, 1.0) * (1.0 - one.a);
          }
          here = mix(sum.rgb / max(sum.a, 0.001), own.rgb, sum.a > 0.01 ? own.a : 1.0);
          still = max(own.a, 1.0 - min(1.0, length(way / texel) / 3.0));
        } else here = texture2D(image, at).rgb;
        // Fear sharpens what they stare at.
        float sharp = (crisp + 0.3 * max(0.0, eye.y - 2.0 * rim)) * still * (1.0 - min(1.0, reel.x * 5.0));
        if (sharp > 0.0) {
          vec3 n = texture2D(image, at + vec2(0.0, texel.y)).rgb;
          vec3 s = texture2D(image, at - vec2(0.0, texel.y)).rgb;
          vec3 e = texture2D(image, at + vec2(texel.x, 0.0)).rgb;
          vec3 w = texture2D(image, at - vec2(texel.x, 0.0)).rgb;
          vec3 low = min(here, min(min(n, s), min(e, w)));
          vec3 high = max(here, max(max(n, s), max(e, w)));
          here = clamp(here + sharp * (4.0 * here - n - s - e - w), low, high);
        }
        if (eye.x > 0.0) {
          // What sees in the dark knows no colours, and hardly any red. A lamp brings them back.
          float light = dot(here, vec3(0.3, 0.59, 0.11));
          float dim = dot(here, vec3(0.1, 0.56, 0.34));
          here = mix(here, dim * vec3(0.84, 0.98, 1.14), 0.86 * eye.x * (1.0 - smoothstep(0.14, 0.44, light)));
        }
        if (rim > 0.0) here *= 1.0 - 0.62 * rim;
        if (marked) {
          vec2 found = texture2D(marks, at).rg;
          float mark = found.r;
          // Darker than what is bright and brighter than what is dark, as the tired part of an eye is.
          float shows = smoothstep(0.0, 0.36, mark) * (1.0 - found.g);
          vec3 hue = markHue(mark);
          here = here * mix(vec3(1.0), 0.16 + 0.62 * hue, shows) + hue * shows * 0.2;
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
  let cut: ReturnType<typeof cutter> | undefined;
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
        target.samples = smooth;
        target.resolveDepthBuffer = false;
      }
      if (target.width !== width || target.height !== height) target.setSize(width, height);
      target.scissorTest = speck;
      if (speck) target.scissor.set(width >> 1, height >> 1, 1, 1);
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
    /** Only to find out what they cost: draw without smooth edges, or paint no more than one point. */
    spare(edges: boolean, point: boolean) {
      const samples = edges ? 0 : SAMPLES;
      speck = point;
      if (samples === smooth) return;
      smooth = samples;
      target?.dispose();
      if (target) target.samples = smooth;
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
      this.resume(renderer);
      return soft.texture;
    },
    /**
     * Make `into` a picture of the middle of what has been drawn so far, `share` of its width and
     * height, and go on drawing in the first.
     */
    crop(
      renderer: WebGLRenderer,
      into: WebGLRenderTarget,
      share: readonly [number, number],
    ): boolean {
      const softer = this.soften(renderer);
      if (!target || !whole || !softer) return false;
      cut ??= cutter();
      cut.share.value.set(...share);
      cut.texel.value.set(1 / into.width, 1 / into.height);
      cut.image.value = whole.texture;
      const { info, autoClear } = renderer;
      const { autoReset } = info;
      info.autoReset = renderer.autoClear = false;
      sheet.material = cut.material;
      renderer.setRenderTarget(into);
      renderer.render(scene, camera);
      sheet.material = material;
      info.autoReset = autoReset;
      renderer.autoClear = autoClear;
      this.resume(renderer);
      return true;
    },
    /** Back to the first picture, halfway through an unfinished drawing. */
    resume(renderer: WebGLRenderer) {
      if (!target) return;
      // It says that its edges are not smoothed then, and three would go on in the finished picture,
      // where nobody looks for it.
      const { samples } = target;
      target.samples = smooth;
      renderer.setRenderTarget(target);
      target.samples = samples;
    },
    /** Hand on what has been drawn so far, with its distances, and go on drawing in the first. */
    lend(renderer: WebGLRenderer, use: (drawn: WebGLRenderTarget) => void) {
      if (!target) return;
      const { width, height } = target;
      whole ??= picture(true);
      if (whole.width !== width || whole.height !== height) {
        whole.setSize(width, height);
        soft.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
      }
      this.copy(renderer, whole);
      use(whole);
      const { samples } = target;
      target.samples = smooth;
      renderer.setRenderTarget(target);
      target.samples = samples;
    },
    /**
     * Lay one more picture over what has been drawn. `prepare` gets all of that as it was, sharp and
     * soft, with the distances of whatever was drawn last. Those stay for what is drawn next.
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
    /**
     * The world is finished, and what is drawn from here on is held in front of it. For `show` to tell
     * the two apart, the alpha starts again from nothing.
     */
    hold(renderer: WebGLRenderer) {
      if (!target) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const { color } = renderer.state.buffers;
      color.setMask(true);
      gl.colorMask(false, false, false, true);
      gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
      gl.colorMask(true, true, true, true);
    },
    /** What is wrong with the eyes that look at it, each from 0 to 1. */
    reel(split: number, swim: number, seconds: number) {
      reels.set(split < 0.004 ? 0 : split, swim, seconds);
    },
    /** What the eyes make of it. Like `reel`, only for the finished picture. */
    see({ rods, fear, near, marks: next }: Seeing) {
      const least = (value: number) => (value < 0.004 ? 0 : value);
      eyes.set(least(rods), least(fear), least(near));
      kept = next;
    },
    /** The finished picture as it was drawn, before any eye has seen it. */
    get picture(): Texture | null {
      return target?.texture ?? null;
    },
    /** Put the finished picture on the screen. With `smear` the world is blurred along that way. `apart` says that `hold` was called. */
    show(renderer: WebGLRenderer, smear: Matrix3 | null = null, apart = !!smear) {
      if (!target) return;
      trails.value = !!smear;
      if (smear) trail.value.copy(smear);
      reel.value.copy(reels);
      eye.value.copy(eyes);
      marks.value = kept;
      marked.value = !!kept;
      held.value = apart;
      grain.value = target.height / 1080;
      image.value = target.texture;
      renderer.setRenderTarget(null);
      const reset = renderer.info.autoReset;
      renderer.info.autoReset = false;
      renderer.render(scene, camera);
      renderer.info.autoReset = reset;
      reel.value.x = 0;
      eye.value.set(0, 0, 0);
      marked.value = false;
      held.value = trails.value = false;
    },
    dispose() {
      target?.dispose();
      cut?.material.dispose();
      whole?.depthTexture?.dispose();
      whole?.dispose();
      soft.dispose();
      triangle.dispose();
      material.dispose();
    },
  };
}

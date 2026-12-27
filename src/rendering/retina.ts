import {
  BufferGeometry,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  MathUtils,
  Mesh,
  OrthographicCamera,
  RGFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';

/** Lines of the picture that the eye keeps. A mark has no sharper edge than this. */
const LINES = 270;
/** Seconds between two looks at the picture. */
const EVERY = 1 / 20;
/** A mark goes by a part of itself in this many seconds, and by this much a second besides. */
export const [FADES, WANES] = [8, 0.03] as const;
/** Seconds of looking at a lamp that would leave the strongest mark there is, if none of it went. */
const LAMP = 6;
/** Light covers its own mark. This much of it at most, and it takes this many seconds to come out. */
const [COVERS, EMERGES] = [0.65, 0.9];
/** Share of the strongest mark that a flash leaves in each second of it. */
const FLASH = 5;

/** Seconds until nothing is left of a mark that strong. */
export const lasts = (mark: number): number => FADES * Math.log(1 + mark / (FADES * WANES));

/** What may leave a mark now. Each from 0 to 1. */
export interface Glare {
  readonly flash: number;
  /** How used to the dark they are. */
  readonly dark: number;
}

/** How easily light burns itself in. By day, and in a lit room, it does not at all. */
export const tender = (dark: number): number => MathUtils.smoothstep(dark, 0.3, 0.8);

/**
 * What bright light leaves behind in an eye that is used to the dark, in its own shape and where it
 * fell. It stays put when the head turns, because it is in the eye and not in the world. The picture
 * itself says what was bright, so a branch before a lamp is in the mark as well, and behind closed lids
 * or a hand there is nothing to add. It never springs up: it grows for as long as they look, and comes
 * out from under the light as they look away. By day none of this is drawn.
 */
export function createRetina() {
  const make = () =>
    new WebGLRenderTarget(1, 1, {
      format: RGFormat,
      type: HalfFloatType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
    });
  let targets: [WebGLRenderTarget, WebGLRenderTarget] | null = null;
  const uniforms = {
    image: { value: null as Texture | null },
    before: { value: null as Texture | null },
    dt: { value: 0 },
    /** What a flash adds, what a lamp adds, and one texel. */
    adds: { value: new Vector4() },
  };
  const material = new ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 at;
      void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      varying vec2 at;
      uniform sampler2D image, before;
      uniform float dt;
      uniform vec4 adds;
      void main() {
        // The mark, and how much of it is still covered.
        vec2 was = texture2D(before, at).rg;
        float mark = was.r;
        // It runs out a little into what is round it while it goes.
        vec2 by = adds.zw * 1.5;
        mark = mix(mark, 0.25 * (texture2D(before, at + by).r + texture2D(before, at - by).r
          + texture2D(before, at + vec2(by.x, -by.y)).r + texture2D(before, at + vec2(-by.x, by.y)).r), 0.04);
        mark = max(0.0, mark - dt * (mark * ${(1 / FADES).toFixed(4)} + ${WANES.toFixed(4)}));
        vec3 here = 0.25 * (texture2D(image, at + adds.zw * vec2(0.5, 0.5)).rgb
          + texture2D(image, at + adds.zw * vec2(-0.5, 0.5)).rgb
          + texture2D(image, at + adds.zw * vec2(0.5, -0.5)).rgb
          + texture2D(image, at - adds.zw * vec2(0.5, 0.5)).rgb);
        float light = dot(here, vec3(0.36, 0.54, 0.1));
        // A flash lights whole clouds, and the brightest of them are what stays.
        float flash = adds.x * smoothstep(0.68, 0.94, light);
        float gain = flash + adds.y * smoothstep(0.78, 0.97, light);
        float cover = max(was.g * exp(-dt / ${EMERGES.toFixed(2)}), ${COVERS.toFixed(2)} * smoothstep(0.78, 0.97, light));
        // It is too short to see anything grow, so all of its mark comes afterwards.
        cover = max(cover, min(1.0, flash * 2.0));
        gl_FragColor = vec4(min(1.0, mark + dt * gain), cover, 0.0, 1.0);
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
  const flat = new OrthographicCamera();
  const size = new Vector2();
  /** Seconds for which a mark may still be there. */
  let left = 0;
  let since = 0;
  let flashed = 0;

  return {
    /** The marks, or null while there are none. */
    get marks(): Texture | null {
      return left > 0 && targets ? targets[0].texture : null;
    },
    clear() {
      left = 0;
    },
    /** Take in the picture that has just been finished. */
    take(renderer: WebGLRenderer, image: Texture, dt: number, { flash, dark }: Glare): void {
      const burns = tender(dark);
      flashed = Math.max(flashed, flash * burns);
      left -= dt;
      since += dt;
      const adds = burns > 0;
      if (since < EVERY || (!adds && left <= 0)) return;
      const step = Math.min(since, 0.1);
      since = 0;
      renderer.getDrawingBufferSize(size);
      const width = Math.max(1, Math.round((LINES * size.x) / Math.max(1, size.y)));
      const fresh = !targets;
      targets ??= [make(), make()];
      const [last, next] = targets;
      const { info, autoClear } = renderer;
      const { autoReset } = info;
      const target = renderer.getRenderTarget();
      info.autoReset = renderer.autoClear = false;
      if (fresh || left <= 0 || last.width !== width) {
        for (const each of targets) {
          each.setSize(width, LINES);
          renderer.setRenderTarget(each);
          renderer.clearColor();
        }
      }
      uniforms.image.value = image;
      uniforms.before.value = last.texture;
      uniforms.dt.value = step;
      uniforms.adds.value.set(flashed * FLASH, burns / LAMP, 1 / width, 1 / LINES);
      flashed = 0;
      renderer.setRenderTarget(next);
      renderer.render(scene, flat);
      renderer.setRenderTarget(target);
      info.autoReset = autoReset;
      renderer.autoClear = autoClear;
      targets = [next, last];
      if (adds) left = lasts(1);
    },
    dispose() {
      for (const each of targets ?? []) each.dispose();
      triangle.dispose();
      material.dispose();
    },
  };
}

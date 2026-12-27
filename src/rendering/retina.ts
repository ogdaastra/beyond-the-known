import {
  BufferGeometry,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  RedFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { Vec3 } from '../contracts';

/** Lines of the picture that the eye keeps. A mark has no sharper edge than this. */
const LINES = 270;
/** Seconds between two looks at the picture. */
const EVERY = 1 / 20;
/** A mark goes by a part of itself in this many seconds, and by this much a second besides. */
export const [FADES, WANES] = [8, 0.03] as const;
/** Seconds of staring into the sun that leave the strongest mark there is, and of a lamp in the dark. */
const [SUN, LAMP] = [2.8, 4.5];
/** Share of the strongest mark that a flash leaves in each second of it. */
const FLASH = 3;

/** Seconds until nothing is left of a mark that strong. */
export const lasts = (mark: number): number => FADES * Math.log(1 + mark / (FADES * WANES));

/** What may leave a mark now. Each from 0 to 1. */
export interface Glare {
  /** The way to the sun, and how much of it comes through the air. */
  readonly sun: Vec3;
  readonly power: number;
  readonly flash: number;
  /** How used to the dark they are: only then does a lamp burn itself in. */
  readonly dark: number;
}

/**
 * What very bright light leaves behind in the eye, in its own shape and where it fell. It stays put
 * when the head turns, because it is in the eye and not in the world. The picture itself says what was
 * bright, so a branch before the sun is in the mark as well, and behind closed lids or a hand there is
 * nothing to add. While nothing is bright and no mark is left, none of this is drawn.
 */
export function createRetina() {
  const make = () =>
    new WebGLRenderTarget(1, 1, {
      format: RedFormat,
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
    aspect: { value: 1 },
    /** Where the sun is in the picture, from 0 to 1 each way, and how much of it goes in. */
    sun: { value: new Vector3() },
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
      uniform float dt, aspect;
      uniform vec3 sun;
      uniform vec4 adds;
      void main() {
        float mark = texture2D(before, at).r;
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
        float gain = 0.0;
        if (sun.z > 0.0) {
          vec2 off = (at - sun.xy) * vec2(aspect, 1.0);
          gain += sun.z * smoothstep(0.86, 0.98, light) * exp(-dot(off, off) * 90.0);
        }
        // A flash lights whole clouds, and the brightest of them are what stays.
        gain += adds.x * smoothstep(0.68, 0.94, light);
        gain += adds.y * smoothstep(0.9, 0.99, light);
        gl_FragColor = vec4(min(1.0, mark + dt * gain), 0.0, 0.0, 1.0);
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
  const spot = new Vector3();
  const size = new Vector2();
  /** Seconds for which a mark may still be there. */
  let left = 0;
  let since = 0;
  /** How much of what they look at now hides its own mark. */
  let staring = 0;
  let flashed = 0;

  return {
    /** The marks, or null while there are none. */
    get marks(): Texture | null {
      return left > 0 && targets ? targets[0].texture : null;
    },
    /** A mark does not show on what makes it. It comes out as they look away. */
    get shows(): number {
      return 1 - 0.85 * staring;
    },
    clear() {
      left = 0;
    },
    /** Take in the picture that has just been finished. */
    take(
      renderer: WebGLRenderer,
      image: Texture,
      camera: PerspectiveCamera,
      dt: number,
      { sun, power, flash, dark }: Glare,
    ): void {
      spot
        .set(...sun)
        .multiplyScalar(100)
        .add(camera.position)
        .project(camera);
      const before = spot.z < 1 && Math.abs(spot.x) < 1.15 && Math.abs(spot.y) < 1.15;
      const shines = before ? power : 0;
      staring += (Math.min(1, shines) - staring) * (1 - Math.exp(-dt / 0.35));
      flashed = Math.max(flashed, flash);
      left -= dt;
      since += dt;
      const adds = shines > 0.02 || flashed > 0.12 || dark > 0.3;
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
      uniforms.aspect.value = size.x / Math.max(1, size.y);
      uniforms.sun.value.set(0.5 + 0.5 * spot.x, 0.5 + 0.5 * spot.y, shines / SUN);
      uniforms.adds.value.set(flashed * FLASH, dark / LAMP, 1 / width, 1 / LINES);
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

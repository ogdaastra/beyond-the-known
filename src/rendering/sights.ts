import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { GLIMPSE_NEAR, GLIMPSE_SPAN, type Glimpse } from '../contracts';

/** Pixels from side to side of what is remembered. It only has to be good enough for a dream. */
const WIDE = 640;

/**
 * Takes a small picture of what they see, with how far off every part of it is. It is asked for a few
 * times in an hour, and is read back without the frame waiting for it.
 */
export function createSights() {
  const uniforms = {
    image: { value: null as Texture | null },
    distances: { value: null as Texture | null },
    lens: { value: new Vector2() },
    step: { value: new Vector2() },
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
      uniform sampler2D image, distances;
      uniform vec2 lens, step;
      void main() {
        // Four looks for each pixel, or everything thin would be torn.
        vec3 sum = vec3(0.0);
        for (int i = 0; i < 4; i++)
          sum += texture2D(image, at + step * (vec2(float(i & 1), float(i >> 1)) - 0.5)).rgb;
        float z = texture2D(distances, at).r;
        float metres = lens.x * lens.y / (lens.y - z * (lens.y - lens.x));
        float far = log(metres / ${GLIMPSE_NEAR.toFixed(2)}) / log(${GLIMPSE_SPAN.toFixed(1)});
        gl_FragColor = vec4(sum * 0.25, clamp(far, 0.0, 1.0));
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
  let small: WebGLRenderTarget | undefined;
  let asked: ((sight: Glimpse | null) => void)[] = [];
  let coming = false;
  return {
    /** Somebody waits for one, and none is on its way. */
    get wanted(): boolean {
      return asked.length > 0 && !coming;
    },
    want: () =>
      new Promise<Glimpse | null>((resolve) => {
        asked.push(resolve);
      }),
    /** Build the program for it while nobody waits for a frame. */
    compile(renderer: WebGLRenderer) {
      renderer.compile(scene, flat);
    },
    take(
      renderer: WebGLRenderer,
      drawn: WebGLRenderTarget,
      near: number,
      far: number,
      fov: number,
    ) {
      const width = WIDE;
      const height = Math.max(2, Math.round((WIDE * drawn.height) / drawn.width));
      small ??= new WebGLRenderTarget(width, height, { depthBuffer: false });
      small.setSize(width, height);
      uniforms.image.value = drawn.texture;
      uniforms.distances.value = drawn.depthTexture;
      uniforms.lens.value.set(near, far);
      uniforms.step.value.set(0.5 / width, 0.5 / height);
      const { info, autoClear } = renderer;
      const { autoReset } = info;
      info.autoReset = false;
      renderer.autoClear = true;
      renderer.setRenderTarget(small);
      renderer.render(scene, flat);
      info.autoReset = autoReset;
      renderer.autoClear = autoClear;
      const tell = asked;
      asked = [];
      coming = true;
      const answer = (sight: Glimpse | null) => {
        coming = false;
        for (const one of tell) one(sight);
      };
      renderer
        .readRenderTargetPixelsAsync(small, 0, 0, width, height, new Uint8Array(width * height * 4))
        .then(
          (pixels) => {
            answer({ width, height, pixels: pixels as Uint8Array, fov });
          },
          () => {
            answer(null);
          },
        );
    },
    dispose() {
      for (const one of asked.splice(0)) one(null);
      small?.dispose();
      triangle.dispose();
      material.dispose();
    },
  };
}

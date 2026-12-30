import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  type PerspectiveCamera,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import type { createSeaLight } from './sea-light';
import { CURTAIN_ENDS, seaWater } from './sea-optics';
import { picture } from './sea-view';

/** Pixels of the picture, each way, that share one line of sight. The light is softer than that. */
const COARSE = 4;
const HOP = 2;
const STEPS = CURTAIN_ENDS[3] / HOP;

/**
 * The curtains of light that stand in the water depend on nothing but the line of sight, and on how
 * much of it there is. So they are added up once for each few pixels, before the world is drawn, to
 * four distances. Every surface then looks up how much of that light lies in front of it.
 */
export function createCurtains(sea: ReturnType<typeof createSeaLight>['uniforms']) {
  let target: WebGLRenderTarget | undefined;
  const across = { value: new Vector3() };
  const upward = { value: new Vector3() };
  const ahead = { value: new Vector3() };
  const eye = { value: new Vector3() };
  const material = new ShaderMaterial({
    uniforms: {
      across,
      upward,
      ahead,
      eye,
      seaEyeDepth: sea.seaEyeDepth,
      seaTime: sea.seaTime,
      seaWeb: sea.seaWeb,
      seaTable: sea.seaTable,
      seaBeam: sea.seaBeam,
    },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      uniform vec3 across, upward, ahead;
      varying vec3 sight;
      void main() {
        sight = ahead + across * position.x + upward * position.y;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      varying vec3 sight;
      uniform vec3 eye;
      uniform float seaEyeDepth, seaTime;
      ${seaWater}
      void main() {
        vec3 ray = normalize(sight);
        float level = eye.y + seaEyeDepth;
        float sum = 0.0, weight = 0.0;
        vec4 bands = vec4(0.0);
        for (int i = 0; i < ${STEPS}; i++) {
          float along = ${HOP.toFixed(1)} * (float(i) + 0.5);
          vec3 p = eye + ray * along;
          float down = level - p.y;
          if (down >= 0.0) {
            float web = seaCurtainAt(p, down, seaTime, 2.8);
            float here = exp(-0.05 * along - 0.022 * down);
            sum += here * web;
            weight += here;
          }
          float light = sum / max(1.0, weight);
          if (i < ${CURTAIN_ENDS[0] / HOP}) bands.x = light;
          if (i < ${CURTAIN_ENDS[1] / HOP}) bands.y = light;
          if (i < ${CURTAIN_ENDS[2] / HOP}) bands.z = light;
          bands.w = light;
        }
        gl_FragColor = bands;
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
  const into = () => {
    if (!target) {
      target = picture(false);
      target.depthBuffer = false;
    }
    return target;
  };
  return {
    /** Has its shader built before anybody dives. Nothing waits for it. */
    warm(renderer: WebGLRenderer) {
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(into());
      renderer.compile(scene, flat);
      renderer.setRenderTarget(before);
    },
    /** Draws with it once, where nobody sees it. A driver only finishes a shader then. */
    use(renderer: WebGLRenderer) {
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(into());
      renderer.render(scene, flat);
      renderer.setRenderTarget(before);
    },
    /** `width` and `height` are those of the picture that the world is about to be drawn into. */
    draw(renderer: WebGLRenderer, camera: PerspectiveCamera, width: number, height: number) {
      size.set(Math.ceil(width / COARSE), Math.ceil(height / COARSE));
      const target = into();
      if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
      camera.updateMatrixWorld();
      camera.matrixWorld.extractBasis(across.value, upward.value, ahead.value);
      const { elements } = camera.projectionMatrix;
      across.value.divideScalar(elements[0]);
      upward.value.divideScalar(elements[5]);
      ahead.value.negate();
      eye.value.setFromMatrixPosition(camera.matrixWorld);
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, flat);
      renderer.setRenderTarget(before);
      sea.seaCurtains.value = target.texture;
      sea.seaCurtainPixels.value.set(1 / (size.x * COARSE), 1 / (size.y * COARSE));
    },
    dispose() {
      target?.dispose();
      triangle.dispose();
      material.dispose();
    },
  };
}

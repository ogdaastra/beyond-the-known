import {
  ACESFilmicToneMapping,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
  type Object3D,
} from 'three';
import {
  QUALITY_PRESETS,
  SYSTEM_ORDER,
  type GameSystem,
  type QualityPreset,
  type QualitySettings,
  type RenderLayer,
  type RenderService,
  type RenderStats,
} from '../contracts';

const LAYER_INDEX: Readonly<Record<RenderLayer, number>> = { world: 0, effects: 1, debug: 2 };
const MAX_PIXEL_RATIO = 2;

export interface ThreeRenderService extends RenderService {
  readonly renderer: WebGLRenderer;
  render(): void;
  resize(): void;
  dispose(): void;
}

/**
 * Baseline WebGL 2 renderer. M0 scaffold: Agent 1 owns and evolves this (sky, atmosphere,
 * shadows, post-processing, quality scaling). Throws if WebGL 2 is unavailable.
 */
export function createThreeRenderService(
  canvas: HTMLCanvasElement,
  initialPreset: QualityPreset = 'medium',
): ThreeRenderService {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;

  const scene = new Scene();
  const camera = new PerspectiveCamera(70, 1, 0.1, 5000);
  for (const index of Object.values(LAYER_INDEX)) camera.layers.enable(index);

  let quality: QualitySettings = QUALITY_PRESETS[initialPreset];

  const resize = (): void => {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO) * quality.resolutionScale,
    );
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.far = quality.viewDistance;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  return {
    renderer,
    scene,
    camera,
    get quality() {
      return quality;
    },
    add(object: Object3D, layer: RenderLayer = 'world') {
      const index = LAYER_INDEX[layer];
      object.traverse((child) => {
        child.layers.set(index);
      });
      scene.add(object);
    },
    remove(object: Object3D) {
      scene.remove(object);
    },
    setQuality(preset: QualityPreset) {
      quality = QUALITY_PRESETS[preset];
      resize();
    },
    stats(): RenderStats {
      const { render, memory } = renderer.info;
      return {
        drawCalls: render.calls,
        triangles: render.triangles,
        geometries: memory.geometries,
        textures: memory.textures,
      };
    },
    render() {
      renderer.render(scene, camera);
    },
    resize,
    dispose() {
      window.removeEventListener('resize', resize);
      renderer.dispose();
    },
  };
}

export function createRenderSystem(service: ThreeRenderService): GameSystem {
  return {
    id: 'render',
    order: SYSTEM_ORDER.render,
    update: () => {
      service.render();
    },
    dispose: () => {
      service.dispose();
    },
  };
}

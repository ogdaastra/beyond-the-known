import {
  Box3,
  DepthTexture,
  Frustum,
  LinearFilter,
  Matrix4,
  PerspectiveCamera,
  Plane,
  SRGBColorSpace,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Object3D,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { WaterSurface } from '../contracts';

const WORLD = 0;
const EFFECTS = 1;

/**
 * A picture with exactly the colours that would have gone to the screen, drawn with the same
 * shader programs. Three only does that for a target that it believes belongs to a headset.
 */
export function picture(depth: boolean): WebGLRenderTarget {
  const target = new WebGLRenderTarget(1, 1, { minFilter: LinearFilter, magFilter: LinearFilter });
  target.texture.colorSpace = SRGBColorSpace;
  target.texture.internalFormat = 'RGBA8';
  target.texture.generateMipmaps = false;
  if (depth) target.depthTexture = new DepthTexture(1, 1);
  return Object.assign(target, { isXRRenderTarget: true });
}

/** A camera on the other side of the surface, looking at what the surface shows. */
export function mirrorCamera(camera: PerspectiveCamera, level: number, mirror: PerspectiveCamera) {
  const e = camera.matrixWorld.elements;
  const up = new Vector3(e[4], -e[5], e[6]);
  const back = new Vector3(e[8], -e[9], e[10]);
  const right = new Vector3().crossVectors(up, back);
  mirror.matrixWorld.makeBasis(right, up, back).setPosition(e[12], 2 * level - e[13], e[14]);
  mirror.matrixWorldInverse.copy(mirror.matrixWorld).invert();
  mirror.projectionMatrix.copy(camera.projectionMatrix);
  // Tilt the near plane onto the water, so that nothing below it is drawn. Lengyel's method.
  const plane = new Plane(new Vector3(0, 1, 0), 0.03 - level).applyMatrix4(
    mirror.matrixWorldInverse,
  );
  const clip = new Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const p = mirror.projectionMatrix.elements;
  const corner = new Vector4(
    (Math.sign(clip.x) + p[8]) / p[0],
    (Math.sign(clip.y) + p[9]) / p[5],
    -1,
    (1 + p[10]) / p[14],
  );
  clip.multiplyScalar(2 / clip.dot(corner));
  p[2] = clip.x;
  p[6] = clip.y;
  p[10] = clip.z + 1;
  p[14] = clip.w;
  mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
}

/**
 * What the surface of the sea shows of the world: the part behind it, which it bends, and the part
 * above it, which it reflects. Each is one more drawing of the scene, so a machine that draws
 * without a graphics card goes without them.
 */
export function createSeaView() {
  let behind: WebGLRenderTarget | undefined;
  let mirror: WebGLRenderTarget | undefined;
  const uniforms = {
    /** 0 for neither, 1 with what is behind the surface, 2 with its reflection as well. */
    seaPasses: { value: 0 },
    seaBehind: { value: null as Texture | null },
    seaBehindDepth: { value: null as Texture | null },
    seaMirror: { value: null as Texture | null },
    seaMirrorFrame: { value: new Matrix4() },
    seaFrame: { value: new Matrix4() },
    seaLens: { value: new Vector2(0.1, 1000) },
    seaPixels: { value: new Vector2(1, 1) },
  };
  const probe = new PerspectiveCamera();
  probe.matrixAutoUpdate = probe.matrixWorldAutoUpdate = false;
  const size = new Vector2();
  const box = new Box3();
  const frustum = new Frustum();
  const frame = new Matrix4();
  const slab: Box3[] = [];
  let level = 0;
  function fit(target: WebGLRenderTarget, share: number) {
    const width = Math.max(1, Math.round(size.x * share));
    const height = Math.max(1, Math.round(size.y * share));
    if (target.width !== width || target.height !== height) target.setSize(width, height);
  }
  return {
    uniforms,
    replace(surfaces: readonly WaterSurface[]) {
      slab.length = 0;
      for (const { min, max, surfaceY } of surfaces) {
        slab.push(
          box
            .clone()
            .set(
              new Vector3(min[0], surfaceY - 0.1, min[1]),
              new Vector3(max[0], surfaceY + 0.1, max[1]),
            ),
        );
        level = surfaceY;
      }
    },
    /** Call straight before the world is drawn. `hide` is what the surface must not show. */
    draw(
      renderer: WebGLRenderer,
      scene: Scene,
      camera: PerspectiveCamera,
      hide: Object3D,
      submerged: boolean,
      wanted: boolean,
    ) {
      uniforms.seaPasses.value = 0;
      if (!wanted || !slab.length) return;
      camera.updateWorldMatrix(true, false);
      frame.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(frame);
      if (!slab.some((each) => frustum.intersectsBox(each))) return;
      renderer.getDrawingBufferSize(size);
      const auto = scene.matrixWorldAutoUpdate;
      const shadows = renderer.shadowMap.autoUpdate;
      const before = renderer.getRenderTarget();
      const shown = hide.visible;
      hide.visible = false;
      try {
        scene.updateMatrixWorld();
        scene.matrixWorldAutoUpdate = false;
        renderer.shadowMap.autoUpdate = false;
        behind ??= picture(true);
        fit(behind, 1);
        probe.near = camera.near;
        probe.far = camera.far;
        probe.matrixWorld.copy(camera.matrixWorld);
        probe.matrixWorldInverse.copy(camera.matrixWorldInverse);
        probe.projectionMatrix.copy(camera.projectionMatrix);
        probe.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
        probe.layers.set(WORLD);
        renderer.setRenderTarget(behind);
        renderer.render(scene, probe);
        uniforms.seaPasses.value = 1;
        uniforms.seaBehind.value = behind.texture;
        uniforms.seaBehindDepth.value = behind.depthTexture;
        uniforms.seaFrame.value.copy(frame);
        uniforms.seaLens.value.set(camera.near, camera.far);
        uniforms.seaPixels.value.set(1 / size.x, 1 / size.y);
        if (!submerged && camera.matrixWorld.elements[13] > level) {
          mirror ??= picture(false);
          fit(mirror, 0.6);
          mirrorCamera(camera, level, probe);
          probe.layers.enable(EFFECTS);
          renderer.setRenderTarget(mirror);
          renderer.render(scene, probe);
          uniforms.seaMirror.value = mirror.texture;
          uniforms.seaMirrorFrame.value.multiplyMatrices(
            probe.projectionMatrix,
            probe.matrixWorldInverse,
          );
          uniforms.seaPasses.value = 2;
        }
      } finally {
        renderer.setRenderTarget(before);
        hide.visible = shown;
        scene.matrixWorldAutoUpdate = auto;
        renderer.shadowMap.autoUpdate = shadows;
      }
    },
    dispose() {
      for (const target of [behind, mirror]) {
        target?.depthTexture?.dispose();
        target?.dispose();
      }
      behind = mirror = undefined;
    },
  };
}

/** Drawing in software is a stand-in for a graphics card, and has no time for a second look. */
export function drawsInSoftware(renderer: Pick<WebGLRenderer, 'getContext'>): boolean {
  const gl = renderer.getContext();
  const names = gl.getExtension('WEBGL_debug_renderer_info');
  const name: unknown = gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(name));
}

import {
  Box3,
  DepthTexture,
  Frustum,
  LinearFilter,
  MathUtils,
  Matrix4,
  PerspectiveCamera,
  Plane,
  SRGBColorSpace,
  StaticDrawUsage,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Mesh,
  type Object3D,
  type RenderItem,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { WaterSurface } from '../contracts';
import { createGlimpse } from './glimpse';

const WORLD = 0;
const EFFECTS = 1;
/** Frames for which the view has to keep still before an answer about it counts for all of it. */
const CALM = 6;
/** What still is: the cosine of a fifth of a degree, and metres, from one frame to the next. */
const TURN = Math.cos(0.2 * MathUtils.DEG2RAD);
const STEP = 0.12;
/** Frames without a glimpse of it, so that a gap between swaying leaves does not come and go. */
const LONG = 200;
/** The reflection's share of the width and height of the picture. Ripples hide the rest. */
const MIRROR_SHARE = 0.5;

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

/** How steeply up the steepest line of sight in the picture goes: the sine of it, 1 straight up. */
export function steepestSight({ matrixWorld, projectionMatrix }: PerspectiveCamera): number {
  const e = matrixWorld.elements;
  const wide = 1 / projectionMatrix.elements[0],
    high = 1 / projectionMatrix.elements[5];
  const [right, up, ahead] = [wide * e[1], high * e[5], -e[9]];
  // Straight up is somewhere in the picture.
  if (ahead > 0 && Math.abs(e[1]) <= wide * ahead && Math.abs(e[5]) <= high * ahead) return 1;
  let most = -1;
  const look = (x: number, y: number) => {
    most = Math.max(most, (right * x + up * y + ahead) / Math.hypot(wide * x, high * y, 1));
  };
  // Otherwise it is on the edge, in a corner or where the edge comes nearest to straight up.
  for (const side of [-1, 1]) {
    look(side, side);
    look(side, -side);
    const [row, column] = [up * side + ahead, right * side + ahead];
    const x = (right * (high * high + 1)) / (row * wide * wide);
    const y = (up * (wide * wide + 1)) / (column * high * high);
    if (row > 0 && Math.abs(x) < 1) look(x, side);
    if (column > 0 && Math.abs(y) < 1) look(side, y);
  }
  return most;
}

/**
 * Whether an eye this deep can make out the surface through water that hides everything `sight`
 * metres away. The shortest way to it is along the steepest line of sight in the picture.
 */
export function surfaceShows(camera: PerspectiveCamera, depth: number, sight: number): boolean {
  return depth <= sight * steepestSight(camera);
}

/**
 * Whether anything over the water may show through its surface, for an eye that has to look up more
 * steeply than `window`, a tangent, to see out of it. Everywhere else the surface is a mirror.
 */
export function seesOut(camera: PerspectiveCamera, window: number): boolean {
  const steep = steepestSight(camera);
  return window <= 0 || steep >= 1 || steep > window * Math.sqrt(1 - steep * steep);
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
 * How many rows of the reflection, from the bottom, the surface can show. It only ever looks up, and
 * everything above its horizon looks down.
 */
export function mirrorRows(mirror: PerspectiveCamera, height: number): number {
  const { elements: e } = mirror.matrixWorld;
  const p = mirror.projectionMatrix.elements;
  const falls = -e[5] / p[5];
  if (falls < 0.01) return height;
  const horizon = (Math.abs(e[1] / p[0]) - e[9]) / falls;
  // Two more, because the surface reads between the pixels.
  const rows = Math.ceil((horizon * 0.5 + 0.5) * height) + 2;
  return MathUtils.clamp(rows, 1, height);
}

/**
 * What the surface of the sea shows of the world: the part behind it, which it bends, and the part
 * above it, which it reflects. The first is copied out of the picture just before the surface goes
 * over it. The second is one more drawing of the scene, small and without detail. A machine that
 * draws without a graphics card goes without both.
 */
export function createSeaView() {
  let behind: WebGLRenderTarget | undefined;
  let mirror: WebGLRenderTarget | undefined;
  let copy: ((into: WebGLRenderTarget) => boolean) | undefined;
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
  probe.layers.set(WORLD);
  probe.layers.enable(EFFECTS);
  const box = new Box3();
  const frustum = new Frustum();
  const frame = new Matrix4();
  const slab: Box3[] = [];
  let level = 0;
  const glimpse = createGlimpse();
  const was = new Matrix4();
  let calm = 0;
  let unseen = 0;
  /** Whether the eye has looked the same way, from about the same place, for a few frames. */
  function still({ matrixWorld }: PerspectiveCamera) {
    const e = matrixWorld.elements;
    const w = was.elements;
    const turned = Math.min(
      e[8] * w[8] + e[9] * w[9] + e[10] * w[10],
      e[4] * w[4] + e[5] * w[5] + e[6] * w[6],
    );
    const gone = Math.hypot(e[12] - w[12], e[13] - w[13], e[14] - w[14]);
    calm = turned > TURN && gone < STEP ? calm + 1 : 0;
    was.copy(matrixWorld);
    return calm >= CALM;
  }
  function fit(target: WebGLRenderTarget, width: number, height: number) {
    if (target.width !== width || target.height !== height) target.setSize(width, height);
  }
  return {
    uniforms,
    /** There is water on every side of the eye, and not only at one level. */
    enclosed: false,
    get level() {
      return level;
    },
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
    /**
     * Call straight before the world is drawn, with every matrix in it up to date, into a picture of this size. `hide` is what the
     * surface must not show, `reflect` surrounds the drawing of the reflection, and `take` copies
     * what is in the picture so far, or says that there is nothing in it to be seen through the
     * surface.
     */
    draw(
      renderer: WebGLRenderer,
      scene: Scene,
      camera: PerspectiveCamera,
      hide: Object3D,
      submerged: boolean,
      /** Waves have broken it up, so there is nothing to be seen in it but the sky. */
      broken: boolean,
      /** How steeply up an eye under water has to look to see out of it, as a tangent. 0 if unknown. */
      window: number,
      { width, height }: { readonly width: number; readonly height: number },
      reflect: (eye: PerspectiveCamera, height: number, draw: () => void) => void,
      take: (into: WebGLRenderTarget) => boolean,
    ) {
      uniforms.seaPasses.value = 0;
      copy = undefined;
      if (!slab.length) return;
      camera.updateWorldMatrix(true, false);
      const steady = still(camera);
      frame.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(frame);
      if (!this.enclosed && !slab.some((each) => frustum.intersectsBox(each))) return;
      const under = this.enclosed || submerged || camera.matrixWorld.elements[13] <= level;
      // The sea lies under all of the land, so it is nearly always somewhere in view, and nearly
      // always behind something.
      const seen = under || glimpse.seen(renderer);
      unseen = seen ? 0 : unseen + 1;
      // A copy of the picture so far stops the graphics card halfway, only for nobody to see it.
      if (unseen > LONG && steady) return;
      if (submerged && !this.enclosed && !seesOut(camera, window)) return;
      behind ??= picture(true);
      fit(behind, width, height);
      uniforms.seaBehind.value = behind.texture;
      uniforms.seaBehindDepth.value = behind.depthTexture;
      uniforms.seaFrame.value.copy(frame);
      uniforms.seaLens.value.set(camera.near, camera.far);
      uniforms.seaPixels.value.set(1 / width, 1 / height);
      copy = take;
      if (under || broken || !seen) {
        uniforms.seaPasses.value = 1;
        return;
      }
      const shadows = renderer.shadowMap.autoUpdate;
      const before = renderer.getRenderTarget();
      const shown = hide.visible;
      hide.visible = false;
      try {
        renderer.shadowMap.autoUpdate = false;
        const target = (mirror ??= picture(false));
        fit(
          target,
          Math.max(1, Math.round(width * MIRROR_SHARE)),
          Math.max(1, Math.round(height * MIRROR_SHARE)),
        );
        probe.near = camera.near;
        probe.far = camera.far;
        mirrorCamera(camera, level, probe);
        target.scissorTest = true;
        target.scissor.set(0, 0, target.width, mirrorRows(probe, target.height));
        renderer.setRenderTarget(target);
        reflect(probe, target.height, () => {
          renderer.render(scene, probe);
        });
        uniforms.seaMirror.value = target.texture;
        uniforms.seaMirrorFrame.value.multiplyMatrices(
          probe.projectionMatrix,
          probe.matrixWorldInverse,
        );
        uniforms.seaPasses.value = 2;
      } finally {
        renderer.setRenderTarget(before);
        hide.visible = shown;
        renderer.shadowMap.autoUpdate = shadows;
      }
    },
    /** Call when the first part of the surface is about to be drawn. */
    reach() {
      if (behind && copy && !copy(behind)) uniforms.seaPasses.value = 0;
      copy = undefined;
    },
    /** Call right before and right after one part of the surface is drawn. */
    watch: glimpse.open,
    unwatch: glimpse.close,
    dispose() {
      for (const target of [behind, mirror]) {
        target?.depthTexture?.dispose();
        target?.dispose();
      }
      behind = mirror = undefined;
      glimpse.dispose();
    },
  };
}

/** Set in `userData` of what is only ever in the air, though its own place does not say so. */
export const ALOFT = 'aloft';

const box = new Box3();
/** Whether all of it is above the surface, and the ripples on a pool or a stream with it. */
function aloft(object: Object3D & Partial<Pick<Mesh, 'geometry'>>, level: number): boolean {
  const { frustumCulled, matrixWorld, userData } = object;
  if (matrixWorld.elements[13] > level + 0.01 || userData[ALOFT] === true) return true;
  const { geometry } = object;
  if (!frustumCulled || !geometry || 'isInstancedMesh' in object) return false;
  // Whatever moves about has a ball at most, because that is needed for other things too.
  const shape = geometry.attributes['position'];
  if (!shape || !('usage' in shape) || shape.usage !== StaticDrawUsage) return false;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  return (
    !!geometry.boundingBox &&
    box.copy(geometry.boundingBox).applyMatrix4(matrixWorld).min.y > level + 0.3
  );
}

/**
 * Whatever stands on the far side of the surface has to be drawn before it, to be seen through it.
 * Everything transparent on this side comes after. Otherwise from the back to the front, as usual.
 */
export function transparentOrder(level: number, submerged: boolean, surface: Object3D) {
  const known = new Map<Object3D, number>();
  const find = (object: RenderItem['object']) => {
    if (object.parent === surface) return 1;
    const far = submerged ? aloft(object, level) : object.matrixWorld.elements[13] < level - 0.01;
    return far ? 0 : 2;
  };
  const beyond = ({ object }: RenderItem) => {
    let order = known.get(object);
    if (order === undefined) known.set(object, (order = find(object)));
    return order;
  };
  // Some of what is in the air goes over everything else there, but never over the sea.
  const wet = ({ object }: RenderItem) => (submerged && object.userData[ALOFT] === true ? 0 : 1);
  return (a: RenderItem, b: RenderItem) =>
    a.groupOrder - b.groupOrder ||
    wet(a) - wet(b) ||
    a.renderOrder - b.renderOrder ||
    beyond(a) - beyond(b) ||
    b.z - a.z ||
    a.id - b.id;
}

/** Drawing in software is a stand-in for a graphics card, and has no time for a second look. */
export function drawsInSoftware(renderer: Pick<WebGLRenderer, 'getContext'>): boolean {
  const gl = renderer.getContext();
  const names = gl.getExtension('WEBGL_debug_renderer_info');
  const name: unknown = gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(name));
}

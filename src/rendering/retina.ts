import {
  BufferGeometry,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  MathUtils,
  Matrix3,
  Mesh,
  OrthographicCamera,
  RGFormat,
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
import type { LitScreen } from '../contracts';
import type { Bare } from './signs';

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
/** The same for the sun, which is far stronger and needs no eye that is used to the dark. */
const SUN = 3;
/** How far from the middle of the sun it burns, in radians. White clouds and sand beside it do not. */
const DISC = 0.075;
/** Seconds into the sun that do nothing, and after which it burns as fast as it can. */
const GLANCE = [0.4, 1.4] as const;
/**
 * The same for the screen on their wrist, which is far weaker than a lamp, and the strongest mark that
 * it can leave. A glance at it leaves next to nothing.
 */
export const [SCREEN, FAINT] = [4.5, 0.42] as const;
/** Share of the strongest mark that a flash leaves in each second of it. */
const FLASH = 5;

/** Seconds until nothing is left of a mark that strong. */
export const lasts = (mark: number): number => FADES * Math.log(1 + mark / (FADES * WANES));

/** What may leave a mark now. Each from 0 to 1. */
export interface Glare {
  readonly flash: number;
  /** How used to the dark they are. */
  readonly dark: number;
  /** How much the sun dazzles them. */
  readonly sun: number;
  /** Which way the sun is. */
  readonly way: Vector3;
  /** What they read off their wrist. */
  readonly screen: LitScreen | null;
}

/** Whether anything at all could leave a mark now. */
export const wakeful = ({ dark, sun }: Glare): boolean => tender(dark) > 0 || sun > 0;

/** How easily light burns itself in. By day, and in a lit room, it does not at all. */
export const tender = (dark: number): number => MathUtils.smoothstep(dark, 0.3, 0.8);

/** How fast the sun burns itself in after that many seconds of it. A glance does nothing. */
export const sears = (stared: number): number => MathUtils.smoothstep(stared, ...GLANCE);

/**
 * What bright light leaves behind in an eye that is used to the dark, in its own shape and where it
 * fell. It stays put when the head turns, because it is in the eye and not in the world. The picture
 * itself says what was bright, so a branch before a lamp is in the mark as well, and behind closed lids
 * or a hand there is nothing to add. It never springs up: it grows for as long as they look, and comes
 * out from under the light as they look away. By day only the sun is strong enough, for whoever keeps
 * looking into it, and otherwise none of this is drawn.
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
    /** The picture without the signs in it, and where those are. */
    bare: { value: null as Texture | null },
    signs: { value: null as Texture | null },
    signed: { value: false },
    dt: { value: 0 },
    /** What a flash adds, what a lamp adds, and one texel. */
    adds: { value: new Vector4() },
    /** Where the sun is in the picture, how much it adds, and one part of its reach there. */
    sun: { value: new Vector4() },
    /** How much of any other light covers a mark. By day there is too much of it. */
    veils: { value: 1 },
    /** From a place in the picture to one on the screen, how much that adds, and whether it is a sheet. */
    plane: { value: new Matrix3() },
    reads: { value: new Vector2() },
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
      uniform sampler2D image, before, bare, signs;
      uniform bool signed;
      uniform float dt;
      uniform vec4 adds, sun;
      uniform float veils;
      uniform mat3 plane;
      uniform vec2 reads;
      vec3 seen(sampler2D from) {
        return 0.25 * (texture2D(from, at + adds.zw * vec2(0.5, 0.5)).rgb
          + texture2D(from, at + adds.zw * vec2(-0.5, 0.5)).rgb
          + texture2D(from, at + adds.zw * vec2(0.5, -0.5)).rgb
          + texture2D(from, at - adds.zw * vec2(0.5, 0.5)).rgb);
      }
      float signAt(vec2 off) { return texture2D(signs, at + adds.zw * off).a; }
      void main() {
        // The mark, and how much of it is still covered.
        vec2 was = texture2D(before, at).rg;
        float mark = was.r;
        // It runs out a little into what is round it while it goes.
        vec2 by = adds.zw * 1.5;
        mark = mix(mark, 0.25 * (texture2D(before, at + by).r + texture2D(before, at - by).r
          + texture2D(before, at + vec2(by.x, -by.y)).r + texture2D(before, at + vec2(-by.x, by.y)).r), 0.04);
        mark = max(0.0, mark - dt * (mark * ${(1 / FADES).toFixed(4)} + ${WANES.toFixed(4)}));
        // The screen on their wrist. The page lays its sheet over this picture, so its light is
        // not in here. That is paler than the signs on the glass, which are thin and run out sooner.
        vec3 on = plane * vec3(at * 2.0 - 1.0, 1.0);
        vec2 edge = abs(on.xy / max(on.z, 0.00001) - 0.5);
        float screen = on.z > 0.0 && reads.x > 0.0
          ? smoothstep(0.5, 0.47, edge.x) * smoothstep(0.5, 0.46, edge.y) : 0.0;
        vec3 here = seen(image);
        if (signed) {
          // What is only there for the player is not in their eyes, but whatever is behind it is.
          float sign = max(signAt(vec2(0.0)), max(max(signAt(vec2(1.0)), signAt(vec2(-1.0))),
            max(signAt(vec2(1.0, -1.0)), signAt(vec2(-1.0, 1.0)))));
          here = mix(here, seen(bare), smoothstep(0.0, 0.1, sign) * (1.0 - screen));
        }
        float light = dot(here, vec3(0.36, 0.54, 0.1));
        float read = screen * (reads.y > 0.5 ? 0.3 + 0.1 * smoothstep(0.42, 0.47, max(edge.x, edge.y))
          : smoothstep(0.25, 0.6, light));
        // A flash lights whole clouds, and the brightest of them are what stays.
        float flash = adds.x * smoothstep(0.68, 0.94, light);
        float bright = smoothstep(0.78, 0.97, light) * (1.0 - screen);
        vec2 off = (at - sun.xy) * vec2(adds.w / adds.z, 1.0) * sun.w;
        float disc = sun.z > 0.0 ? bright * (1.0 - smoothstep(0.5, 1.0, length(off))) : 0.0;
        float gain = flash + max(adds.y * bright, sun.z * disc);
        gain += reads.x * read * (1.0 - smoothstep(${(0.7 * FAINT).toFixed(3)}, ${FAINT.toFixed(3)}, mark));
        float cover = max(was.g * exp(-dt / ${EMERGES.toFixed(2)}), ${COVERS.toFixed(2)} * max(disc, veils * bright));
        // Nothing may lie over what they are reading, nor over the glass that holds the sheet up.
        cover = max(cover, max(screen, reads.x * reads.y > 0.0 ? smoothstep(0.5, 0.78, light) : 0.0));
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
  /** Seconds that they have looked into the sun. It is forgotten as fast as it adds up. */
  let stared = 0;
  const spot = new Vector3();

  return {
    /** The marks, or null while there are none. */
    get marks(): Texture | null {
      return left > 0 && targets ? targets[0].texture : null;
    },
    clear() {
      left = stared = 0;
    },
    /** Draws with it once, where nobody sees it, or the first look into the sun would stop the picture. */
    use(renderer: WebGLRenderer) {
      targets ??= [make(), make()];
      const target = renderer.getRenderTarget();
      renderer.setRenderTarget(targets[0]);
      renderer.render(scene, flat);
      renderer.setRenderTarget(target);
    },
    /** Take in the picture that has just been finished. */
    take(
      renderer: WebGLRenderer,
      image: Texture,
      dt: number,
      { flash, dark, sun, way, screen }: Glare,
      camera: PerspectiveCamera,
      hidden: Bare | null = null,
    ): void {
      const burns = tender(dark);
      stared = MathUtils.clamp(stared + (sun > 0.5 ? dt : -dt), 0, GLANCE[1]);
      const sunny = sun * sears(stared);
      flashed = Math.max(flashed, flash * burns);
      left -= dt;
      since += dt;
      const adds = burns > 0 || sunny > 0;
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
      uniforms.signed.value = !!hidden;
      uniforms.bare.value = hidden?.world ?? null;
      uniforms.signs.value = hidden?.signs ?? null;
      uniforms.dt.value = step;
      uniforms.adds.value.set(flashed * FLASH, burns / LAMP, 1 / width, 1 / LINES);
      flashed = 0;
      spot.copy(camera.position).add(way).project(camera);
      // Half of the picture's height is the tangent of half of its angle.
      const reach = DISC / (2 * Math.tan(MathUtils.degToRad(camera.fov) / 2));
      uniforms.sun.value.set(0.5 + 0.5 * spot.x, 0.5 + 0.5 * spot.y, sunny / SUN, 1 / reach);
      uniforms.veils.value = burns;
      const reads = screen && screen.up > 0.5;
      uniforms.reads.value.set(reads ? burns / SCREEN : 0, Number(!!screen?.sheet));
      if (reads) uniforms.plane.value.copy(screen.plane).invert();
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

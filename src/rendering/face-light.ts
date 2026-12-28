import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  LinearFilter,
  MathUtils,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { FaceLight, OwnEyes } from '../contracts';

/** The picture is read off in so few cells. Nobody looks at them. */
const [ACROSS, DOWN] = [16, 9];
/** Seconds between two readings. A flash of lightning is longer than this. */
const EVERY = 1 / 15;
/** Share of all they see that has to be glaring, for a first gleam and for all of it. */
const GLARES = [0.0003, 0.0025] as const;
/** How bright the rest may be. Against anything paler a face in the glass is lost. */
const DIM = [0.16, 0.34] as const;
/** Down here are their own hands with their screens, which are always lit and say nothing. */
const HANDS = [-0.75, -0.3] as const;
/** Size in pixels of the picture of their eyes. It is never sharp. */
const [WIDE, HIGH] = [256, 128];

/**
 * How bright a light shines into their face, from where, and in which colour. In each cell the colour
 * is that of what glares, by how much of it there is, and the last number is how bright all of it is.
 */
export function readFace(cells: Uint8Array, tan: number, aspect: number, into: FaceLight): void {
  let [glares, all, many, x, y] = [0, 0, 0, 0, 0];
  const { colour, way } = into;
  colour.setRGB(0, 0, 0);
  for (let i = 0; i < ACROSS * DOWN; i++) {
    const high = ((Math.floor(i / ACROSS) + 0.5) / DOWN) * 2 - 1;
    const counts = MathUtils.smoothstep(high, ...HANDS);
    const [r, g, b, light] = [0, 1, 2, 3].map((n) => (cells[4 * i + n] ?? 0) / 255) as [
      number,
      number,
      number,
      number,
    ];
    const most = Math.max(r, g, b) * counts;
    glares += most;
    all += light * counts;
    many += counts;
    x += most * ((((i % ACROSS) + 0.5) / ACROSS) * 2 - 1);
    y += most * high;
    colour.r += r * counts;
    colour.g += g * counts;
    colour.b += b * counts;
  }
  const dim = Math.max(0, all - glares) / Math.max(1, many - glares);
  into.level =
    MathUtils.smoothstep(glares / many, ...GLARES) * (1 - MathUtils.smoothstep(dim, ...DIM));
  if (glares <= 0) return;
  way.set((x / glares) * tan * aspect, (y / glares) * tan, -1).normalize();
  colour.multiplyScalar(1 / Math.max(colour.r, colour.g, colour.b));
}

/**
 * What falls into the face of somebody with a mask on, and their own eyes in its glass. The picture
 * itself says how bright it is out there, so whatever stands before a lamp keeps it off their face.
 */
export function createFaceLight() {
  const cells = new WebGLRenderTarget(ACROSS, DOWN, { depthBuffer: false });
  const pixels = new Uint8Array(ACROSS * DOWN * 4);
  const image = { value: null as Texture | null };
  const material = new ShaderMaterial({
    uniforms: { image },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 at;
      void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      varying vec2 at;
      uniform sampler2D image;
      void main() {
        vec4 sum = vec4(0.0);
        for (int i = 0; i < 64; i++) {
          vec2 off = (vec2(float(i % 8), float(i / 8)) - 3.5) / 8.0;
          vec3 here = texture2D(image, at + off / vec2(${ACROSS.toFixed(1)}, ${DOWN.toFixed(1)})).rgb;
          float light = dot(here, vec3(0.36, 0.54, 0.1));
          sum += vec4(here * smoothstep(0.7, 0.88, light), light);
        }
        gl_FragColor = sum / 64.0;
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
  const was = new Color();
  const black = new Color(0);
  let target: WebGLRenderTarget | null = null;
  let eyes: OwnEyes | null = null;
  /** Their shaders are built. */
  let ready = false;
  let asked = false;
  let reading = false;
  let closed = false;
  let since = 0;

  function into(renderer: WebGLRenderer, to: WebGLRenderTarget, draw: () => void) {
    const { info } = renderer;
    const { autoReset } = info;
    const before = renderer.getRenderTarget();
    info.autoReset = false;
    renderer.setRenderTarget(to);
    draw();
    renderer.setRenderTarget(before);
    info.autoReset = autoReset;
  }

  return {
    set(next: OwnEyes | null) {
      if (next === eyes) return;
      if (eyes) eyes.light.level = 0;
      if (next && next.root !== eyes?.root) ready = asked = false;
      eyes = next;
    },
    /** Before the world is drawn, and only while there is something to be seen of them. */
    draw(renderer: WebGLRenderer) {
      if (!eyes || (asked && !(ready && eyes.shown))) return;
      const { root, camera } = eyes;
      target ??= new WebGLRenderTarget(WIDE, HIGH, {
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        samples: 4,
      });
      if (!asked) {
        asked = true;
        into(renderer, target, () => {
          void renderer.compileAsync(root, camera).then(() => {
            ready = true;
          });
        });
        return;
      }
      eyes.image.value = target.texture;
      const alpha = renderer.getClearAlpha();
      renderer.getClearColor(was);
      renderer.setClearColor(black, 0);
      into(renderer, target, () => {
        renderer.render(root, camera);
      });
      renderer.setClearColor(was, alpha);
    },
    /** Read the picture that has just been finished, or nothing of it while they are not in it. */
    take(
      renderer: WebGLRenderer,
      picture: Texture | null,
      dt: number,
      { fov, aspect }: PerspectiveCamera,
    ) {
      since += dt;
      if (!eyes) return;
      if (!picture) {
        eyes.light.level = 0;
        return;
      }
      if (reading || since < EVERY) return;
      since = 0;
      reading = true;
      image.value = picture;
      into(renderer, cells, () => {
        renderer.render(scene, flat);
      });
      // Waiting for it here would hold up the next picture.
      renderer.readRenderTargetPixelsAsync(cells, 0, 0, ACROSS, DOWN, pixels).then(
        () => {
          reading = false;
          if (eyes && !closed)
            readFace(pixels, Math.tan(MathUtils.degToRad(fov) / 2), aspect, eyes.light);
        },
        () => {
          // The graphics card is gone. Without it nothing shines.
          reading = false;
        },
      );
    },
    dispose() {
      closed = true;
      eyes = null;
      cells.dispose();
      target?.dispose();
      triangle.dispose();
      material.dispose();
    },
  };
}

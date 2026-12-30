import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  Float32BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  Points,
  RGBAFormat,
  RGFormat,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { GLIMPSE_NEAR, GLIMPSE_SPAN, type Vision } from '../contracts';
import { BACK, type Relief } from './relief';
import { uneven } from '../core/uneven';

const { atan, exp, max, min, PI, sin, tan } = Math;
const ramp = (n: number, from: number, to: number) => {
  const t = max(0, min(1, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** One memory, ready to be gone into. */
export interface Scenery {
  readonly look: ImageBitmap | HTMLCanvasElement;
  readonly relief: Relief;
  readonly fov: number;
  readonly wide: number;
}

/** Points of the net that a memory is hung on, across and up. */
const NET = [320, 180] as const;
/** Seconds: how long one place lasts, how long it takes to become the next, and both ends of a dream. */
const PLACE = 5.4;
const TURNS = 4.6;
const OPENS = 2.2;
const CLOSES = 1.7;
/** A bad one ends all at once. */
const SNAPS = 0.16;
/** Pixels from top to bottom that a dream is drawn with, at most. */
const TALL = 720;
/** Seconds that everything leaves a trace of itself. */
const TRAILS = 0.16;

/** Seconds that a dream of so many places takes. */
export const spanOf = (scenes: number, bad: boolean): number =>
  scenes * PLACE + (scenes - 1) * (TURNS - 1.6) + (bad ? 0.6 : CLOSES);

const net = (): BufferGeometry => {
  const [w, h] = NET;
  const at = new Float32Array((w + 1) * (h + 1) * 3);
  const order = new Uint32Array(w * h * 6);
  for (let y = 0, i = 0; y <= h; y++)
    for (let x = 0; x <= w; x++, i += 3) at.set([x / w, y / h, 0], i);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 6) {
      const a = y * (w + 1) + x;
      order.set([a, a + 1, a + w + 1, a + 1, a + w + 2, a + w + 1], i);
    }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(at, 3))
    .setIndex(new BufferAttribute(order, 1));
};

const vertexShader = (far: string) => `
  uniform sampler2D shape, tide;
  uniform vec2 lens;
  uniform float unit, time, fold;
  varying vec2 at;
  varying float far;
  float metres(float kept) {
    float z = ${GLIMPSE_NEAR.toFixed(2)} * pow(${GLIMPSE_SPAN.toFixed(1)}, kept) * unit;
    // What was a kilometre away is only somewhere behind.
    return z < 12.0 ? z : 12.0 + 18.0 * (1.0 - exp((12.0 - z) / 18.0));
  }
  void main() {
    // Every place in a dream is the wrong way round.
    at = 1.0 - position.xy;
    far = texture2D(shape, at).${far};
    float z = metres(far);
    vec2 to = (position.xy * 2.0 - 1.0) * lens;
    // The land breathes, and what is far away begins to rise. It goes by how far off things are on the
    // whole round here, so that nothing is ever pulled away from what it stands on.
    float deep = metres(texture2D(tide, at).a);
    vec2 on = vec2(to.x * deep, deep);
    to.y += 0.018 * sin(on.x * 0.55 + time * 0.62) * sin(on.y * 0.4 + time * 0.41);
    to.x += 0.014 * sin(on.y * 0.5 - time * 0.5);
    float up = smoothstep(2.5, 26.0, deep);
    to.y += fold * up * up * 0.18;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(to * z, -z, 1.0);
  }`;

const fragmentShader = `
  uniform sampler2D look, shape;
  uniform vec2 texel;
  uniform float time, focus, comes, goes, still;
  varying vec2 at;
  varying float far;
  float noise(vec2 p) {
    vec2 i = floor(p), f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7)),
      dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5453);
    return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
  }
  void main() {
    vec2 p = at + still * 0.0022 * vec2(sin(at.y * 21.0 + time * 1.1), cos(at.x * 17.0 + time * 0.8));
    float whole = texture2D(shape, p).g;
    // One place gives way to the next from the horizon inwards.
    float edge = far + 0.13 * (noise(at * vec2(11.0, 7.0) + time * 0.05) - 0.5)
      + 0.05 * (noise(at * vec2(37.0, 23.0)) - 0.5);
    float a = smoothstep(comes - 0.06, comes + 0.06, edge) * (1.0 - smoothstep(goes - 0.06, goes + 0.06, edge));
    // Between something near and what is behind it there never was a surface. It holds for as long as it
    // is hardly pulled, and then it is gone.
    vec2 dx = dFdx(at) / texel, dy = dFdy(at) / texel;
    float held = 2.0 * abs(dx.x * dy.y - dx.y * dy.x) / (dot(dx, dx) + dot(dy, dy));
    a *= smoothstep(0.3, 0.66, held + 0.6 * whole)
      * (1.0 - smoothstep(0.04, 0.12, abs(texture2D(shape, at).r - far)));
    if (a < 0.02) discard;
    // Eyes that are shut never quite find what they look at.
    float soft = 1.0 + 6.5 * abs(far - focus);
    float lod = max(0.0, log2(soft) - 0.4);
    vec2 r = texel * soft;
    vec3 sum = textureLod(look, p, lod).rgb * 2.0;
    sum += textureLod(look, p + r * vec2(0.92, 0.38), lod).rgb;
    sum += textureLod(look, p + r * vec2(-0.38, 0.92), lod).rgb;
    sum += textureLod(look, p + r * vec2(-0.92, -0.38), lod).rgb;
    sum += textureLod(look, p + r * vec2(0.38, -0.92), lod).rgb;
    sum += textureLod(look, p + r * vec2(1.3, -1.3) * 0.5, lod).rgb;
    sum += textureLod(look, p + r * vec2(-1.3, 1.3) * 0.5, lod).rgb;
    gl_FragColor = vec4(sum * 0.125, a);
  }`;

/** What was hidden by something nearer, made up from what is round it. */
const underShader = `
  uniform sampler2D shape;
  uniform float comes, goes;
  varying vec2 at;
  varying float far;
  void main() {
    float a = smoothstep(comes - 0.1, comes + 0.1, far) * (1.0 - smoothstep(goes - 0.1, goes + 0.1, far));
    if (a < 0.02) discard;
    gl_FragColor = vec4(texture2D(shape, at).rgb, a);
  }`;

const flatVertex = `
  varying vec2 at;
  void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }`;

const texture = (image: Texture, mips = false): Texture => {
  image.minFilter = mips ? LinearMipmapLinearFilter : LinearFilter;
  image.magFilter = LinearFilter;
  image.generateMipmaps = mips;
  image.flipY = false;
  image.needsUpdate = true;
  return image;
};

/** What a dream leaves of a skin: how much of it is lost in the distance, and in what colours. */
export interface Shade {
  readonly shadeLost: { value: number };
  readonly shadeBehind: { value: Texture | null };
  /** One over the pixels that it is drawn into. */
  readonly shadePixel: { value: Vector2 };
}
/** An animal in a dream. */
export interface Figure {
  readonly object: Object3D;
  /** Metres from end to end in life. */
  readonly metres: number;
  update(seconds: number, shown: number): void;
  dispose(): void;
}
export type DrawAnimal = (habit: string, shade: Shade) => Figure | null;

/**
 * What somebody sees who is asleep: places where they really were, from pictures that knew how far off
 * everything was. They drift about in them, and each turns into the next from its horizon inwards. It
 * is all mirrored, bubbles sink, and an animal goes by that is much too large.
 */
export class DreamVision implements Vision {
  /** Seconds since it began, and in all. */
  time = 0;
  readonly span: number;
  /** They have woken up from it, so many seconds ago. */
  private left = Infinity;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(60, 1, 0.02, 60);
  private readonly net = net();
  private readonly places: {
    readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
    readonly under: Mesh<BufferGeometry, ShaderMaterial>;
    readonly behind: Texture;
    readonly begins: number;
  }[] = [];
  private readonly textures: Texture[] = [];
  private readonly triangle = new BufferGeometry().setAttribute(
    'position',
    new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  private readonly back: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly motes: Points<BufferGeometry, ShaderMaterial>;
  private readonly visitor: Figure | null;
  private readonly shade: Shade = {
    shadeLost: { value: 0.5 },
    shadeBehind: { value: null },
    shadePixel: { value: new Vector2() },
  };
  private readonly flat = new OrthographicCamera();
  private readonly sheet: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly stage = new Scene();
  private now: WebGLRenderTarget | null = null;
  private trace: [WebGLRenderTarget, WebGLRenderTarget] | null = null;
  private fresh = true;
  private step = 0;
  private readonly size = new Vector2();

  constructor(
    private readonly sceneries: readonly Scenery[],
    habit: string | null,
    draw: DrawAnimal,
    private readonly bad: boolean,
    /** Nothing in it moves. The pictures only fade. */
    private readonly still: boolean,
  ) {
    this.span = spanOf(sceneries.length, bad);
    for (const [i, { look, relief, fov, wide }] of sceneries.entries()) {
      const image = texture(new Texture(look), true);
      const shape = texture(new DataTexture(relief.shape, relief.width, relief.height, RGFormat));
      const behind = texture(new DataTexture(relief.behind, ...BACK, RGBAFormat), true);
      this.textures.push(image, shape, behind);
      const high = tan((fov * PI) / 360);
      // One time and one tide for both layers of a place.
      const same = {
        lens: { value: new Vector2(high * wide, high) },
        tide: { value: behind },
        unit: { value: 1 / max(0.8, min(9, relief.near)) },
        ...{ time: { value: 0 }, fold: { value: 0 }, comes: { value: -1 }, goes: { value: 2 } },
      };
      const under = new Mesh(
        this.net,
        new ShaderMaterial({
          vertexShader: vertexShader('a'),
          fragmentShader: underShader,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
          uniforms: { shape: { value: behind }, ...same },
        }),
      );
      const mesh = new Mesh(
        this.net,
        new ShaderMaterial({
          vertexShader: vertexShader('r'),
          fragmentShader,
          transparent: true,
          toneMapped: false,
          uniforms: {
            look: { value: image },
            shape: { value: shape },
            texel: { value: new Vector2(1 / relief.width, 1 / relief.height) },
            still: { value: still ? 0 : 1 },
            focus: { value: 0.5 },
            ...same,
          },
        }),
      );
      mesh.frustumCulled = under.frustumCulled = false;
      // What is on its way out is always in front of what comes.
      mesh.renderOrder = 10 - i;
      under.renderOrder = mesh.renderOrder - 0.5;
      this.scene.add(under, mesh);
      this.places.push({ mesh, under, behind, begins: i * (PLACE + TURNS - 1.6) - (i ? 1.6 : 0) });
    }

    this.back = new Mesh(
      this.triangle,
      new ShaderMaterial({
        uniforms: { a: { value: null }, b: { value: null }, share: { value: 0 } },
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
        vertexShader: flatVertex,
        fragmentShader: `
          varying vec2 at;
          uniform sampler2D a, b;
          uniform float share;
          void main() {
            gl_FragColor = vec4(mix(texture2D(a, 1.0 - at).rgb, texture2D(b, 1.0 - at).rgb, share), 1.0);
          }`,
      }),
    );
    this.back.frustumCulled = false;
    this.back.renderOrder = -1;
    this.scene.add(this.back);

    this.visitor = !still && habit ? draw(habit, this.shade) : null;
    if (this.visitor) this.scene.add(this.visitor.object);

    const seeds = new Float32Array(42 * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    this.motes = new Points(
      new BufferGeometry()
        .setAttribute('position', new BufferAttribute(new Float32Array(42 * 3), 3))
        .setAttribute('seed', new Float32BufferAttribute(seeds, 4)),
      new ShaderMaterial({
        uniforms: {
          time: { value: 0 },
          tall: { value: 1 },
          shown: { value: 1 },
          behind: { value: null },
        },
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        vertexShader: `
          attribute vec4 seed;
          uniform float time, tall;
          varying float faint;
          varying vec2 where;
          void main() {
            float deep = 1.1 + 5.0 * seed.z * seed.z;
            float size = 0.012 + 0.03 * seed.w * seed.w;
            // Downwards, all of them, and nobody in a dream wonders why.
            float y = fract(seed.y - time * (0.02 + 0.6 * size));
            vec3 p = vec3((seed.x * 2.0 - 1.0) * deep * 1.1, (y * 2.0 - 1.0) * deep * 0.75, -deep);
            p.x += 0.05 * sin(time * (0.7 + seed.w) + seed.x * 40.0);
            gl_Position = projectionMatrix * vec4(p, 1.0);
            gl_PointSize = tall * size / deep * 1.6;
            faint = smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.88, y) * (0.35 + 0.65 * seed.w);
            where = gl_Position.xy / gl_Position.w * 0.5 + 0.5;
          }`,
        fragmentShader: `
          uniform sampler2D behind;
          uniform float shown;
          varying float faint;
          varying vec2 where;
          void main() {
            vec2 p = gl_PointCoord * 2.0 - 1.0;
            float r = length(p);
            if (r > 1.0) discard;
            float rim = smoothstep(0.62, 0.93, r) * smoothstep(1.0, 0.94, r);
            float spark = smoothstep(0.24, 0.0, length(p - vec2(-0.36, -0.42)));
            vec3 light = texture2D(behind, 1.0 - where).rgb * 0.8 + 0.25;
            gl_FragColor = vec4(light, (0.6 * rim + 0.8 * spark + 0.05) * faint * shown);
          }`,
      }),
    );
    this.motes.frustumCulled = false;
    this.motes.renderOrder = 30;
    this.motes.visible = !still;
    this.scene.add(this.motes);

    this.sheet = new Mesh(
      this.triangle,
      new ShaderMaterial({
        uniforms: {
          now: { value: null },
          trace: { value: null },
          keeps: { value: 0 },
          /** How far the dream is open, how it breathes, the time, and whether this goes to the screen. */
          view: { value: new Vector4(0, 1, 0, 0) },
        },
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        vertexShader: flatVertex,
        fragmentShader: `
          varying vec2 at;
          uniform sampler2D now, trace;
          uniform float keeps;
          uniform vec4 view;
          void main() {
            if (view.w < 0.5) {
              vec2 p = 0.5 + (at - 0.5) * 0.9965;
              gl_FragColor = vec4(mix(texture2D(now, at).rgb, texture2D(trace, p).rgb, keeps), 1.0);
              return;
            }
            vec3 c = texture2D(now, at).rgb;
            vec2 q = at * 2.0 - 1.0;
            float grey = dot(c, vec3(0.3, 0.59, 0.11));
            // Only the middle of it keeps its colours.
            c = mix(vec3(grey) * vec3(0.95, 0.99, 1.05), c, 0.92 - 0.42 * dot(q, q) * 0.5);
            // It is seen on the inside of the lids, and has no edge that anybody could point at.
            float r = length(q * vec2(0.82, 0.98)) + 0.05 * sin(q.x * 3.1 + view.z * 0.4) + 0.04 * sin(q.y * 4.3 - view.z * 0.3);
            float open = 1.0 - smoothstep(0.28 + 0.42 * view.x, 0.72 + 0.62 * view.x, r);
            open *= smoothstep(0.0, 0.6, view.x);
            c = mix(vec3(0.012, 0.005, 0.004), c * view.y, open);
            float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + view.z) * 43758.5453);
            gl_FragColor = vec4(c + (grain - 0.5) / 160.0, 1.0);
          }`,
      }),
    );
    this.sheet.frustumCulled = false;
    this.stage.add(this.sheet);
  }

  /** It is over, and only the dark is left. */
  get over(): boolean {
    return this.time >= this.span || this.left <= 0;
  }

  /** From 0 to 1, how far along the whole of it they are. */
  get share(): number {
    return min(1, this.time / this.span);
  }

  /** Come out of it now. */
  leave(): void {
    if (this.left === Infinity) this.left = SNAPS;
  }

  advance(dt: number): void {
    this.time += dt;
    this.left -= dt;
    this.step += dt;
    const { bad, back, camera, motes, places, shade, span, still, time: t } = this;
    let one = places[0];
    let two = one;
    let share = 0;
    for (const [i, { mesh, under, begins }] of places.entries()) {
      const next = places[i + 1]?.begins ?? Infinity;
      const { uniforms } = mesh.material;
      const set = (name: string, value: number) => {
        const uniform = uniforms[name];
        if (uniform) uniform.value = value;
      };
      const [comes, goes] = [ramp(t, begins, begins + TURNS), ramp(t, next, next + TURNS)];
      mesh.visible = under.visible = t >= begins && t < next + TURNS;
      // Where the line runs between the two of them. Nothing is nearer than a fifth of the way.
      set('comes', i ? 1.16 - 1.12 * comes : -1);
      set('goes', next < Infinity ? 1.16 - 1.12 * goes : 2);
      set('time', still ? 0 : t);
      set('fold', still ? 0 : ramp(t, begins + 1.5, begins + PLACE + TURNS));
      set('focus', still ? 0.5 : 0.52 + 0.17 * sin(t * 0.47 + i * 2.1));
      if (t >= begins) {
        one = i ? places[i - 1] : places[i];
        two = places[i];
        share = i ? ramp(t, begins, begins + TURNS * 0.6) : 0;
      }
    }
    const { a, b, share: mixed } = back.material.uniforms;
    if (a && b && mixed) {
      a.value = one?.behind ?? null;
      b.value = two?.behind ?? null;
      mixed.value = share;
    }
    const behind = (share > 0.5 ? two : one)?.behind ?? null;
    shade.shadeBehind.value = behind;
    const drift = motes.material.uniforms;
    if (drift['time']) drift['time'].value = t;
    if (drift['behind']) drift['behind'].value = behind;
    if (drift['shown']) drift['shown'].value = ramp(t, 1, 3);

    if (!still) {
      // Nobody walks. They are carried.
      camera.position.set(0.17 * sin(t * 0.23), 0.05 * sin(t * 0.31 + 1), -0.036 * t);
      camera.rotation.set(0.028 * sin(t * 0.27), 0.05 * sin(t * 0.19 + 2), 0.03 * sin(t * 0.21));
    }
    this.pass(t, span, bad);
  }

  /** The animal: past them and away, or on its way to them. */
  private pass(t: number, span: number, bad: boolean): void {
    const { visitor, shade } = this;
    if (!visitor) return;
    const { object } = visitor;
    const along = max(0, min(1, (t - 0.24 * span) / (0.74 * span)));
    object.visible = along > 0 && along < 1;
    // They move as slowly as anything so large would have to.
    visitor.update(t * 0.55, 1);
    if (bad) {
      const near = along ** 1.7;
      const deep = 15 - 11.6 * near;
      object.scale.setScalar(11);
      object.position.set(0.5 * sin(t * 0.4) * (1 - near), -2.2 + 0.4 * sin(t * 0.5), -deep);
      object.rotation.set(0, 0.35 * sin(t * 0.3) * (1 - near), 0);
      shade.shadeLost.value = 0.93 - 0.9 * ramp(along, 0, 0.85);
    } else {
      const way = 2 * along - 1;
      object.scale.setScalar(12);
      object.position.set(way * 13, -1.9 + 1.3 * along, -11 + 2.2 * (1 - way * way));
      object.rotation.set(0, PI / 2 - 0.25 * way, 0.05 * sin(t * 0.5));
      shade.shadeLost.value = 0.62 + 0.3 * way * way;
    }
  }

  private fit(renderer: WebGLRenderer): void {
    const { camera, size } = this;
    renderer.getDrawingBufferSize(size);
    const scale = min(1, TALL / size.y);
    const [width, height] = [
      max(1, Math.round(size.x * scale)),
      max(1, Math.round(size.y * scale)),
    ];
    const make = () => {
      const target = new WebGLRenderTarget(width, height, { depthBuffer: false });
      return target;
    };
    if (this.now?.width !== width || this.now.height !== height) {
      this.now?.dispose();
      this.trace?.forEach((one) => {
        one.dispose();
      });
      this.now = new WebGLRenderTarget(width, height, { samples: 4 });
      this.trace = [make(), make()];
      this.fresh = true;
    }
    // A picture has edges, so nobody ever sees quite as much of it as there is.
    const aspect = width / height;
    const { fov, wide } = this.sceneries.reduce((least, one) =>
      one.fov * one.wide < least.fov * least.wide ? one : least,
    );
    const high = tan((fov * PI) / 360) * 0.84 * min(1, wide / aspect);
    camera.fov = (atan(high) * 360) / PI;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const tall = this.motes.material.uniforms['tall'];
    if (tall) tall.value = height / (2 * high);
    this.shade.shadePixel.value.set(1 / width, 1 / height);
  }

  draw(renderer: WebGLRenderer): void {
    this.fit(renderer);
    const { now, trace, sheet, stage, flat, bad, span, time } = this;
    if (!now || !trace) return;
    const { info, autoClear } = renderer;
    renderer.autoClear = true;
    renderer.setRenderTarget(now);
    renderer.render(this.scene, this.camera);
    info.autoReset = false;
    const { uniforms } = sheet.material;
    const set = (name: string, value: unknown) => {
      const uniform = uniforms[name];
      if (uniform) uniform.value = value;
    };
    const [old, next] = trace;
    set('now', now.texture);
    set('trace', old.texture);
    set('keeps', this.fresh || this.still ? 0 : exp(-this.step / TRAILS));
    const closes = bad ? SNAPS : CLOSES;
    const open =
      ramp(time, 0.15, OPENS) *
      (1 - ramp(time, span - closes, span)) *
      (this.left === Infinity ? 1 : ramp(this.left, 0, SNAPS));
    const view = uniforms['view']?.value as Vector4;
    view.set(open, 1 + (this.still ? 0 : 0.05 * uneven(time * 0.9)), time, 0);
    renderer.setRenderTarget(next);
    renderer.render(stage, flat);
    this.trace = [next, old];
    set('now', next.texture);
    view.w = 1;
    renderer.setRenderTarget(null);
    renderer.render(stage, flat);
    info.autoReset = true;
    renderer.autoClear = autoClear;
    this.fresh = false;
    this.step = 0;
  }

  dispose(): void {
    this.visitor?.dispose();
    for (const { mesh, under } of this.places)
      for (const one of [mesh, under]) one.material.dispose();
    for (const one of this.textures) one.dispose();
    for (const one of [this.back, this.motes, this.sheet]) one.material.dispose();
    this.motes.geometry.dispose();
    this.net.dispose();
    this.triangle.dispose();
    this.now?.dispose();
    this.trace?.forEach((one) => {
      one.dispose();
    });
  }
}

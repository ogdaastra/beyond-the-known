import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SkinnedMesh,
  UniformsLib,
  UniformsUtils,
  Uint8BufferAttribute,
  Vector3,
  Vector4,
  type Color,
  type IUniform,
  type Object3D,
  type Skeleton,
} from 'three';
import type { GameServices } from '../contracts';
import { BEAMS, CORE, VENTS, beamAt, cascades } from './horizon-model';
import {
  DECK,
  FLOOR,
  HAWSE,
  KEEL,
  SCREWS,
  THRUSTERS,
  place,
  pool,
  rooms,
  sail,
  seams,
} from './horizon-plan';
import { SurfaceWake } from './surface-wake';
import type { HorizonFrame } from './horizon-view';

/** `camera` tells what lies under the water from what lies over it. */
export type Seen = Pick<GameServices['render'], 'add' | 'remove'> &
  Partial<Pick<GameServices['render'], 'camera'>>;

const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const mixed = (a: number, b: number, t: number) => a + (b - a) * t;
/** Anything from `-by` to `by`. */
const any = (by: number) => (Math.random() * 2 - 1) * by;

/** Soft noise, and noise folded into itself, for whatever flows. */
export const noise = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float folds(vec2 p) {
    float sum = 0.5 * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    sum += 0.27 * noise(p + 3.1);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    return (sum + 0.15 * noise(p + 7.7)) / 0.92;
  }
`;
const haze = /* glsl */ `exp(-fogDensity * fogDensity * vFar * vFar)`;
const finish = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

/** Something of water or of light: it is looked through, and never hides what is behind it. */
function watery(
  name: string,
  uniforms: Record<string, IUniform>,
  vertexShader: string,
  fragmentShader: string,
  additive = false,
): ShaderMaterial {
  return new ShaderMaterial({
    name,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    fog: true,
    ...(additive && { blending: AdditiveBlending }),
    uniforms: Object.assign(UniformsUtils.clone(UniformsLib.fog), uniforms),
    vertexShader,
    fragmentShader: `uniform float fogDensity;\nuniform vec3 fogColor;\nvarying float vFar;\n${noise}${fragmentShader}`,
  });
}

// -------------------------------------------------------------------------- Drops and bubbles

/** What flies, and what floats up. */
const MIST = 0;
const DROP = 1;
const TORN = 2;
const CLOUD = 3;
const BEADS = 4;
const SILT = 5;

/** Spray, or what is stirred up under water. One draw, and every piece finds its own way. */
class Puffs {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly born: InstancedBufferAttribute;
  private readonly moving: InstancedBufferAttribute;
  private readonly look: InstancedBufferAttribute;
  private next = 0;
  private fresh = 0;
  private until = 0;

  constructor(
    private readonly count: number,
    under: boolean,
    private readonly shared: { readonly now: { value: number }; readonly light: { value: number } },
  ) {
    const plane = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute('position', plane.getAttribute('position'));
    this.born = new InstancedBufferAttribute(new Float32Array(count * 4).fill(-99), 4);
    this.moving = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.look = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    geometry.setAttribute('born', this.born);
    geometry.setAttribute('moving', this.moving);
    geometry.setAttribute('look', this.look);
    geometry.instanceCount = count;
    this.mesh = new Mesh(
      geometry,
      watery(
        under ? 'horizon-bubbles' : 'horizon-spray',
        { now: shared.now, light: shared.light },
        /* glsl */ `
          attribute vec4 born;   // Where, and when.
          attribute vec4 moving; // Which way, and for how long.
          attribute vec4 look;   // Metres, what it is, a number of its own, and how thick.
          uniform float now;
          varying vec2 vAt;
          varying vec4 vLook;
          varying float vFar;
          varying float vLift;
          void main() {
            float t = now - born.w;
            float k = t / moving.w;
            vAt = position.xy;
            vLook = vec4(k, look.yzw);
            if (k < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            float kind = look.y;
            float size = look.x;
            float drag = ${under ? '1.5' : 'kind == 1.0 ? 0.3 : 0.95'};
            float ran = (1.0 - exp(-drag * t)) / drag;
            vec3 at = born.xyz + moving.xyz * ran;
            vec3 speed = moving.xyz * exp(-drag * t);
            ${
              under
                ? `at.y += t * (kind == 3.0 ? 0.55 : kind == 4.0 ? 0.95 : 0.05);
                  at.xz += 0.16 * t * vec2(sin(t * 2.3 + look.z), cos(t * 1.9 + look.z * 1.7));
                  size *= kind == 4.0 ? 0.7 + 0.5 * k : 0.6 + 2.1 * sqrt(k);
                  // It is air, and at the surface there is no more of it.
                  vLook.w *= kind == 5.0 ? 1.0 : 1.0 - smoothstep(-0.7, -0.05, at.y);`
                : `float falls = kind == 0.0 ? 2.4 : kind == 1.0 ? 9.4 : 7.6;
                  at.y -= 0.5 * falls * t * t;
                  speed.y -= falls * t;
                  size *= kind == 0.0 ? 0.7 + 2.3 * sqrt(k) : kind == 2.0 ? 0.6 + 1.5 * k : 1.0;
                  vLook.w *= smoothstep(-0.5, 0.12, at.y);`
            }
            vec4 view = viewMatrix * vec4(at, 1.0);
            vFar = -view.z;
            vec2 corner = position.xy;
            if (kind == 1.0) {
              // A drop is drawn out along the way it flies.
              vec2 way = (viewMatrix * vec4(speed, 0.0)).xy;
              float fast = length(way);
              way = fast > 0.01 ? way / fast : vec2(0.0, 1.0);
              corner = way * corner.y * (1.0 + min(9.0, 0.024 * fast / size)) + vec2(way.y, -way.x) * corner.x;
            } else if (kind == 2.0) {
              // A torn sheet of water is drawn out the same way, though not nearly as far.
              vec2 way = (viewMatrix * vec4(speed, 0.0)).xy + 0.0001;
              float fast = length(way);
              way /= fast;
              corner = way * corner.y * (1.0 + min(1.1, 0.16 * fast)) + vec2(way.y, -way.x) * corner.x * 0.72;
            } else {
              float turn = look.z * 6.28 + (hashed(look.z) - 0.5) * t * 0.9;
              corner = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * corner;
            }
            // Close to the eye it thins out, so that nobody looks through a wall of it.
            vLook.w *= smoothstep(0.4, 2.6 * size + 0.5, vFar);
            view.xy += corner * size;
            vLift = corner.y * size + at.y - born.y;
            gl_Position = projectionMatrix * view;
          }`.replace(
          'void main() {',
          'float hashed(float n) { return fract(sin(n * 91.7) * 4375.5); }\nvoid main() {',
        ),
        /* glsl */ `
          uniform float now, light;
          varying vec2 vAt;
          varying vec4 vLook;
          varying float vLift;
          void main() {
            float k = vLook.x, kind = floor(vLook.y + 0.5), own = vLook.z;
            float r = length(vAt);
            if (r > 1.0) discard;
            vec3 tint;
            float shown;
            ${
              under
                ? `vec3 sea = fogColor * 1.75 + 0.012;
                  if (kind == 4.0) {
                    // A handful of beads, each with its rim and its spark.
                    vec2 cell = vAt * 2.4 + own * 7.0;
                    vec2 id = floor(cell);
                    vec2 q = fract(cell) - 0.5 - 0.36 * (vec2(hash(id), hash(id + 7.0)) - 0.5);
                    float size = 0.1 + 0.2 * hash(id + 13.0);
                    float d = length(q) / size;
                    float rim = smoothstep(0.45, 0.95, d) * (1.0 - smoothstep(0.95, 1.06, d));
                    float spark = 1.0 - smoothstep(0.1, 0.34, length(q / size - vec2(-0.3, 0.4)));
                    shown = (0.12 * step(d, 1.0) + 0.85 * rim + spark) * (1.0 - smoothstep(0.6, 1.0, r));
                    shown *= step(0.35, hash(id + 29.0)) * (1.0 - k * k);
                    tint = sea * (1.2 + 0.9 * rim) + spark * 0.2;
                  } else {
                    float n = folds(vAt * 1.7 + own * 19.0 + vec2(0.0, -0.3 * k));
                    shown = smoothstep(1.0, 0.1, r + (n - 0.5) * 1.1) * (0.35 + 0.65 * n);
                    // Mud lies on the bottom, and does not go through it.
                    shown *= (1.0 - smoothstep(0.5, 1.0, r)) * (kind == 5.0 ? smoothstep(-0.25, 0.7, vLift) : 1.0);
                    shown *= smoothstep(0.0, 0.08, k) * pow(1.0 - k, 1.3);
                    tint = kind == 5.0 ? mix(fogColor, vec3(0.36, 0.33, 0.21) * (0.02 + 0.55 * light), 0.78) * (0.6 + 0.75 * n) : sea * (0.95 + 0.6 * n);
                    if (kind == 3.0) shown = min(1.0, shown * 1.25);
                  }`
                : `if (kind == 1.0) {
                    shown = smoothstep(1.0, 0.25, r) * (1.0 - k * k);
                    tint = vec3(0.9, 0.97, 1.0);
                  } else {
                    float n = folds(vAt * (kind == 0.0 ? 1.4 : 2.1) + own * 19.0);
                    float edge = 1.0 - smoothstep(0.25, 1.0, r);
                    if (kind == 0.0) shown = edge * (0.25 + 0.9 * n) * pow(1.0 - k, 1.4) * 0.55;
                    else {
                      // White water in rags: strands and beads, with holes that open until nothing is left.
                      vec2 q = vAt * vec2(3.4, 1.5) + own * 31.0;
                      float strands = folds(q + 1.4 * n);
                      float beads = noise(q * vec2(4.6, 6.5));
                      float gone = 0.42 + 0.5 * k;
                      shown = smoothstep(gone, gone + 0.16, edge * 0.7 + (strands - 0.5) * 1.15 + (beads - 0.5) * 0.62);
                      shown *= 0.92 - 0.3 * k;
                      n = strands;
                    }
                    shown *= smoothstep(0.0, 0.05, k);
                    tint = mix(vec3(0.62, 0.78, 0.83), vec3(0.95, 0.985, 1.0), smoothstep(0.2, 0.75, n + vAt.y * 0.18));
                  }
                  tint *= light;`
            }
            shown *= vLook.w * ${haze};
            if (shown < 0.004) discard;
            gl_FragColor = vec4(tint, min(1.0, shown));
            ${under ? '' : finish.trim()}
            ${under ? '#include <colorspace_fragment>' : ''}
          }`,
      ),
    );
    if (under) this.mesh.material.toneMapped = false;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** At `at`, moving by `way` metres a second. The oldest makes room for it. */
  add(at: Vector3, way: Vector3, life: number, size: number, kind: number, thick = 1): void {
    const { next, born, moving, look } = this;
    const now = this.shared.now.value;
    born.setXYZW(next, at.x, at.y, at.z, now);
    moving.setXYZW(next, way.x, way.y, way.z, life);
    look.setXYZW(next, size, kind, Math.random(), thick);
    this.next = (next + 1) % this.count;
    this.fresh++;
    this.until = Math.max(this.until, now + life);
  }
  update(): void {
    this.mesh.visible = this.shared.now.value < this.until;
    if (!this.fresh) return;
    const all = this.fresh >= this.count;
    const from = (this.next - this.fresh + this.count * 2) % this.count;
    for (const one of [this.born, this.moving, this.look]) {
      if (all) one.addUpdateRange(0, this.count * 4);
      else if (from < this.next) one.addUpdateRange(from * 4, this.fresh * 4);
      else {
        one.addUpdateRange(from * 4, (this.count - from) * 4);
        one.addUpdateRange(0, this.next * 4);
      }
      one.needsUpdate = true;
    }
    this.fresh = 0;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

// ----------------------------------------------------------------------------- Round the hull

/** Places along her where the width of her waterline is taken, from her stern to her stem. */
const PLACES = 24;
/** How soon her lamps are at full strength. A tenth of a second takes them most of the way. */
const WARM_UP = 13;
const [AFT, FORE] = [-20.7, 17.3];
/** Metres of water round her that are drawn: ahead, astern and to each side. */
const [ROUND_FORE, ROUND_AFT, ROUND_SIDE] = [30, -84, 30];
const halves = /* glsl */ `
  uniform float half_[${String(PLACES)}];
  float halfAt(float along) {
    float t = clamp((along - ${AFT.toFixed(1)}) / ${(FORE - AFT).toFixed(1)}, 0.0, 1.0) * ${(PLACES - 1).toFixed(1)};
    float i = min(floor(t), ${(PLACES - 2).toFixed(1)});
    return mix(half_[int(i)], half_[int(i) + 1], t - i);
  }
`;

/** White water on the sea round her: what laps, what she pushes aside, and what boils. */
const roundVertex = /* glsl */ `
  uniform vec4 lie; // Her middle on the water, and the way she points there.
  varying vec2 vOwn;
  varying vec2 vAt;
  varying float vFar;
  void main() {
    vOwn = position.xz;
    vAt = lie.xy + position.x * lie.zw + position.z * vec2(-lie.w, lie.z);
    vec4 view = viewMatrix * vec4(vAt.x, 0.03, vAt.y, 1.0);
    vFar = -view.z;
    gl_Position = projectionMatrix * view;
  }`;
const roundFragment = /* glsl */ `
  uniform float now, light, way, boil, churn;
  varying vec2 vOwn;
  varying vec2 vAt;
  ${halves}
  void main() {
    float a = vOwn.x, s = abs(vOwn.y);
    float past = max(max(a - ${FORE.toFixed(1)}, ${AFT.toFixed(1)} - a), 0.0);
    float h = past > 0.0 ? 0.0 : halfAt(a);
    float d = length(vec2(past, max(s - h, 0.0)));
    float back = max(0.0, 16.9 - a);
    // How much foam there could be here. The grain of the water decides whether there is.
    float lap = 0.62 * exp(-d * (5.5 - 3.0 * min(1.0, way))) * (h > 0.02 ? 1.0 : 0.0);
    float skirt = 1.25 * way * exp(-d / (0.4 + way * (0.35 + 0.075 * back))) * step(0.02, h + step(a, ${AFT.toFixed(1)}));
    float arm = (s - 1.1 - 0.33 * back) / (0.35 + 0.045 * back);
    float crest = 1.05 * way * exp(-arm * arm) * exp(-back / 34.0) * smoothstep(-0.4, 1.2, back);
    float inner = (s - 0.6 - 0.19 * back) / (0.3 + 0.03 * back);
    crest += 0.5 * way * exp(-inner * inner) * exp(-back / 22.0) * smoothstep(3.0, 9.0, back);
    float astern = max(0.0, ${AFT.toFixed(1)} + 2.0 - a);
    float stern = (0.55 * churn + 0.9 * way) * smoothstep(0.0, 1.5, astern)
      * exp(-astern / (12.0 + 40.0 * way)) * (1.0 - smoothstep(2.6 + 0.06 * astern, 5.2 + 0.11 * astern, s));
    float ends = smoothstep(${AFT.toFixed(1)} - 5.0, ${AFT.toFixed(1)} + 4.0, a) * (1.0 - smoothstep(13.0, 21.0, a));
    float out_ = max(0.0, s - 4.4 * ends) + 0.6 * max(0.0, abs(a + 1.7) - 19.5);
    float seethe = 1.35 * boil * exp(-out_ / (0.8 + 5.5 * boil)) * mix(0.35, 1.0, ends);
    float much = lap + skirt + crest + stern + seethe;
    // Inside her there is none of it.
    much *= h > 0.02 ? smoothstep(-0.12, 0.03, s - h) : 1.0;
    much *= 1.0 - smoothstep(${(ROUND_SIDE - 9).toFixed(1)}, ${ROUND_SIDE.toFixed(1)}, s);
    much *= smoothstep(${ROUND_AFT.toFixed(1)}, ${(ROUND_AFT + 30).toFixed(1)}, a);
    if (much < 0.02) discard;
    vec2 p = vAt + 0.16 * vec2(sin(now * 1.1 + vAt.y * 0.8), cos(now * 0.9 + vAt.x * 0.7));
    vec2 quick = vec2(now * 0.9, -now * 0.7) * min(1.0, seethe);
    float large = folds(p * 0.62 + quick * 0.4);
    float grain = 0.5 * large + 0.5 * folds(p * 2.1 - quick);
    float lace = noise(p * 8.5 + quick * 2.0);
    // Foam lies in nets: it is thick where the water is, and torn in between.
    float web = 1.0 - abs(2.0 * noise(p * 1.35 + 5.0 * large) - 1.0);
    float thick = clamp(much, 0.0, 1.25);
    float field = grain * 0.62 + 0.3 * web * web + 0.14 * lace;
    float foam = smoothstep(0.86 - 0.66 * thick, 1.02 - 0.52 * thick, field);
    // Under it the water is full of air, and pale.
    float air = 0.5 * smoothstep(0.12, 0.9, thick) * (0.4 + 0.8 * large);
    vec3 tint = mix(vec3(0.24, 0.6, 0.62), vec3(0.93, 0.98, 1.0) * (0.78 + 0.3 * grain), foam);
    float shown = max(foam * min(1.0, 1.6 * thick), air) * ${haze};
    gl_FragColor = vec4(tint * light, 0.95 * shown);
    ${finish}
  }`;

/**
 * The sea does not go on inside her. This lies in her waterline, a hair nearer to the eye than the
 * surface is, and hides it there without being seen itself.
 */
const dryVertex = /* glsl */ `
  uniform vec4 lie;
  uniform float hair;
  ${halves}
  void main() {
    vec2 own = vec2(position.x, position.z * 0.985 * halfAt(position.x));
    vec2 at = lie.xy + own.x * lie.zw + own.y * vec2(-lie.w, lie.z);
    // The sea is so wide that its depth is only known roughly, and a hair is not always enough.
    // Drawn smaller and closer by as much, this covers the same and is nearer beyond doubt.
    vec3 seen = (viewMatrix * vec4(at.x, hair, at.y, 1.0)).xyz * 0.5;
    gl_Position = projectionMatrix * vec4(seen, 1.0);
  }`;

/** The sheets of water that her stem throws up and aside. They stand on the sea, and curl over. */
const bowVertex = /* glsl */ `
  uniform vec4 lie;
  uniform float now, way, dip;
  varying vec2 vOwn;
  varying vec3 vWorld;
  varying float vFar;
  varying float vHigh;
  ${halves}
  ${noise}
  vec3 sheet(float u, float v, float side) {
    float long_ = 5.0 + 9.0 * way;
    float back = u * long_;
    float a = 17.15 - back;
    float wide = (0.35 + 1.15 * way) * (0.35 + 2.1 * sqrt(u));
    float high = (0.35 + 1.55 * way + 0.9 * dip) * smoothstep(0.0, 0.12, u) * exp(-2.6 * u);
    // Knots run down the sheet, and make its edge uneven.
    float run = back * 0.55 - now * (1.5 + 5.0 * way);
    float knot = noise(vec2(run, side * 3.0 + v * 1.3)) - 0.5;
    float fine = noise(vec2(run * 3.1, side * 9.0 + v * 4.0)) - 0.5;
    high *= 1.0 + 0.95 * knot + 0.5 * fine;
    // Up along her side, over, and down on the water some way off.
    float up = v < 0.36 ? 0.72 + 0.28 * sin(v / 0.36 * 1.5708) : pow(max(0.0, cos((v - 0.36) / 0.64 * 1.5708)), 0.85);
    float out_ = wide * (v + 0.55 * v * v) * (1.0 + 0.35 * knot) - 0.05;
    return vec3(a - out_ * 0.35, high * up - 0.04, (halfAt(a) + max(0.0, out_)) * side);
  }
  void main() {
    vec3 own = sheet(position.x, position.y, position.z);
    vOwn = position.xy;
    vHigh = own.y;
    vWorld = vec3(lie.xy + own.x * lie.zw + own.z * vec2(-lie.w, lie.z), own.y).xzy;
    vec4 view = viewMatrix * vec4(vWorld, 1.0);
    vFar = -view.z;
    gl_Position = projectionMatrix * view;
  }`;
const bowFragment = /* glsl */ `
  uniform float now, light, way;
  uniform vec3 sun;
  varying vec2 vOwn;
  varying vec3 vWorld;
  varying float vHigh;
  void main() {
    float u = vOwn.x, v = vOwn.y;
    vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    normal *= sign(dot(normal, cameraPosition - vWorld));
    float back = u * (5.0 + 9.0 * way);
    vec2 p = vec2(back * 0.9 - now * (1.8 + 7.0 * way), v * 3.4);
    float streaks = folds(p * vec2(0.9, 2.2));
    float grain = 0.6 * streaks + 0.4 * noise(p * vec2(4.0, 7.0));
    // Clear and green where it leaves her, white from its crest on.
    float white = smoothstep(0.1, 0.5, v + 0.55 * (grain - 0.5) + 0.35 * u);
    float torn = smoothstep(0.55, 1.05, v + 0.5 * u);
    float body = 1.0 - smoothstep(0.52 - 0.52 * torn, 0.78 - 0.5 * torn, 1.0 - grain);
    float shown = mix(0.62, 1.0, white) * mix(1.0, body, torn) * (1.0 - smoothstep(0.62, 1.0, u));
    shown *= smoothstep(0.0, 0.05, vHigh + 0.05) * smoothstep(0.03, 0.2, way) * smoothstep(0.0, 0.06, u);
    float lit = 0.62 + 0.45 * max(0.0, dot(normal, sun)) + 0.2 * grain;
    float edge = pow(1.0 - abs(dot(normal, normalize(cameraPosition - vWorld))), 3.0);
    vec3 clear_ = mix(vec3(0.05, 0.3, 0.33), vec3(0.34, 0.72, 0.7), smoothstep(0.1, 0.9, vHigh) * 0.6 + 0.4 * edge);
    vec3 tint = mix(clear_, vec3(0.94, 0.985, 1.0), white) * lit;
    shown *= ${haze};
    if (shown < 0.01) discard;
    gl_FragColor = vec4(tint * light, shown);
    ${finish}
  }`;

/** What runs off her when she comes up: over the edge of her deck, down her sides and her sail. */
const fallVertex = /* glsl */ `
  attribute vec3 fall; // Metres along, metres down from where it starts, and how freely it falls.
  varying vec3 vFall;
  varying float vHigh;
  varying float vFar;
  void main() {
    vFall = fall;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vHigh = world.y;
    vec4 view = viewMatrix * world;
    vFar = -view.z;
    gl_Position = projectionMatrix * view;
  }`;
const fallFragment = /* glsl */ `
  uniform float now, light, stream;
  varying vec3 vFall;
  varying float vHigh;
  void main() {
    if (vHigh < -0.05) discard;
    float down = vFall.y;
    float t = now * (1.6 + 1.2 * vFall.z);
    // Threads: broad curtains at first, then ropes, then a drip here and there.
    float rope = noise(vec2(vFall.x * 1.15, down * 0.25 - t * 0.35));
    float thread = noise(vec2(vFall.x * 4.6 + 0.6 * rope, down * 0.75 - t * 1.6));
    float fine = noise(vec2(vFall.x * 14.0, down * 1.9 - t * 3.4));
    float field = 0.46 * rope + 0.34 * thread + 0.2 * fine;
    float low = 0.86 - 0.72 * stream;
    float much = smoothstep(low, low + 0.24, field);
    much *= smoothstep(0.0, 0.18, down + 0.12) ;
    float foot = 1.0 - smoothstep(0.0, 0.7, vHigh);
    much = max(much, foot * smoothstep(low - 0.12, low + 0.1, field));
    float white = smoothstep(0.25, 0.85, fine * 0.6 + much * 0.35 + foot * 0.4);
    float shown = much * (0.4 + 0.55 * white) * ${haze};
    if (shown < 0.01) discard;
    gl_FragColor = vec4(mix(vec3(0.5, 0.74, 0.78), vec3(0.95, 0.99, 1.0), white) * light, shown);
    ${finish}
  }`;

/** Air and water out of the vents along her deck: tall plumes over the sea, columns of air in it. */
const TALL = 6.2;
const plumeVertex = /* glsl */ `
  attribute vec4 vent; // Where it stands on her, and a number of its own.
  uniform mat4 ship;
  uniform vec3 drift;
  uniform float now, vents, wet;
  varying vec3 vPlume;
  varying float vFar;
  varying float vHigh;
  void main() {
    float beat = vents * (0.72 + 0.28 * sin(now * (5.0 + vent.w) + vent.w * 9.0) * sin(now * 3.1 + vent.w * 4.0));
    float tall = beat * mix(${TALL.toFixed(1)}, 7.5, wet) * (0.8 + 0.4 * fract(vent.w * 3.7));
    float t = position.y;
    vec3 foot = (ship * vec4(vent.xyz, 1.0)).xyz;
    vec3 way = normalize((ship * vec4(sign(vent.x) * mix(0.34, 0.12, wet), 1.0, 0.0, 0.0)).xyz);
    vec3 at = foot + way * t * tall - drift * t * t * (0.35 + wet) ;
    at.y -= (1.0 - wet) * 0.18 * tall * t * t;
    vec4 view = viewMatrix * vec4(at, 1.0);
    vec2 up = normalize((viewMatrix * vec4(way, 0.0)).xy + vec2(0.0, 1e-4));
    float half_ = mix(0.16, mix(1.15, 1.7, wet), pow(t, 0.72)) * (0.55 + 0.45 * beat);
    view.xy += vec2(up.y, -up.x) * position.x * half_;
    vPlume = vec3(position.x, t, vent.w);
    vFar = -view.z;
    vHigh = at.y;
    gl_Position = beat < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
  }`;
const plumeFragment = /* glsl */ `
  uniform float now, light, wet;
  varying vec3 vPlume;
  varying float vHigh;
  void main() {
    if (wet > 0.5 ? vHigh > -0.1 : vHigh < -0.2) discard;
    float x = vPlume.x, t = vPlume.y;
    float rush = now * mix(3.6, 1.5, wet);
    vec2 p = vec2(x * (1.1 + 1.6 * t) + vPlume.z * 7.0, t * mix(3.2, 4.0, wet) - rush);
    float n = folds(p * vec2(1.7, 0.8));
    float fine = noise(p * vec2(8.0, 3.6));
    float body = 1.0 - smoothstep(0.15, 1.0, abs(x) + (n - 0.5) * 0.9);
    float gone = mix(0.12, 0.86, t);
    float shown = body * smoothstep(gone - 0.12, gone + 0.3, n * 0.8 + fine * 0.28 + 0.12);
    shown *= smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.82, 1.0, t));
    vec3 tint = wet > 0.5 ? (fogColor * 1.8 + 0.012) * (0.8 + 0.7 * n)
      : mix(vec3(0.68, 0.82, 0.86), vec3(0.97, 0.99, 1.0), n + 0.25 * fine) * light;
    shown *= mix(0.95, 0.7, wet) * ${haze};
    if (shown < 0.01) discard;
    gl_FragColor = vec4(tint, shown);
    ${finish}
  }`;

/** The streams of bright water behind both screws. */
const streamVertex = /* glsl */ `
  attribute vec2 round_;
  uniform vec2 power;
  varying vec2 vRound;
  varying float vPower;
  varying float vRim;
  varying float vHigh;
  varying float vFar;
  void main() {
    vRound = round_;
    vPower = position.x < 0.0 ? power.x : power.y;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vHigh = world.y;
    vec4 view = viewMatrix * world;
    vFar = -view.z;
    vRim = abs(dot(normalize(normalMatrix * normal), normalize(view.xyz)));
    gl_Position = projectionMatrix * view;
  }`;
const streamFragment = /* glsl */ `
  uniform float now;
  varying vec2 vRound;
  varying float vPower;
  varying float vRim;
  varying float vHigh;
  void main() {
    float power = abs(vPower);
    if (power < 0.02 || vHigh > -0.05) discard;
    float along = vRound.y;
    float reach = along / max(0.05, power);
    float turn = vRound.x * 32.0;
    float t = now * (1.5 + 4.5 * power);
    vec2 wound = vec2(turn + along * 15.0, along * 7.0 - t);
    vec2 cell = vec2(mod(wound.x, 32.0), wound.y);
    float seam = smoothstep(0.0, 1.5, cell.x) * smoothstep(32.0, 30.5, cell.x);
    float threads = mix(0.5, noise(cell * vec2(1.0, 0.7)), seam);
    threads = smoothstep(0.42, 0.95, 0.65 * threads + 0.42 * noise(cell * vec2(2.7, 2.2)));
    float shown = (0.12 + threads) * min(1.0, power) * 0.62 * pow(max(0.0, 1.0 - reach), 1.35);
    shown *= smoothstep(0.0, 0.03, along) * smoothstep(0.0, 0.75, vRim);
    shown *= smoothstep(-0.05, -0.9, vHigh) * ${haze};
    if (shown < 0.004) discard;
    gl_FragColor = vec4(fogColor * 1.9 + 0.03, shown);
    #include <colorspace_fragment>
  }`;

/** Light on its way through the water. It is thickest to look through in the middle of a beam. */
const beamVertex = /* glsl */ `
  attribute vec4 shaft; // How far along, how long in metres, how strong, and how far from the axis.
  attribute vec2 halo;  // Corners of the shine round a lamp, or nothing.
  #include <skinning_pars_vertex>
  varying vec4 vShaft;
  varying vec2 vHalo;
  varying float vRim;
  varying float vFar;
  varying float vFacing;
  varying vec3 vWorld;
  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vShaft = shaft;
    vHalo = halo;
    vec4 view = modelViewMatrix * vec4(transformed, 1.0);
    vec3 normal_ = normalize(normalMatrix * objectNormal);
    float far = length(view.xyz);
    vRim = abs(dot(normal_, view.xyz / far));
    // The normal of a halo is the way its lamp points.
    vFacing = max(0.0, dot(normal_, -view.xyz / far));
    if (shaft.x < 0.0) {
      view.xyz *= 1.0 - min(0.5, 0.7 / far);
      view.xy += halo * shaft.y * (0.25 + 0.75 * vFacing * vFacing);
    }
    vFar = -view.z;
    vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
    gl_Position = projectionMatrix * view;
  }`;
const beamFragment = /* glsl */ `
  uniform float now, power, thick;
  varying vec4 vShaft;
  varying vec2 vHalo;
  varying float vRim;
  varying float vFacing;
  varying vec3 vWorld;
  void main() {
    vec3 warm = vec3(1.0, 0.93, 0.76);
    float shown;
    if (vShaft.x < 0.0) {
      float r = length(vHalo);
      if (r > 1.0) discard;
      float glow = pow(1.0 - r, 3.0) * 0.55 + 0.75 * exp(-r * r * 60.0);
      float rays = 0.5 + 0.5 * sin(atan(vHalo.y, vHalo.x) * 9.0);
      glow += 0.12 * pow(1.0 - r, 5.0) * rays;
      shown = glow * (0.1 + 0.9 * vFacing * vFacing) * (0.55 + 0.45 * thick) * vShaft.z;
    } else {
      float along = vShaft.x;
      float metres = along * vShaft.y;
      float dust = 0.72 + 0.56 * noise(vWorld.xy * 0.7 + vWorld.zx * vec2(0.5, 0.3) + vec2(now * 0.13, -now * 0.09));
      float motes = noise(vWorld.xy * 9.0 + vWorld.zz * vec2(7.0, 5.0) + now * vec2(0.3, -0.2));
      dust += 0.5 * smoothstep(0.86, 0.98, motes);
      shown = pow(vRim, 1.7) * pow(1.0 - along, 1.7) / (1.0 + 0.16 * metres) * dust;
      // Whoever stands in one of them is not to look at the inside of a bell.
      shown *= smoothstep(0.0, 0.015, along) * smoothstep(0.5, 6.0, vFar) * 0.36 * thick * vShaft.z;
      warm = mix(warm, vec3(0.5, 0.86, 0.9), min(0.85, metres * 0.035 * thick));
    }
    shown *= power * exp(-0.35 * fogDensity * fogDensity * vFar * vFar);
    if (shown < 0.002) discard;
    gl_FragColor = vec4(warm * shown, 1.0);
    ${finish}
  }`;

/** A cone of light for every lamp, and a shine round it. They hang on the bones that carry them. */
function shafts(skeleton: Skeleton): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const shaft: number[] = [];
  const halo: number[] = [];
  const which: number[] = [];
  const index: number[] = [];
  const [AROUND, ALONG] = [22, 7];
  const [ahead, right, up, at, out] = [0, 1, 2, 3, 4].map(() => new Vector3()) as [
    Vector3,
    Vector3,
    Vector3,
    Vector3,
    Vector3,
  ];
  for (const { limb, at: lamp, way, half, open, long, power, halo: wide } of BEAMS) {
    const bone = Math.max(
      0,
      skeleton.bones.findIndex(({ name }) => name === limb),
    );
    ahead.set(...way).normalize();
    right.crossVectors(ahead, Math.abs(ahead.y) > 0.9 ? X : UP).normalize();
    // A bar of lamps lies along her, whichever way it points.
    up.crossVectors(right, ahead);
    const first = position.length / 3;
    for (let j = 0; j <= ALONG; j++) {
      const metres = long * (j / ALONG) ** 1.6;
      for (let i = 0; i <= AROUND; i++) {
        const a = (i / AROUND) * Math.PI * 2;
        const [w, h] = [half[0] + open[0] * metres, half[1] + open[1] * metres];
        at.set(...lamp)
          .addScaledVector(ahead, metres)
          .addScaledVector(right, Math.cos(a) * w)
          .addScaledVector(up, Math.sin(a) * h);
        out
          .copy(right)
          .multiplyScalar(Math.cos(a) / w)
          .addScaledVector(up, Math.sin(a) / h)
          .addScaledVector(
            ahead,
            (-(Math.cos(a) ** 2) * open[0]) / w - (Math.sin(a) ** 2 * open[1]) / h,
          )
          .normalize();
        position.push(at.x, at.y, at.z);
        normal.push(out.x, out.y, out.z);
        shaft.push(metres / long, long, power, 1);
        halo.push(0, 0);
        which.push(bone, 0, 0, 0);
        if (i === AROUND || j === ALONG) continue;
        const k = first + j * (AROUND + 1) + i;
        index.push(k, k + 1, k + AROUND + 1, k + 1, k + AROUND + 2, k + AROUND + 1);
      }
    }
    const corner = position.length / 3;
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      position.push(...lamp);
      normal.push(ahead.x, ahead.y, ahead.z);
      shaft.push(-1, wide, power, 0);
      halo.push(x, y);
      which.push(bone, 0, 0, 0);
    }
    index.push(corner, corner + 1, corner + 2, corner, corner + 2, corner + 3);
  }
  const geometry = new BufferGeometry();
  const count = position.length / 3;
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('shaft', new Float32BufferAttribute(shaft, 4));
  geometry.setAttribute('halo', new Float32BufferAttribute(halo, 2));
  geometry.setAttribute('skinIndex', new Uint8BufferAttribute(which, 4));
  const much = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) much[i * 4] = 255;
  geometry.setAttribute('skinWeight', new BufferAttribute(much, 4, true));
  geometry.setIndex(index);
  return geometry;
}
const X = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);

/** A sheet of squares over `long` by `high`, whose corners are only numbers for a shader. */
function weave(
  long: number,
  high: number,
  at: (u: number, v: number) => readonly number[],
  into: { position: number[]; index: number[] },
): void {
  const first = into.position.length / 3;
  for (let i = 0; i <= long; i++)
    for (let j = 0; j <= high; j++) {
      into.position.push(...at(i / long, j / high));
      if (i === long || j === high) continue;
      const a = first + i * (high + 1) + j;
      into.index.push(a, a + 1, a + high + 1, a + 1, a + high + 2, a + high + 1);
    }
}
function woven(work: (into: { position: number[]; index: number[] }) => void): BufferGeometry {
  const into = { position: [], index: [] };
  work(into);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(into.position, 3));
  geometry.setIndex(into.index);
  return geometry;
}

/** Metres that the streams behind the screws reach, and their width where they begin and end. */
const [STREAM, NARROW, BROAD] = [17, 1.05, 2.2];
function streams(): BufferGeometry {
  const cones = SCREWS.map(([x, y, z]) =>
    new CylinderGeometry(BROAD, NARROW, STREAM, 24, 10, true)
      .rotateX(Math.PI / 2)
      .translate(x, y, z + 0.5 + STREAM / 2),
  );
  const geometry = new BufferGeometry();
  for (const name of ['position', 'normal', 'uv'] as const) {
    const arrays = cones.map((cone) => cone.toNonIndexed().getAttribute(name).array);
    const all = new Float32Array(arrays.reduce((sum, { length }) => sum + length, 0));
    let n = 0;
    for (const array of arrays) {
      all.set(array, n);
      n += array.length;
    }
    // A cylinder's V runs down from the top, which is the far end of a stream.
    geometry.setAttribute(
      name === 'uv' ? 'round_' : name,
      new Float32BufferAttribute(all, name === 'uv' ? 2 : 3),
    );
  }
  for (const cone of cones) cone.dispose();
  return geometry;
}

// ------------------------------------------------------------------------------- Outside her

/** Metres from the eye at which only her wake is worth drawing, and at which nothing is. */
const [NEAR, FAR] = [230, 700];
/** Metres a second at which her stem throws up all that it can. */
const FULL = 10;
const PIECES = 1000;

/**
 * Everything that she does to the sea, and the sea to her. The marks that she leaves on the water
 * stay where she made them, and what runs down her sides goes with her.
 */
export class HorizonWash {
  private readonly sea = new Group();
  private readonly now = { value: 0 };
  private readonly light = { value: 1 };
  private readonly way = { value: 0 };
  private readonly dip = { value: 0 };
  private readonly boil = { value: 0 };
  private readonly churn = { value: 0 };
  private readonly stream = { value: 0 };
  private readonly vents = { value: 0 };
  private readonly wet = { value: 0 };
  private readonly power = { value: 0 };
  private readonly thick = { value: 0 };
  private readonly screws = { value: { x: 0, y: 0 } };
  private readonly lie = { value: new Vector4(0, 0, 0, -1) };
  private readonly half = { value: new Float32Array(PLACES) };
  private readonly drift = { value: new Vector3() };
  private readonly sun = { value: new Vector3(0.4, 0.8, 0.3).normalize() };

  private readonly spray: Puffs;
  private readonly stirred: Puffs;
  private readonly round: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly dry: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly hair = { value: 0.05 };
  private readonly bow: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly plumes: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly falls: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly behind: Mesh<BufferGeometry, ShaderMaterial>;
  private shaft: SkinnedMesh<BufferGeometry, ShaderMaterial> | null = null;
  private readonly trail: SurfaceWake;
  private readonly arms: SurfaceWake;

  private last: number | null = null;
  /** Metres a second that she rises by, and what of that her bow does by itself. */
  private rise = 0;
  private plunge = 0;
  private lastBow = 0;
  private lastPaid = 0;
  private paying = false;
  /** What each kind of spray is still owed, in pieces. */
  private readonly owed = {
    bow: 0,
    burst: 0,
    vent: 0,
    stern: 0,
    air: 0,
    trail: 0,
    silt: 0,
    hawse: 0,
  };
  private bled = 0;
  private readonly spot = new Vector3();
  private readonly fling = new Vector3();
  private readonly ahead = new Vector3();
  private readonly tail = new Vector3();
  private readonly turn = new Quaternion();

  constructor(
    private readonly render: Seen,
    private readonly root: Object3D,
  ) {
    const { sea, now, light, way, lie, half, boil, churn, dip, sun } = this;
    sea.name = 'horizon-sea';
    this.round = new Mesh(
      woven((into) => {
        weave(
          24,
          12,
          (u, v) => [mixed(ROUND_AFT, ROUND_FORE, u), 0, mixed(-ROUND_SIDE, ROUND_SIDE, v)],
          into,
        );
      }),
      watery(
        'horizon-foam',
        { now, light, way, boil, churn, lie, half_: half },
        roundVertex,
        roundFragment,
      ),
    );
    this.dry = new Mesh(
      woven((into) => {
        weave(PLACES - 1, 2, (u, v) => [mixed(AFT, FORE - 0.35, u), 0, v * 2 - 1], into);
      }),
      new ShaderMaterial({
        name: 'horizon-dry',
        transparent: true,
        colorWrite: false,
        side: DoubleSide,
        uniforms: { lie, half_: half, hair: this.hair },
        vertexShader: dryVertex,
        fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
      }),
    );
    this.bow = new Mesh(
      woven((into) => {
        for (const side of [1, -1]) weave(64, 16, (u, v) => [u ** 1.35, v, side], into);
      }),
      watery(
        'horizon-bow-wave',
        { now, light, way, dip, lie, half_: half, sun },
        bowVertex,
        bowFragment,
      ),
    );
    const plume = new InstancedBufferGeometry();
    const strip = woven((into) => {
      weave(3, 14, (u, v) => [u * 2 - 1, v, 0], into);
    });
    plume.index = strip.index;
    plume.setAttribute('position', strip.getAttribute('position'));
    plume.setAttribute(
      'vent',
      new InstancedBufferAttribute(
        new Float32Array(VENTS.flatMap((at, i) => [...place(at), 0.37 + i * 0.61])),
        4,
      ),
    );
    plume.instanceCount = VENTS.length;
    this.plumes = new Mesh(
      plume,
      watery(
        'horizon-vents',
        {
          now,
          light,
          vents: this.vents,
          wet: this.wet,
          drift: this.drift,
          ship: { value: root.matrixWorld },
        },
        plumeVertex,
        plumeFragment,
      ),
    );
    this.spray = new Puffs(PIECES, false, { now, light });
    this.stirred = new Puffs(PIECES, true, { now, light });
    for (const mesh of [
      this.dry,
      this.round,
      this.bow,
      this.plumes,
      this.spray.mesh,
      this.stirred.mesh,
    ]) {
      mesh.frustumCulled = false;
      sea.add(mesh);
    }
    this.dry.renderOrder = -0.5;
    this.round.renderOrder = 1;
    this.bow.renderOrder = this.plumes.renderOrder = 3;
    this.spray.mesh.renderOrder = 4;

    this.falls = new Mesh(
      new BufferGeometry(),
      watery('horizon-falls', { now, light, stream: this.stream }, fallVertex, fallFragment),
    );
    this.falls.renderOrder = 3;
    this.behind = new Mesh(
      streams(),
      watery('horizon-stream', { now, power: this.screws }, streamVertex, streamFragment),
    );
    this.behind.material.toneMapped = false;
    for (const mesh of [this.falls, this.behind]) {
      mesh.frustumCulled = false;
      mesh.visible = false;
      root.add(mesh);
    }
    sea.visible = false;
    render.add(sea, 'effects');
    // Marks on the water go over the water, whichever of the two the renderer comes to first.
    const over: Seen = {
      add: (object, layer) => {
        object.renderOrder = 1;
        render.add(object, layer);
      },
      remove: (object) => {
        render.remove(object);
      },
    };
    this.trail = new SurfaceWake(over, { wide: 7, spread: 0.75, life: 17, full: 6 });
    this.arms = new SurfaceWake(over, { wide: 6, spread: 2.6, life: 9, full: 9 });
  }

  /** The light of her lamps, hung on the bones that carry them. */
  beams(skeleton: Skeleton): SkinnedMesh {
    const mesh = new SkinnedMesh(
      shafts(skeleton),
      watery(
        'horizon-beams',
        { now: this.now, power: this.power, thick: this.thick },
        beamVertex,
        beamFragment,
        true,
      ),
    );
    mesh.bind(skeleton, new Matrix4());
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    mesh.visible = false;
    this.shaft = mesh;
    return mesh;
  }

  update(dt: number, frame: HorizonFrame, stages: number): void {
    const { root, now, sea, way, lie, boil } = this;
    const { position, quaternion } = root;
    const { speed, still } = frame;
    now.value = (now.value + dt) % 3600;
    this.light.value = 0.1 + 0.92 * frame.daylight;
    this.ahead.set(0, 0, -1).applyQuaternion(quaternion);
    const flat = Math.hypot(this.ahead.x, this.ahead.z) || 1;
    lie.value.set(position.x, position.z, this.ahead.x / flat, this.ahead.z / flat);
    root.updateMatrixWorld();

    const afloat = position.y > -2.4;
    const climbs = this.last === null || dt === 0 ? 0 : (position.y - this.last) / dt;
    this.last = position.y;
    this.rise += (clamp(climbs, -6, 6) - this.rise) * (1 - Math.exp(-6 * dt));
    const stem = position.y + this.ahead.y * 15;
    const dives = dt ? clamp((this.lastBow - stem) / dt, -4, 4) : 0;
    this.lastBow = stem;
    this.plunge += (dives - this.plunge) * (1 - Math.exp(-5 * dt));

    this.wakes(dt, frame, afloat);
    const seen = frame.far < NEAR && stages > 0;
    sea.visible = seen;
    this.lamps(dt, frame, stages, seen);
    this.falls.visible = this.behind.visible = false;
    if (!seen) return;

    // Only a hull that lies in the surface pushes any of it aside.
    const level = afloat ? smooth(-2.4, -1.2, position.y) : 0;
    way.value = clamp(speed / FULL, 0, 1.25) * level;
    this.dip.value = clamp(this.plunge * 0.45, 0, 1) * level;
    const screws = clamp(Math.max(Math.abs(frame.screws[0]), Math.abs(frame.screws[1])) / 2.2);
    this.churn.value = screws * level;
    this.waterline();

    // It boils wherever a lot of her goes through the surface, up more than down.
    const [deck, top] = [position.y + DECK, position.y + sail.top];
    const through = smooth(-1.5, 0.3, top) * (1 - smooth(0.9, 2.05, deck));
    const wild = through * clamp(this.rise > 0 ? this.rise * 0.62 : this.rise * -0.35);
    const airy =
      0.5 * Math.max(frame.venting, frame.blowing) * (1 - smooth(0.9, 2.3, Math.abs(deck - 1.2)));
    const wanted = Math.max(wild, airy);
    boil.value += (wanted - boil.value) * (1 - Math.exp(-dt * (wanted > boil.value ? 5 : 0.42)));
    this.round.visible = boil.value > 0.01 || level > 0 || deck > -0.5;
    this.bow.visible = way.value > 0.03 || this.dip.value > 0.08;

    // Water runs off her for as long as there is any left on her.
    if (deck < 0.1 && top > -0.4) this.stream.value = 1;
    else if (top <= -0.4) this.stream.value = 0;
    else
      this.stream.value = Math.max(0, this.stream.value - dt * (0.05 + 0.16 * this.stream.value));
    const runs = this.stream.value > 0.03 && stages > 1;
    this.falls.visible = runs;
    if (runs && !this.falls.geometry.hasAttribute('position')) this.falls.geometry = cascades();

    this.wet.value = deck < 0.3 ? 1 : 0;
    this.vents.value = this.wet.value
      ? 0.75 * Math.max(frame.venting, 0.35 * frame.blowing)
      : frame.venting;
    this.plumes.visible = this.vents.value > 0.02 && !still && stages > 1;
    this.drift.value.copy(this.ahead).multiplyScalar(speed * 0.45);

    this.screws.value.x = this.reach(frame.screws[0]);
    this.screws.value.y = stages > 2 || stages === 1 ? this.reach(frame.screws[1]) : 0;
    this.behind.visible =
      !still && stages > 0 && Math.max(this.screws.value.x, this.screws.value.y) > 0.03;

    // What is over the water is drawn after it, and what is under it before, or the other way round.
    const eye = this.render.camera?.matrixWorld.elements[13] ?? 1;
    this.stirred.mesh.renderOrder = this.behind.renderOrder = eye > 0 ? -1 : 4;
    this.dry.visible = stages > 0 && deck > 0;
    this.hair.value = eye > 0 ? 0.05 : -0.05;
    if (!still) this.throw_(dt, frame, stages);
    this.spray.update();
    this.stirred.update();
  }
  /** Water goes astern from a screw that pulls ahead. The other way it is lost under her. */
  private reach(turns: number): number {
    return clamp(turns / 2.4, 0, 1.15);
  }

  private wakes(dt: number, frame: HorizonFrame, afloat: boolean): void {
    const { tail, ahead, root } = this;
    const close = frame.far < FAR;
    const level = close && afloat ? 0.004 : null;
    tail.copy(ahead).multiplyScalar(-24).add(root.position);
    this.trail.update(dt, tail, ahead, Math.abs(frame.speed), level, frame.daylight);
    tail.copy(ahead).multiplyScalar(4).add(root.position);
    this.arms.update(dt, tail, ahead, Math.max(0, frame.speed - 1), level, frame.daylight);
  }

  /** How wide she is where the sea meets her, all along. */
  private waterline(): void {
    const { half, root, ahead } = this;
    const up = this.fling.set(0, 1, 0).applyQuaternion(root.quaternion).y;
    for (let i = 0; i < PLACES; i++) {
      const x = mixed(AFT + 0.05, FORE - 0.1, i / (PLACES - 1));
      half.value[i] = beamAt(x, -(root.position.y + ahead.y * x) / Math.max(0.3, up));
    }
  }

  private lamps(dt: number, frame: HorizonFrame, stages: number, seen: boolean): void {
    const { shaft, power, thick } = this;
    const on = frame.lights && !frame.flat && frame.stopped < 0.5 && stages > 2 && seen;
    power.value += ((on ? 1 : 0) - power.value) * (1 - Math.exp(-WARM_UP * dt));
    if (!on && power.value < 0.01) power.value = 0;
    if (shaft) shaft.visible = power.value > 0;
    // Clean air shows next to nothing of a beam, and by day the sea does not either.
    const under = this.root.position.y < -2.6;
    thick.value = under
      ? 1 - 0.72 * frame.daylight * Math.exp(-frame.depth * 0.05)
      : 0.16 * (1 - 0.9 * frame.daylight);
    power.value = Math.min(power.value, 1);
  }

  /** From her own frame into the world, into `spot`. */
  private out(x: number, y: number, z: number): Vector3 {
    return this.spot.set(x, y, z).applyMatrix4(this.root.matrixWorld);
  }
  /** The same for a speed, with her own way on top of it, into `fling`. */
  private flung(x: number, y: number, z: number, carried: number): Vector3 {
    return this.fling
      .set(x, y, z)
      .applyQuaternion(this.turn.copy(this.root.quaternion))
      .addScaledVector(this.ahead, carried);
  }
  /** How many pieces are due by now, at this many a second. */
  private due(what: keyof HorizonWash['owed'], dt: number, rate: number): number {
    const all = this.owed[what] + rate * Math.min(dt, 0.1);
    const count = Math.floor(all);
    this.owed[what] = all - count;
    return count;
  }

  private throw_(dt: number, frame: HorizonFrame, stages: number): void {
    const { spray, stirred, root, half, way, boil } = this;
    const { speed, depth } = frame;
    const { y } = root.position;
    const near = clamp(1.4 - frame.far / 170, 0.15, 1);

    // Her stem throws rags and drops of it out to both sides, most of all when it comes down hard.
    const hit = way.value * (0.7 + 1.6 * this.dip.value);
    for (let i = this.due('bow', dt, 96 * hit * hit * near); i > 0; i--) {
      const back = Math.random() ** 1.7 * 7;
      const side = Math.random() < 0.5 ? -1 : 1;
      const at = Math.round(((17 - back - AFT) / (FORE - AFT)) * (PLACES - 1));
      const strong = (0.55 + 0.8 * Math.random()) * (1 - back / 11);
      const kind = Math.random();
      this.out(side * ((half.value[at] ?? 0) + 0.25), 0, -(17.1 - back));
      this.spot.y = 0.1 + 0.9 * hit * Math.random();
      this.flung(side * (1.2 + 4.2 * hit) * strong, (1.5 + 4.6 * hit) * strong, 0, speed * 0.72);
      if (kind < 0.5)
        spray.add(this.spot, this.fling, 0.7 + 0.5 * hit, 0.02 + 0.028 * Math.random(), DROP, 0.9);
      else if (kind < 0.8)
        spray.add(
          this.spot,
          this.fling,
          0.8 + 0.5 * hit,
          0.24 + 0.4 * Math.random() * hit,
          TORN,
          0.85,
        );
      else spray.add(this.spot, this.fling.multiplyScalar(0.8), 1.5, 0.5 + 0.7 * hit, MIST, 0.4);
    }
    // All round her when she bursts out of it.
    for (
      let i = this.due('burst', dt, 330 * boil.value * clamp(this.rise * 0.6) * near);
      i > 0;
      i--
    ) {
      // Most of it where her back is just coming through.
      let x = mixed(-19, 17, Math.random());
      for (let tries = 0; tries < 2; tries++) {
        const other = mixed(-19, 17, Math.random());
        const lift = y + DECK - 1.2;
        if (Math.abs(lift + other * this.ahead.y) < Math.abs(lift + x * this.ahead.y)) x = other;
      }
      const side = Math.random() < 0.5 ? -1 : 1;
      const wide = 4.6 * Math.sqrt(clamp(1.15 - Math.abs((x + 1.7) / 19) ** 4));
      const kind = Math.random();
      this.out(side * (wide + Math.random() * 0.8), 0, -x);
      this.spot.y = 0.05;
      this.flung(
        side * (1 + 2.6 * Math.random()),
        2.2 + 3.6 * Math.random() * this.rise ** 0.5,
        0,
        speed * 0.6,
      );
      if (kind < 0.4)
        spray.add(this.spot, this.fling, 0.9, 0.025 + 0.03 * Math.random(), DROP, 0.9);
      else if (kind < 0.8)
        spray.add(this.spot, this.fling, 1.05, 0.4 + 0.6 * Math.random(), TORN, 0.9);
      else
        spray.add(
          this.spot,
          this.fling.multiplyScalar(0.6),
          2.1,
          0.9 + 0.8 * Math.random(),
          MIST,
          0.45,
        );
    }
    // Drops fly out of the tops of the plumes.
    const dry = this.wet.value === 0;
    for (
      let i = this.due('vent', dt, 80 * frame.venting * near * (stages > 1 ? 1 : 0));
      i > 0;
      i--
    ) {
      const [x, up, z] = place(VENTS[Math.floor(Math.random() * VENTS.length)] ?? [0, 0, 0]);
      const side = Math.sign(x);
      this.out(x, up, z);
      if (dry) {
        const strong = 0.6 + 0.6 * Math.random();
        this.flung(side * (1.2 + any(0.9)), 8.6 * strong, any(0.9), speed);
        if (Math.random() < 0.6)
          spray.add(this.spot, this.fling, 1.6, 0.02 + 0.03 * Math.random(), DROP, 0.85);
        else
          spray.add(
            this.spot,
            this.fling.multiplyScalar(0.85),
            1.7,
            0.3 + 0.3 * Math.random(),
            Math.random() < 0.5 ? TORN : MIST,
            0.6,
          );
      } else {
        this.flung(side * (0.6 + any(0.4)), 2.2 + Math.random(), any(0.4), speed * 0.7);
        stirred.add(
          this.spot,
          this.fling,
          2.4 + Math.random(),
          0.35 + 0.4 * Math.random(),
          Math.random() < 0.6 ? CLOUD : BEADS,
          0.8,
        );
      }
    }
    // Behind the screws, on top of the water.
    const worked = this.churn.value * (0.4 + 0.6 * clamp(speed / 6));
    for (let i = this.due('stern', dt, 34 * worked * near); i > 0; i--) {
      this.out(any(3.4), 0, 21.6 + Math.random() * 2.4);
      this.spot.y = 0.05;
      this.flung(any(1), 0.8 + 1.9 * Math.random() * worked, 1.5, speed * 0.4);
      spray.add(
        this.spot,
        this.fling,
        0.8,
        0.22 + 0.4 * Math.random(),
        Math.random() < 0.75 ? TORN : MIST,
        0.6,
      );
    }

    // Under water: air that is blown out of the tanks and comes up along her sides,
    if (y < -0.4) {
      for (let i = this.due('air', dt, 130 * frame.blowing * near); i > 0; i--) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const x = mixed(-14, 11, Math.random());
        this.out(side * (3.6 + Math.random()), KEEL + 0.4, -x);
        this.flung(side * (1 + Math.random()), -0.8, any(0.5), speed * 0.8);
        stirred.add(
          this.spot,
          this.fling,
          3.2 + Math.random(),
          0.3 + 0.55 * Math.random(),
          Math.random() < 0.55 ? CLOUD : BEADS,
          0.85,
        );
      }
      // what is still caught in her hatches and her rails for a while after she went down,
      this.bled = depth > 0 ? Math.max(0, this.bled - dt / 14) : 1;
      for (
        let i = this.due('trail', dt, (46 * this.bled + 9 * clamp(Math.abs(speed) / 8)) * near);
        i > 0;
        i--
      ) {
        const x = mixed(-14, 12, Math.random());
        this.out(any(3.2), Math.random() < 0.3 ? sail.top : DECK, -x);
        this.flung(any(0.4), 0.4, any(0.4), speed * 0.35);
        stirred.add(
          this.spot,
          this.fling,
          2.6,
          0.18 + 0.3 * Math.random(),
          Math.random() < 0.8 ? BEADS : CLOUD,
          0.65,
        );
      }
      // and what the screws beat out of it.
      for (const [i, at] of SCREWS.entries()) {
        const turns = Math.abs(frame.screws[i] ?? 0) / 2.2;
        if (turns < 0.12 || Math.random() > turns * dt * 34 * near) continue;
        this.out(at[0] + any(1), at[1] + any(1), at[2] + 0.7);
        this.flung(any(0.5), any(0.5), 2.5 * turns + 2, speed * 0.8);
        stirred.add(
          this.spot,
          this.fling,
          2.4 + 1.6 * Math.random(),
          0.24 + 0.4 * Math.random(),
          Math.random() < 0.5 ? CLOUD : BEADS,
          0.55 * clamp(turns),
        );
      }
    }
    // Silt, wherever her water reaches the bottom.
    const under = frame.under ?? Infinity;
    const push = Math.max(
      clamp(Math.abs(speed) / 5),
      0.7 * Math.abs(frame.thrust[0]),
      0.7 * Math.abs(frame.thrust[1]),
    );
    const stirs = (1 - smooth(1, 7, under)) * push;
    for (let i = this.due('silt', dt, 42 * stirs * near); i > 0; i--) {
      const jet = Math.random() < 0.5 && Math.abs(frame.thrust[0]) > 0.1 ? THRUSTERS[0] : null;
      const x = jet ? -jet[2] : mixed(-24, 8, Math.random());
      this.out(any(4.5), KEEL, -x);
      this.spot.y -= under;
      this.flung(any(1.1), 0.35 + 0.5 * Math.random(), any(0.6), speed * 0.3);
      stirred.add(
        this.spot,
        this.fling,
        5 + 3 * Math.random(),
        1.1 + 1.2 * Math.random(),
        SILT,
        0.6 * (0.4 + 0.6 * stirs),
      );
    }
    // The anchor drags air down with it out of the hawse, and mud up with it off the bottom.
    const anchor = frame.anchor;
    const paid = anchor?.chain ?? 0;
    const runs = dt > 0 ? (paid - this.lastPaid) / dt : 0;
    if (anchor && Math.abs(runs) > 0.15 && Math.abs(runs) < 30) {
      for (let i = this.due('hawse', dt, 26 * clamp(Math.abs(runs) / 2.5) * near); i > 0; i--) {
        this.out(HAWSE[0] + 0.3 + any(0.25), HAWSE[1] + any(0.3), HAWSE[2] + any(0.25));
        this.flung(any(0.4) + 0.2, runs > 0 ? -1.6 : 0.3, any(0.4), speed * 0.8);
        stirred.add(
          this.spot,
          this.fling,
          2.6 + Math.random(),
          0.16 + 0.26 * Math.random(),
          Math.random() < 0.6 ? BEADS : CLOUD,
          0.8,
        );
      }
    }
    const paying = runs > 0.3;
    if (anchor && this.paying && !paying && HAWSE[1] + anchor.lead.y < KEEL - under + 1.5)
      for (let i = 0; i < 24; i++) {
        this.out(HAWSE[0] + anchor.lead.x, HAWSE[1] + anchor.lead.y, HAWSE[2] + anchor.lead.z);
        this.fling.set(any(1.5), 0.3 + 0.8 * Math.random(), any(1.5));
        stirred.add(
          this.spot,
          this.fling,
          5 + 3 * Math.random(),
          0.7 + 0.9 * Math.random(),
          SILT,
          0.8,
        );
      }
    this.paying = paying;
    this.lastPaid = paid;
  }

  dispose(): void {
    this.render.remove(this.sea);
    this.trail.dispose();
    this.arms.dispose();
    this.spray.dispose();
    this.stirred.dispose();
    for (const mesh of [
      this.dry,
      this.round,
      this.bow,
      this.plumes,
      this.falls,
      this.behind,
      this.shaft,
    ]) {
      mesh?.geometry.dispose();
      mesh?.material.dispose();
    }
  }
}

// -------------------------------------------------------------------------------- Inside her

/** The column that all her power comes out of. */
const coreFragment = /* glsl */ `
  uniform float now, live;
  varying vec2 vAt;
  varying float vRim;
  void main() {
    float turn = vAt.x * 24.0;
    vec2 p = vec2(mod(turn + vAt.y * 9.0 - now * 1.1, 24.0), vAt.y * 7.0 - now * (0.7 + 1.6 * live));
    float seam = smoothstep(0.0, 1.2, p.x) * smoothstep(24.0, 22.8, p.x);
    float a = mix(0.5, noise(p * vec2(1.0, 0.8)), seam);
    float b = mix(0.5, noise(p * vec2(2.0, 1.7) + 9.0), seam);
    float coil = pow(1.0 - abs(2.0 * a - 1.0), 3.0) + 0.5 * pow(1.0 - abs(2.0 * b - 1.0), 5.0);
    float beat = exp(-9.0 * fract(vAt.y * 1.0 - now * (0.22 + 0.55 * live)));
    float deep = pow(vRim, 1.5);
    vec3 cold = mix(vec3(0.02, 0.2, 0.22), vec3(0.42, 1.0, 0.92), clamp(coil * 0.8 + beat * 0.7, 0.0, 1.0));
    vec3 dying = mix(vec3(0.1, 0.01, 0.005), vec3(1.0, 0.2, 0.08), clamp(coil * 0.6, 0.0, 1.0));
    vec3 tint = live > 0.0 ? cold * (0.7 + 0.7 * live) + deep * deep * vec3(0.5, 0.85, 0.8) * (0.35 + 0.65 * live) * (0.6 + 0.6 * coil)
      : dying * (0.35 + 0.65 * -live);
    gl_FragColor = vec4(tint * (0.35 + 0.8 * deep), 1.0);
    ${finish}
  }`;
const coreVertex = /* glsl */ `
  varying vec2 vAt;
  varying float vRim;
  varying float vFar;
  void main() {
    vAt = uv;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vFar = -view.z;
    vRim = abs(dot(normalize(normalMatrix * normal), normalize(view.xyz)));
    gl_Position = projectionMatrix * view;
  }`;

/** The water in the pool, and whatever stands on her floors when she leaks. */
const standingVertex = /* glsl */ `
  attribute float middle; // The middle of the room that it stands in, or a number over 90 in the pool.
  uniform vec3 level; // Height of the bilge, and how it lies against her floors.
  uniform float now, stirred;
  varying vec3 vAt;
  varying vec3 vView;
  varying float vPool;
  varying float vFar;
  void main() {
    vec3 at = position;
    vPool = step(90.0, middle);
    float slope = at.x * level.y + (at.z - (vPool > 0.5 ? ${(-(pool.fore + pool.aft) / 2).toFixed(2)} : middle)) * level.z;
    if (vPool > 0.5) at.y += clamp(slope * 0.6, -0.3, 0.3);
    // A film of water on a floor has nothing to pile up with.
    else at.y = ${FLOOR.toFixed(2)} + level.x + clamp(slope, -0.35, 0.35) * min(1.0, level.x * 6.0);
    vAt = at;
    vec4 view = modelViewMatrix * vec4(at, 1.0);
    // From the eye, as the ship lies.
    vView = at - (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vFar = -view.z;
    gl_Position = projectionMatrix * view;
  }`;
const standingFragment = /* glsl */ `
  uniform float now, stirred;
  uniform vec3 lampLight, dayLight, backupLight;
  uniform float open_;
  varying vec3 vAt;
  varying vec3 vView;
  varying float vPool;
  void main() {
    if (vPool < 0.5 && vAt.y < ${(FLOOR + 0.004).toFixed(3)}) discard;
    vec2 p = vAt.xz;
    float t = now;
    float wild = vPool > 0.5 ? 0.35 + stirred : 0.3;
    // The slope of the ripples, from two sheets that slide across each other.
    vec2 q = p * 1.7;
    float e = 0.12;
    float h0 = folds(q + vec2(t * 0.35, -t * 0.22)) + 0.6 * folds(q * 1.9 - vec2(t * 0.41, t * 0.3));
    float hx = folds(q + vec2(e + t * 0.35, -t * 0.22)) + 0.6 * folds((q + vec2(e, 0.0)) * 1.9 - vec2(t * 0.41, t * 0.3));
    float hz = folds(q + vec2(t * 0.35, e - t * 0.22)) + 0.6 * folds((q + vec2(0.0, e)) * 1.9 - vec2(t * 0.41, t * 0.3));
    vec3 normal = normalize(vec3((h0 - hx) * wild * 1.6, e * 2.0, (h0 - hz) * wild * 1.6));
    vec3 seen = normalize(-vView);
    vec3 facing = normal;
    float cosine = abs(dot(facing, seen));
    float mirror = 0.03 + 0.97 * pow(1.0 - cosine, 5.0);
    vec3 room = lampLight * 0.85 + dayLight * 0.35 + backupLight * 0.45;
    // Rows of lamps overhead lie broken on it.
    vec3 back_ = reflect(-seen, facing);
    vec2 hit = vAt.xz + back_.xz * 2.6 / max(0.15, back_.y);
    float lamps = smoothstep(0.3, 0.05, abs(abs(hit.x) - 1.05)) * smoothstep(0.35, 0.5, fract(hit.y * 0.52));
    vec3 sky = room * (0.16 + 0.5 * mirror) * vec3(0.9, 0.95, 0.95) + lampLight * lamps * 1.5;
    vec3 deep = vPool > 0.5
      ? mix(vec3(0.012, 0.07, 0.08) * (room + 0.15), fogColor * 0.6 + vec3(0.0, 0.05, 0.06) * (0.3 + room), open_)
      : vec3(0.05, 0.075, 0.07) * room;
    float web = pow(max(0.0, 1.0 - abs(h0 * 2.0 - 1.7)), 5.0);
    vec3 tint = deep + web * vec3(0.05, 0.26, 0.26) * (0.25 + 0.75 * open_) * vPool * (0.3 + room);
    tint = mix(tint, sky, clamp(mirror * 1.3 + 0.12 * lamps, 0.0, 1.0));
    float foam = smoothstep(1.35 - 0.5 * stirred, 1.6, h0 + 0.25 * noise(p * 11.0)) * stirred * vPool;
    // Along the edge of the pool it laps, and shows it.
    float rim = max(abs(vAt.x) - ${(pool.half - 0.12).toFixed(2)}, abs(vAt.z - ${(-(pool.fore + pool.aft) / 2).toFixed(2)}) - ${((pool.fore - pool.aft) / 2 - 0.12).toFixed(2)});
    foam += 0.35 * vPool * smoothstep(0.0, 0.11, rim + 0.05 * h0);
    tint = mix(tint, vec3(0.85, 0.95, 0.95) * (room + 0.05), min(1.0, foam));
    gl_FragColor = vec4(tint, vPool > 0.5 ? mix(mix(0.82, 0.4, open_), 0.96, min(1.0, mirror + foam + 0.3 * web * open_)) : mix(0.5, 0.95, mirror));
    ${finish}
  }`;

/** Rooms that water stands in, on the plan: from and to along her, and half their width. */
const wells: readonly (readonly [number, number, number])[] = [
  [rooms.bridge[0], 14.55, 2.75],
  [rooms.saloon[0], rooms.saloon[1], 3.66],
  [rooms.passage[0], rooms.passage[1], 3.66],
  [rooms.engines[0], rooms.engines[1], 2.86],
];
/** Drops of a leak, and sparks from a cable: what flies in the rooms. */
const FLYING = 34;
/** Where a cable can tear: on the plan, over the console, in the passage and by the breakers. */
const torn = [
  [13.9, 1.35, 1.1],
  [-1.1, 1.5, -0.55],
  [-15.1, 1.2, -1.5],
] as const;
const flyingVertex = /* glsl */ `
  attribute vec4 from; // Where, and the number of its source.
  attribute vec4 way;  // Which way, and a number of its own.
  uniform float now, much[${String(seams.length + torn.length)}];
  uniform vec3 down;
  varying vec2 vAt;
  varying vec3 vLook;
  varying float vFar;
  float hashed(float n) { return fract(sin(n * 91.7) * 4375.5); }
  void main() {
    float strong = much[int(from.w)];
    float spark = step(${(seams.length - 0.5).toFixed(1)}, from.w);
    float life = mix(0.62, 0.5, spark);
    float turn = now / life + way.w * 7.31;
    // A cable spits when it likes. Water never stops.
    float on = spark > 0.5 ? step(0.72, hashed(floor(now * 1.35) + from.w * 3.1)) * step(fract(now * 1.35), 0.5) : 1.0;
    float t = fract(turn) * life;
    float k = t / life;
    float each = hashed(floor(turn) + way.w * 51.0);
    vec3 spread = vec3(hashed(way.w * 13.0 + floor(turn)), hashed(way.w * 29.0 + floor(turn)), hashed(way.w * 43.0 + floor(turn))) - 0.5;
    vec3 speed = way.xyz * mix(1.2 + 4.2 * strong, 1.4, spark) * (0.7 + 0.5 * each) + spread * mix(0.7 + 0.9 * strong, 4.6, spark);
    vec3 at = from.xyz + speed * t + down * 4.9 * t * t;
    vec3 fast = speed + down * 9.8 * t;
    bool mist = spark < 0.5 && way.w > 0.72;
    vec4 view = modelViewMatrix * vec4(at, 1.0);
    vFar = -view.z;
    vec2 along = (modelViewMatrix * vec4(fast, 0.0)).xy;
    float rate = max(0.01, length(along));
    along /= rate;
    float size = mist ? 0.05 + 0.3 * k * (0.4 + strong) : mix(0.011, 0.006, spark);
    vec2 corner = mist ? position.xy : along * position.y * (1.0 + 0.016 * rate / size) + vec2(along.y, -along.x) * position.x;
    view.xy += corner * size;
    vAt = position.xy;
    vLook = vec3(mist ? 0.3 * (1.0 - k) : 0.85 * (1.0 - 0.5 * k), spark, k);
    float there = step(0.015, strong) * step(way.w, 0.25 + strong) * on;
    gl_Position = there < 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
  }`;
const flyingFragment = /* glsl */ `
  uniform vec3 lampLight, dayLight, backupLight;
  varying vec2 vAt;
  varying vec3 vLook;
  void main() {
    float r = length(vAt);
    float shown = smoothstep(1.0, 0.3, r) * vLook.x;
    vec3 room = lampLight + dayLight * 0.7 + backupLight * 0.8 + 0.04;
    vec3 tint = vLook.y > 0.5 ? mix(vec3(3.2, 2.6, 1.8), vec3(2.4, 0.7, 0.1), vLook.z) : vec3(0.78, 0.92, 0.96) * room;
    if (shown < 0.01) discard;
    gl_FragColor = vec4(tint, shown);
    ${finish}
  }`;

interface Lit {
  readonly lamps: { readonly value: Color };
  readonly day: { readonly value: Color };
  readonly backup: { readonly value: Color };
}

/** Water that is where it belongs, water that is not, and the light in the middle of the engines. */
export class HorizonWet {
  private readonly now = { value: 0 };
  private readonly live = { value: 1 };
  private readonly level = { value: new Vector3() };
  private readonly stirred = { value: 0 };
  private readonly open = { value: 0 };
  private readonly down = { value: new Vector3(0, -1, 0) };
  private readonly much = { value: new Float32Array(seams.length + torn.length) };
  private readonly standing: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly core: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly flying: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private last = 0;

  constructor(
    private readonly room: Group,
    light: Lit,
  ) {
    const { now } = this;
    const lit = { lampLight: light.lamps, dayLight: light.day, backupLight: light.backup };
    this.standing = new Mesh(
      pools(),
      watery(
        'horizon-standing',
        { now, level: this.level, stirred: this.stirred, open_: this.open, ...lit },
        standingVertex,
        standingFragment,
      ),
    );
    this.standing.renderOrder = -0.8;
    const [x, radius, low, high] = CORE;
    this.core = new Mesh(
      new CylinderGeometry(radius, radius, high - low, 28, 1, true).translate(
        0,
        (low + high) / 2,
        -x,
      ),
      watery('horizon-core', { now, live: this.live }, coreVertex, coreFragment),
    );
    this.core.material.transparent = false;
    this.core.material.depthWrite = true;
    const plane = new PlaneGeometry(2, 2);
    const drops = new InstancedBufferGeometry();
    drops.index = plane.index;
    drops.setAttribute('position', plane.getAttribute('position'));
    const [from, way]: [number[], number[]] = [[], []];
    for (const [i, { at, out }] of [
      ...seams,
      ...torn.map((at) => ({ at, out: [0, 0.4, 0] as const })),
    ].entries())
      for (let k = 0; k < FLYING; k++) {
        from.push(...place(at), i);
        way.push(...place(out), (k + 0.5) / FLYING);
      }
    drops.setAttribute('from', new InstancedBufferAttribute(new Float32Array(from), 4));
    drops.setAttribute('way', new InstancedBufferAttribute(new Float32Array(way), 4));
    drops.instanceCount = from.length / 4;
    this.flying = new Mesh(
      drops,
      watery(
        'horizon-leaks',
        { now, much: this.much, down: this.down, ...lit },
        flyingVertex,
        flyingFragment,
      ),
    );
    this.flying.renderOrder = 3;
    for (const mesh of [this.standing, this.core, this.flying]) {
      mesh.frustumCulled = false;
      mesh.visible = false;
      room.add(mesh);
    }
  }

  update(dt: number, frame: HorizonFrame, stages: number): void {
    const { plumb, still, leaks } = frame;
    this.now.value = (this.now.value + (still ? dt * 0.35 : dt)) % 3600;
    this.live.value = frame.flat ? -0.05 : frame.stopped > 0.5 ? -0.8 : 0.25 + 0.75 * frame.load;
    this.core.visible = stages > 2;
    const rate = dt ? Math.min(1, (Math.abs(frame.pool - this.last) / dt) * 4) : 0;
    this.last = frame.pool;
    const { stirred } = this;
    stirred.value +=
      (Math.max(rate, 0.12 * frame.pool) - stirred.value) *
      (1 - Math.exp(-dt * (rate > stirred.value ? 3 : 0.5)));
    this.open.value = frame.pool;
    const deep = Math.max(0.2, -plumb.y);
    if (still) this.level.value.set(frame.bilge, 0, 0);
    else this.level.value.set(frame.bilge, plumb.x / deep, plumb.z / deep);
    this.standing.visible = stages > 1;
    this.down.value.copy(plumb).normalize();
    let any_ = false;
    for (let i = 0; i < this.much.value.length; i++) {
      const cable = i - seams.length;
      const strong =
        cable < 0
          ? (leaks[i] ?? 0)
          : !still && frame.harm > 0.35 + 0.18 * cable && !frame.flat
            ? frame.harm
            : 0;
      this.much.value[i] = strong;
      if (strong > 0.015) any_ = true;
    }
    this.flying.visible = any_ && stages > 1;
  }

  dispose(): void {
    for (const mesh of [this.standing, this.core, this.flying]) {
      this.room.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

/** One sheet for the pool and one for each stretch of floor, which leaves the pool out. */
function pools(): BufferGeometry {
  const [corners, middles, index]: [number[], number[], number[]] = [[], [], []];
  const sheet = (x0: number, x1: number, z0: number, z1: number, y: number, middle: number) => {
    const first = corners.length / 3;
    const [long, wide] = [Math.ceil((x1 - x0) / 1.4), Math.ceil((z1 - z0) / 1.4)];
    for (let i = 0; i <= long; i++)
      for (let j = 0; j <= wide; j++) {
        corners.push(...place([mixed(x0, x1, i / long), y, mixed(z0, z1, j / wide)]));
        middles.push(middle);
        if (i === long || j === wide) continue;
        const a = first + i * (wide + 1) + j;
        index.push(a, a + 1, a + wide + 1, a + 1, a + wide + 2, a + wide + 1);
      }
  };
  const { fore, aft, half, water } = pool;
  sheet(aft + 0.01, fore - 0.01, -half + 0.01, half - 0.01, water, 99);
  for (const [x0, x1, wide] of wells) sheet(x0, x1, -wide, wide, FLOOR, -(x0 + x1) / 2);
  const [x0, x1] = [rooms.bay[0], rooms.bay[1]];
  const middle = -(x0 + x1) / 2;
  sheet(x0, aft - 0.1, -3.66, 3.66, FLOOR, middle);
  sheet(fore + 0.1, x1, -3.66, 3.66, FLOOR, middle);
  for (const side of [1, -1]) {
    const [a, b] = [side * (half + 0.1), side * 3.66];
    sheet(aft - 0.1, fore + 0.1, Math.min(a, b), Math.max(a, b), FLOOR, middle);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(corners, 3));
  geometry.setAttribute('middle', new Float32BufferAttribute(middles, 1));
  geometry.setIndex(index);
  return geometry;
}

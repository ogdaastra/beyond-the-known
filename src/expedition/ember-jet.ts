import type { Matrix4 } from 'three';
import {
  BufferAttribute,
  CustomBlending,
  DataTexture,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RepeatWrapping,
  RGFormat,
  Vector3,
  Vector4,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { GameServices, SeaGlow } from '../contracts';
import { CRACK, mouthOf, NOTICE } from './ember-vent';

/** Vents drawn at once. They stand in small groups. */
const VENTS = 4;
/** Metres from which what comes out of one can still be made out. */
const SEEN = 60;
/** Smoke, sparks, bubbles that are always there, and bubbles that only come with a blow. */
const [PUFFS, SPARKS, BEADS, FROTH] = [112, 84, 34, 46];
const EACH = PUFFS + SPARKS + BEADS + FROTH;

/** One vent, now. */
export interface Fire {
  /** Where it stands, which way its crack runs and how large it is. */
  readonly pose: Matrix4;
  readonly size: number;
  /** Seconds into its round, and which round that is. */
  readonly at: number;
  readonly turn: number;
  /** How hot it is, from 0 to 1. */
  readonly heat: number;
  /** 1 for a vent that works, and 0 for one that has gone quiet. */
  readonly power: number;
  readonly far: number;
}

/** Clouds in the first channel and finer ones in the second. It repeats without a seam. */
function clouds(): DataTexture {
  const size = 64;
  const roll = (x: number, y: number, seed: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const ease = (t: number) => t * t * (3 - 2 * t);
  const layer = (cells: number, seed: number) => (u: number, v: number) => {
    const [x, y] = [u * cells, v * cells];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const at = (a: number, b: number) => roll(a % cells, b % cells, seed);
    const [p, q] = [ease(x - i), ease(y - j)];
    return (
      (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) +
      (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q
    );
  };
  const [a, b, c, d] = [layer(5, 1), layer(11, 2), layer(17, 3), layer(31, 4)];
  const data = new Uint8Array(size * size * 2);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const [u, v] = [i / size, j / size];
      data[2 * (j * size + i)] = 255 * (0.66 * a(u, v) + 0.34 * b(u, v));
      data[2 * (j * size + i) + 1] = 255 * (0.62 * c(u, v) + 0.38 * d(u, v));
    }
  const map = new DataTexture(data, size, size, RGFormat);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.unpackAlignment = 1;
  map.needsUpdate = true;
  return map;
}

/**
 * What an ember vent throws up: smoke that starts out as fire, sparks, and bubbles. Every piece
 * has a moment of its own in the round of the vent, and where it is follows from how long ago that
 * was. So nothing is kept from one picture to the next, and all of it moves in every one of them.
 */
export class EmberJets {
  private readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicMaterial>;
  private readonly map = clouds();
  /** Middle of the mouth, and size. */
  private readonly mouth = { value: Array.from({ length: VENTS }, () => new Vector4()) };
  /** Which way the crack runs, and how hot it is. */
  private readonly along = { value: Array.from({ length: VENTS }, () => new Vector4()) };
  /** Seconds into its round, the number of the round, its power and a number of its own. */
  private readonly beat = { value: Array.from({ length: VENTS }, () => new Vector4()) };
  private readonly calm = { value: 0 };
  private readonly lights: {
    at: [number, number, number];
    colour: [number, number, number];
    reach: number;
  }[] = Array.from({ length: VENTS }, () => ({ at: [0, 0, 0], colour: [0, 0, 0], reach: 1 }));
  private lit = false;
  private readonly spot = new Vector3();

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove' | 'setSeaFires'>,
    { open, shut }: { readonly open: number; readonly shut: number },
  ) {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    // The same numbers on every start.
    let state = 77;
    const roll = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    const round = open + shut;
    const own: number[] = [];
    const kind: number[] = [];
    for (let vent = 0; vent < VENTS; vent++)
      for (let n = 0; n < EACH; n++) {
        const [k, i, many] =
          n < PUFFS
            ? [0, n, PUFFS]
            : n < PUFFS + SPARKS
              ? [1, n - PUFFS, SPARKS]
              : n < PUFFS + SPARKS + BEADS
                ? [2, n - PUFFS - SPARKS, BEADS]
                : [3, n - PUFFS - SPARKS - BEADS, FROTH];
        const t = (i + 0.8 * roll()) / many;
        // Smoke comes with the blow, and a little before it. A few sparks give notice.
        const born =
          k === 0
            ? open - 0.75 + (shut + 0.7) * t
            : k === 1
              ? open - NOTICE + (shut + NOTICE) * t ** 0.72
              : k === 2
                ? round * t
                : open - 0.3 + (shut + 0.2) * t;
        own.push(born % round, roll(), roll(), roll());
        kind.push(k, vent);
      }
    geometry.setAttribute('own', new InstancedBufferAttribute(new Float32Array(own), 4));
    geometry.setAttribute('kind', new InstancedBufferAttribute(new Float32Array(kind), 2));
    geometry.instanceCount = 0;

    const material = new MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      forceSinglePass: true,
      // Fire adds its light and smoke covers what is behind it, in one drawing.
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });
    material.name = 'ember-jets';
    material.defines = { SEA_ADDED: '', SEA_COVERS: '', BTK_EMBER_JETS: '' };
    const uniforms = {
      jetClouds: { value: this.map },
      jetMouth: this.mouth,
      jetAlong: this.along,
      jetBeat: this.beat,
      jetCalm: this.calm,
    };
    material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', `${points(open, shut)}\nvoid main() {`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${move}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `${shade}\nvoid main() {`)
        .replace(
          '#include <opaque_fragment>',
          `vec4 shown = jet(seaPosition);
          if (shown.a + shown.r <= 0.003) discard;
          outgoingLight = shown.rgb;
          diffuseColor = vec4(vec3(0.1), shown.a);
          #include <opaque_fragment>`,
        );
    };
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'ember-jets';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.userData['unreflected'] = true;
    render.add(this.mesh, 'effects');
  }

  /** What each of them is doing now, the nearest first. */
  show(fires: readonly Fire[], still: boolean): void {
    let count = 0;
    for (const { pose, size, at, turn, heat, power, far } of fires) {
      if (count === VENTS || far > SEEN) break;
      const light = this.lights[count];
      if (!light) break;
      const { x, y, z } = this.spot.set(0, mouthOf(size) / size, 0).applyMatrix4(pose);
      this.mouth.value[count]?.set(x, y, z, size);
      this.beat.value[count]?.set(at, turn % 97, power, (x * 0.37 + z * 0.73) % 1);
      const way = this.spot.set(1, 0, 0).transformDirection(pose);
      this.along.value[count]?.set(way.x, way.y, way.z, heat);
      light.at = [x, y + 0.1 + 0.35 * heat, z];
      light.reach = 0.45 + 0.35 * heat;
      const strong = power * (0.12 + 0.75 * heat * heat);
      light.colour = [1.2 * strong, 0.46 * strong, 0.09 * strong];
      count++;
    }
    this.calm.value = Number(still);
    this.mesh.geometry.instanceCount = count * EACH;
    this.mesh.visible = count > 0;
    if (count || this.lit) this.render.setSeaFires?.(this.lights.slice(0, count));
    this.lit = count > 0;
  }

  dispose(): void {
    this.render.remove(this.mesh);
    if (this.lit) this.render.setSeaFires?.([]);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.map.dispose();
  }
}

const passed = /* glsl */ `
  varying vec4 jetLook; // Across the square, how much of it there is, and its kind.
  varying vec4 jetOwn;  // How hot it still is, how far up, and two numbers of its own.
`;
const points = (open: number, shut: number) => /* glsl */ `
  ${passed}
  attribute vec4 own;
  attribute vec2 kind;
  uniform vec4 jetMouth[${String(VENTS)}], jetAlong[${String(VENTS)}], jetBeat[${String(VENTS)}];
  uniform float jetCalm;
  float jetRoll(float n) { return fract(sin(n) * 43758.5453); }
  const float OPEN = ${open.toFixed(3)}, ROUND = ${(open + shut).toFixed(3)};
`;
const move = /* glsl */ `
  int whose = int(kind.y + 0.5);
  vec4 mouth = jetMouth[whose], along = jetAlong[whose], beat = jetBeat[whose];
  float age = beat.x - own.x, turn = beat.y;
  // It was thrown up in the round before this one.
  if (age < 0.0) { age += ROUND; turn -= 1.0; }
  // No two rounds are alike.
  float seed = turn * 7.31 + beat.w * 91.0;
  vec3 dice = fract(own.yzw + vec3(jetRoll(seed), jetRoll(seed + 1.7), jetRoll(seed + 3.1)));
  bool puff = kind.x < 0.5, spark = !puff && kind.x < 1.5, froth = kind.x > 2.5;
  float life = puff ? 2.3 + 1.1 * dice.x : spark ? 0.55 + 0.95 * dice.x : 3.2 + 1.8 * dice.x;
  // Some of it never gets away from the mouth, and burns there.
  bool stays = puff && dice.z < 0.36;
  if (stays) life *= 0.36;
  // How strongly the vent was blowing as this left it.
  float blow = smoothstep(OPEN - 0.2, OPEN + 0.25, own.x) * (1.0 - 0.75 * smoothstep(ROUND - 1.0, ROUND, own.x));
  float force = puff ? 0.12 + 0.88 * blow : spark ? 0.3 + 0.7 * blow : 1.0;
  if (jetCalm > 0.5) {
    // Without movement it stands there, for as long as it blows.
    age = life * own.y;
    blow = smoothstep(0.5, 0.9, along.w);
    force = puff ? blow : spark ? 0.0 : froth ? blow : 1.0;
  }
  float t = age / life;
  float up, wide, size, shown, heat = 0.0;
  float a = dice.y * 6.2831853;
  vec3 middle = mouth.xyz + along.xyz * (2.0 * dice.z - 1.0) * ${(CRACK * 0.72).toFixed(3)} * mouth.w * (puff ? 0.75 : 0.95);
  vec2 stretch = vec2(1.0);
  vec3 going = vec3(0.0, 1.0, 0.0);
  if (puff) {
    // The water stops it within a metre or two, and then it only drifts up.
    float speed = (1.5 + 2.7 * dice.x) * force * (stays ? 0.3 : 1.0);
    up = speed / 2.3 * (1.0 - exp(-2.3 * age)) + 0.34 * age;
    wide = 0.03 + 0.13 * up;
    float curl = a + 1.1 * up;
    middle += vec3(cos(curl) * wide, up, sin(curl) * wide);
    // The whole column leans and wanders together.
    middle.xz += 0.075 * up * up * vec2(sin(beat.x * 0.4833219 + beat.w * 40.0), cos(beat.x * 0.4833219 + beat.w * 17.0));
    size = mouth.w * (0.145 + 0.3 * (1.0 - exp(-1.4 * age)) + 0.07 * age) * (stays ? 0.62 : 0.55 + 0.7 * dice.z) * (0.5 + 0.5 * force);
    shown = smoothstep(0.0, 0.02, t) * (1.0 - smoothstep(0.3, 1.0, t)) * (0.35 + 0.65 * blow) * (stays ? 0.6 : 1.0);
    heat = exp(-age * (3.9 - 1.2 * blow)) * (0.35 + 0.65 * blow);
  } else if (spark) {
    float speed = (1.6 + 3.6 * dice.z * dice.z) * (0.55 + 0.45 * blow);
    float drag = 2.1;
    float gone = (1.0 - exp(-drag * age)) / drag;
    float out_ = (0.12 + 0.75 * dice.x * dice.x) * speed;
    middle += vec3(cos(a) * out_ * gone, speed * gone - 0.42 * age * age, sin(a) * out_ * gone);
    middle.xz += 0.05 * age * vec2(sin(9.0 * age + a), cos(8.0 * age + a * 2.0));
    float left = exp(-drag * age);
    going = vec3(cos(a) * out_ * left, speed * left - 0.84 * age, sin(a) * out_ * left);
    size = 0.0065 + 0.011 * dice.y * dice.y;
    stretch.y = 1.0 + min(6.0, 2.4 * length(going));
    shown = smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.55, 1.0, t)) * step(own.w, force);
    heat = 1.0 - t;
    up = middle.y - mouth.y;
  } else {
    float speed = 0.3 + 0.3 * dice.z + (froth ? 0.35 : 0.0);
    up = speed * age;
    float sway = 0.035 + 0.05 * up;
    middle += vec3(cos(a + 3.1 * age) * sway, up, sin(a * 1.3 + 2.7 * age) * sway);
    size = (0.006 + 0.021 * dice.x * dice.x * dice.x) * (1.0 + 0.1 * up) * (froth ? 1.25 : 1.0);
    shown = smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.82, 1.0, t)) * (froth ? 0.9 : 0.8);
    heat = exp(-2.5 * up) * (froth ? 1.0 : 0.45);
  }
  shown *= beat.z * step(t, 1.0);
  float away = distance(middle, cameraPosition);
  // Nothing fills the view of somebody who stands in it, and nothing is smaller than a pixel.
  float least = 0.0011 * away;
  if (!puff) {
    shown *= min(1.0, size / least) * smoothstep(0.12, 0.4, away);
    size = max(size, least);
  } else shown *= smoothstep(0.25, 1.3, away);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 above = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  if (spark) {
    // Drawn out along the way that it is going.
    vec3 eye = (cameraPosition - middle) / max(away, 0.01);
    vec3 flat_ = going - eye * dot(going, eye);
    if (dot(flat_, flat_) > 1e-6) {
      above = normalize(flat_);
      right = normalize(cross(above, eye));
      stretch.y = 1.0 + (stretch.y - 1.0) * length(flat_) / max(length(going), 0.001);
    }
  } else if (puff) {
    float lean = (dice.x - 0.5) * 1.6 * age + a;
    vec3 was = right;
    right = right * cos(lean) + above * sin(lean);
    above = above * cos(lean) - was * sin(lean);
  }
  transformed = middle + (right * position.x * stretch.x + above * position.y * stretch.y) * size;
  jetLook = vec4(position.xy, shown, kind.x);
  jetOwn = vec4(heat, up, dice.x + own.y, a);
  if (shown <= 0.002) transformed = vec3(0.0, -9000.0, 0.0);
`;
const shade = /* glsl */ `
  ${passed}
  uniform sampler2D jetClouds;
  vec4 jet(vec3 at) {
    float depth = cameraPosition.y + seaEyeDepth - at.y;
    float away = distance(at, cameraPosition);
    vec2 p = jetLook.xy;
    float r = length(p), shown = jetLook.z, heat = jetOwn.x;
    vec3 sea = seaHue(max(depth, 0.0)) * seaHour(max(depth, 0.0));
    // What covers the view thins out with distance, as the water in between takes over.
    float clear_ = exp(-dot(seaEyeLoss, vec3(0.3333)) * away);
    if (r >= 1.0) return vec4(0.0);
    if (jetLook.w < 0.5) {
      // A ball of smoke, torn at its edges, that rolls over as it grows.
      vec2 q = p * 0.17 + vec2(jetOwn.z * 5.3, jetOwn.w - 0.05 * jetOwn.y);
      vec2 torn = texture2D(jetClouds, q + 0.06 * texture2D(jetClouds, q * 1.9 + 0.4).rg).rg;
      float thick = 0.62 * torn.r + 0.38 * texture2D(jetClouds, q * 2.6).g;
      float body = smoothstep(0.0, 0.42, thick - 0.1 - 0.62 * r * r);
      if (body <= 0.0) return vec4(0.0);
      // The side that faces up has the light of the water. The other has that of the fire below.
      float c = cos(jetOwn.w + (jetOwn.z - 0.5)), s = sin(jetOwn.w);
      float over = 0.5 + 0.5 * dot(p, normalize(vec2(s, c) + 1e-4)) + 0.7 * (thick - 0.5);
      vec3 smoke = vec3(0.34, 0.31, 0.29) * mix(sea, vec3(dot(sea, vec3(0.3333))), 0.45) * (0.3 + 1.0 * clamp(over, 0.0, 1.0));
      smoke += vec3(0.20, 0.06, 0.012) * exp(-2.4 * jetOwn.y) * (1.0 - 0.7 * over);
      // Fire shows where it is thickest, and goes from white over orange to a dull red.
      float burn = heat * (0.45 + 1.25 * thick) * (1.0 - 0.55 * r);
      vec3 fire = vec3(0.42, 0.07, 0.008) * smoothstep(0.1, 0.34, burn)
        + vec3(1.5, 0.52, 0.05) * smoothstep(0.28, 0.66, burn)
        + vec3(1.2, 1.1, 0.5) * smoothstep(0.7, 1.1, burn);
      float cover = 0.62 * body * shown;
      return vec4((smoke * clear_ + fire) * cover, cover * clear_);
    }
    if (jetLook.w < 1.5) {
      float core = exp(-7.0 * r * r) * (1.0 - r);
      vec3 colour = mix(vec3(1.3, 0.10, 0.01), vec3(3.4, 1.5, 0.35), smoothstep(0.25, 0.85, heat));
      return vec4(colour * core * shown * 1.6, 0.0);
    }
    float rim = smoothstep(0.5, 0.93, r) * (1.0 - smoothstep(0.93, 1.0, r));
    float above_ = 0.5 + 0.5 * p.y;
    float glint = 1.0 - smoothstep(0.03, 0.26, distance(p, vec2(-0.3, 0.42)));
    vec3 colour = sea * (1.2 + 1.3 * rim * above_ + 1.6 * glint) + vec3(1.0, 0.3, 0.05) * heat * (0.2 + 0.8 * (1.0 - above_));
    float cover = (0.09 + 0.6 * rim + 0.8 * glint) * shown * clear_;
    return vec4(colour * cover, cover);
  }
`;

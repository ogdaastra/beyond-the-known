import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LatheGeometry,
  Mesh,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { Brooder } from './brooder';

const { abs, cos, exp, max, min, PI, sin } = Math;

/** Arms of hers that are ever drawn at once, the rings along each and round it, and its suckers. */
const ARMS = 3;
const [ROWS, SIDES] = [84, 14];
const SUCKERS = 46;
const SPARKS = 90;
/** Metres of an arm that are drawn before it comes down on the glass. */
const FREE = 7.5;
/** The outside of the glass, in metres from the middle of the ball. */
const GLASS = 1.3;

/**
 * Where an arm goes: out of the dark, down onto the glass, and round it. Everything on it is placed
 * by how many metres it is from where the arm first touches, below zero for what does not yet.
 */
const along = `
  uniform vec3 lands;
  uniform vec3 goes;
  uniform float wraps;
  uniform float reach;
  uniform float off;
  uniform float squeeze;
  uniform float bend;
  uniform float now;
  // Where two of them cross, one lies on the other.
  uniform float lies;
  const float R = ${GLASS.toFixed(2)};
  float tipAt() { return reach * wraps * R; }
  float thick(float u) {
    float d = max(0.0, tipAt() - u);
    return 0.035 + 0.43 * (1.0 - exp(-d * 0.42));
  }
  vec3 axis(float u) {
    vec3 side = cross(lands, goes);
    float r = thick(u) * (1.0 - 0.25 * squeeze);
    if (u > 0.0) {
      float a = u / R;
      float sway = bend * sin(a * 1.25) + 0.05 * sin(now * 0.7 + a * 3.0);
      vec3 on = normalize(lands * cos(a) + goes * sin(a) + side * sway);
      // The last of it curls off the glass again, and feels about.
      float curls = smoothstep(0.5, 0.0, tipAt() - u);
      return on * (R + r + off + 0.14 * curls * (1.0 + sin(now * 2.1)));
    }
    float b = -u;
    vec3 far = lands * (R + r + off + 0.075 * b * b) - goes * b;
    far += side * (0.05 * b * sin(now * 0.45 + b * 0.5)) + vec3(0.0, -0.035 * b * b, 0.0);
    return far;
  }
  void frame(float u, out vec3 at, out vec3 up, out vec3 side) {
    at = axis(u);
    vec3 way = normalize(axis(u + 0.03) - axis(u - 0.03));
    up = u > 0.0 ? normalize(at) : normalize(mix(normalize(at), lands, clamp(-u, 0.0, 1.0)));
    side = normalize(cross(way, up));
    up = cross(side, way);
  }`;

/** What little light there is in the ball, and what falls back onto her from the water. */
const light = `
  uniform vec3 dialsAt;
  uniform float dials;
  uniform vec3 lampAt;
  uniform vec3 lamp;
  uniform vec3 nest;
  vec3 litAt(vec3 p, vec3 n) {
    vec3 to = dialsAt - p;
    float d2 = dot(to, to);
    vec3 sum = vec3(0.12, 0.5, 0.24) * dials * (0.25 + 0.75 * max(0.0, dot(n, to) / sqrt(d2))) / (1.0 + 1.6 * d2);
    to = lampAt - p;
    d2 = dot(to, to);
    sum += lamp * (0.35 + 0.65 * max(0.0, dot(n, to) / sqrt(d2))) / (1.0 + 0.7 * d2);
    return sum + nest * (0.6 - 0.4 * n.y);
  }`;

const hashes = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float soft(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f *= f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }`;

const skin = {
  vertexShader: `
    ${along}
    varying vec3 vAt;
    varying vec3 vOut;
    varying vec2 vOn;
    varying float vFrom;
    void main() {
      // More of the rings where it lies on the glass.
      float t = position.x;
      float tip = tipAt();
      float u = t < 0.3 ? mix(-${FREE.toFixed(1)}, 0.0, t / 0.3) : mix(0.0, tip, (t - 0.3) / 0.7);
      vec3 at, up, side;
      frame(u, at, up, side);
      float a = position.y;
      float r = thick(u) * (t >= 0.999 ? 0.02 : 1.0);
      float flat_ = u > 0.0 ? 0.25 * squeeze + 0.12 : 0.0;
      vec3 out_ = up * cos(a) * (1.0 - flat_) + side * sin(a) * (1.0 + flat_);
      vec3 p = at + out_ * r;
      // Flesh does not go through glass. It gets wider.
      float in_ = length(p);
      if (in_ < R + 0.02 + lies && u > -0.8) p *= (R + 0.02 + lies) / in_;
      vAt = p;
      vOut = normalize(up * cos(a) + side * sin(a));
      vOn = vec2(u - tip, a);
      vFrom = u;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: `
    ${light}
    ${hashes}
    uniform float now;
    varying vec3 vAt;
    varying vec3 vOut;
    varying vec2 vOn;
    varying float vFrom;
    void main() {
      vec3 n = normalize(vOut);
      float under = smoothstep(-0.2, -0.85, cos(vOn.y));
      // Skin that never holds quite still, in the colour that is no colour down here.
      float folds = soft(vec2(vOn.x * 7.0, vOn.y * 2.5)) * 0.6 + soft(vec2(vOn.x * 24.0, vOn.y * 9.0)) * 0.4;
      float moods = soft(vec2(vOn.x * 1.3 - now * 0.22, vOn.y * 0.8 + 4.0));
      vec3 flesh = mix(vec3(0.2, 0.035, 0.03), vec3(0.46, 0.13, 0.09), folds);
      flesh = mix(flesh, vec3(0.07, 0.012, 0.018), 0.65 * smoothstep(0.35, 0.75, moods));
      flesh = mix(flesh, vec3(0.62, 0.38, 0.32), 0.7 * under);
      vec3 seen = flesh * litAt(vAt, n);
      gl_FragColor = vec4(seen * exp(min(0.0, vFrom) * 0.32), 1.0);
    }`,
};

/** A cup with a rim that lies on the glass, and a ring of small hooks inside it that do not. */
const cups = {
  vertexShader: `
    ${along}
    attribute vec3 cup;
    varying vec3 vAt;
    varying vec3 vOut;
    varying vec3 vIn;
    varying float vFrom;
    void main() {
      float tip = tipAt();
      float u = tip - cup.x;
      float r = thick(u);
      vec3 at, up, side;
      frame(u, at, up, side);
      float wide = r * 0.56 * (1.0 + 0.24 * squeeze * step(0.0, u)) * cup.z;
      vec3 centre = at + side * cup.y * r * 0.52 - up * r * 0.72;
      float held = step(0.02, u) * (1.0 - smoothstep(0.0, 0.05, off));
      vec3 face = up;
      if (held > 0.5) {
        face = normalize(centre);
        centre = face * (R + 0.012 + lies);
      }
      vec3 a = normalize(cross(face, vec3(0.31, 0.2, 0.93)));
      vec3 b = cross(face, a);
      // It breathes against the glass, each in its own time.
      float pulls = 1.0 + 0.05 * sin(now * 1.7 + cup.x * 9.0) * held;
      vec3 p = centre + (a * position.x + b * position.z) * wide * pulls + face * position.y * wide * (1.0 - 0.45 * held);
      // Far down the free part there is no telling one from the next.
      if (u < -4.0) p = at;
      float in_ = length(p);
      if (in_ < R + 0.006 + lies && u > 0.0) p *= (R + 0.006 + lies) / in_;
      vAt = p;
      vIn = position;
      vOut = normalize(a * normal.x + b * normal.z + face * normal.y);
      vFrom = u;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: `
    ${light}
    uniform float squeeze;
    varying vec3 vAt;
    varying vec3 vOut;
    varying vec3 vIn;
    varying float vFrom;
    void main() {
      float r = length(vIn.xz);
      float a = atan(vIn.z, vIn.x);
      vec3 pale = mix(vec3(0.74, 0.5, 0.43), vec3(1.0, 0.86, 0.78), 0.4 + 0.5 * squeeze);
      vec3 col = mix(vec3(0.16, 0.05, 0.05), pale, smoothstep(0.5, 0.8, r));
      // Folds in the rim, and the teeth.
      col *= 0.88 + 0.12 * cos(a * 26.0 + 1.4 * sin(a * 3.0));
      float teeth = smoothstep(0.72, 0.86, cos(a * 17.0)) * smoothstep(0.46, 0.54, r) * smoothstep(0.68, 0.6, r);
      col = mix(col, vec3(0.95, 0.9, 0.74), teeth);
      vec3 n = normalize(vOut);
      vec3 seen = col * litAt(vAt, n) * 1.25;
      gl_FragColor = vec4(seen * exp(min(0.0, vFrom) * 0.32), 1.0);
    }`,
};

/** Small life in the water that lights up when something brushes past it. */
const sparks = {
  vertexShader: `
    ${along}
    uniform float stir;
    uniform float tall;
    attribute vec4 seed;
    varying float vLit;
    void main() {
      float beat = fract(now * (0.35 + 0.4 * seed.z) + seed.w);
      float u = mix(-${FREE.toFixed(1)}, tipAt() + 0.2, seed.x);
      vec3 at, up, side;
      frame(u, at, up, side);
      float a = 6.2832 * seed.y;
      vec3 p = at + (up * cos(a) + side * sin(a)) * thick(u) * (1.05 + 0.7 * beat);
      p.y -= 0.25 * beat;
      if (length(p) < R + 0.03) p = normalize(p) * (R + 0.03);
      vLit = stir * exp(-beat * 5.0) * step(0.02, beat);
      vec4 view = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * view;
      gl_PointSize = clamp(tall * (0.007 + 0.012 * seed.z) / -view.z, 1.0, 9.0);
    }`,
  fragmentShader: `
    varying float vLit;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      float on = max(0.0, 1.0 - d);
      gl_FragColor = vec4(vec3(0.16, 0.62, 1.0) * on * on * vLit * 1.6, 1.0);
    }`,
};

function sleeve(): BufferGeometry {
  const at: number[] = [];
  const index: number[] = [];
  for (let row = 0; row <= ROWS; row++)
    for (let side = 0; side <= SIDES; side++) at.push(row / ROWS, (side / SIDES) * 2 * PI, 0);
  const wide = SIDES + 1;
  for (let row = 0; row < ROWS; row++)
    for (let side = 0; side < SIDES; side++) {
      const i = row * wide + side;
      index.push(i, i + wide, i + 1, i + 1, i + wide, i + wide + 1);
    }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  shape.setIndex(index);
  return shape;
}
function rows(): InstancedBufferGeometry {
  // From the middle of the cup out over the rim, which is what lies on the glass at 0.
  const cup = new LatheGeometry(
    [
      [0.02, 0.55],
      [0.4, 0.42],
      [0.56, 0.12],
      [0.66, 0.02],
      [0.82, -0.02],
      [0.98, 0.05],
      [1, 0.2],
      [0.8, 0.6],
      [0.62, 0.95],
    ].map(([r = 0, h = 0]) => new Vector2(r, h)),
    22,
  );
  const shape = new InstancedBufferGeometry();
  shape.index = cup.index;
  shape.setAttribute('position', cup.getAttribute('position'));
  shape.setAttribute('normal', cup.getAttribute('normal'));
  const each = new Float32Array(SUCKERS * 3);
  let d = 0.16;
  for (let i = 0; i < SUCKERS; i++) {
    const r = 0.035 + 0.43 * (1 - exp(-d * 0.42));
    each.set([d, i % 2 ? 1 : -1, 0.94 + 0.12 * abs(sin(i * 5.1))], i * 3);
    // The two rows stand in each other's gaps.
    d += r * 0.66;
  }
  shape.setAttribute('cup', new InstancedBufferAttribute(each, 3));
  shape.instanceCount = SUCKERS;
  return shape;
}
function specks(): BufferGeometry {
  const seeds = new Float32Array(SPARKS * 4);
  for (let i = 0; i < seeds.length; i++) {
    const wide = sin((i + 1) * 12.9898) * 43758.5453;
    seeds[i] = wide - Math.floor(wide);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('seed', new BufferAttribute(seeds, 4));
  shape.setAttribute('position', new BufferAttribute(new Float32Array(SPARKS * 3), 3));
  return shape;
}

/** The light that she is seen by, all of it in the frame of the ball. */
export interface Lit {
  readonly dialsAt: Vector3;
  readonly dials: number;
  readonly lampAt: Vector3;
  readonly lamp: Vector3;
  /** What shines round her at home. */
  readonly nest: Vector3;
}
const shared = () => ({
  dialsAt: { value: new Vector3(0, -0.2, -0.6) },
  dials: { value: 1 },
  lampAt: { value: new Vector3(0, -0.5, -1.5) },
  lamp: { value: new Vector3() },
  nest: { value: new Vector3() },
  now: { value: 0 },
  tall: { value: 720 },
});

/** One arm, and how it has got hold. */
class Arm {
  readonly group = new Group();
  readonly uniforms;
  /** How far it has come, and how far it is meant to, from 0 to 1. */
  private reach = 0;
  private wants = 0;
  private lifted = 1;
  private still = 0;

  constructor(
    light: ReturnType<typeof shared>,
    skinShape: BufferGeometry,
    cupShape: BufferGeometry,
    speckShape: BufferGeometry,
    lies: number,
  ) {
    this.uniforms = {
      ...light,
      lands: { value: new Vector3(1, 0, 0) },
      goes: { value: new Vector3(0, 1, 0) },
      wraps: { value: 2.4 },
      reach: { value: 0 },
      off: { value: 1 },
      squeeze: { value: 0 },
      bend: { value: 0.3 },
      stir: { value: 0 },
      lies: { value: lies },
    };
    const { uniforms } = this;
    const arm = new Mesh(skinShape, new ShaderMaterial({ uniforms, ...skin }));
    const under = new Mesh(cupShape, new ShaderMaterial({ uniforms, ...cups }));
    const dots = new Points(
      speckShape,
      new ShaderMaterial({
        ...{ uniforms, ...sparks },
        ...{ transparent: true, depthWrite: false, blending: AdditiveBlending },
      }),
    );
    for (const one of [arm, under, dots]) {
      one.frustumCulled = false;
      this.group.add(one);
    }
    this.group.name = 'brooder-arm';
    this.group.visible = false;
  }

  /** It comes down there and goes across what they are looking at. */
  lay(lands: Vector3, over: Vector3, bend: number, wraps: number): void {
    const { uniforms } = this;
    uniforms.lands.value.copy(lands);
    const goes = uniforms.goes.value.copy(over).addScaledVector(lands, -over.dot(lands));
    if (goes.lengthSq() < 0.05)
      goes.set(-lands.y, lands.x, 0.3).addScaledVector(lands, -0.3 * lands.z);
    goes.normalize();
    uniforms.bend.value = bend;
    uniforms.wraps.value = wraps;
    this.reach = this.wants = 0.12;
    this.still = 0;
    this.lifted = 0.9;
  }

  /** The middle of one of its cups on the glass, as a direction, and its width there. 0 for none. */
  cup(out: Vector3): number {
    const { bend, goes, lands, wraps } = this.uniforms;
    const tip = this.reach * wraps.value * GLASS;
    if (!this.group.visible || tip < 0.6) return 0;
    const u = 0.25 + (tip - 0.4) * Math.random();
    const r = 0.035 + 0.43 * (1 - exp(-(tip - u) * 0.42));
    const a = u / GLASS;
    const aside = bend.value * sin(a * 1.25) + ((Math.random() < 0.5 ? 1 : -1) * 0.52 * r) / GLASS;
    out
      .crossVectors(lands.value, goes.value)
      .multiplyScalar(aside)
      .addScaledVector(lands.value, cos(a))
      .addScaledVector(goes.value, sin(a))
      .normalize();
    return (0.56 * r) / GLASS;
  }

  /** True in the moment in which some of its suckers let go of the glass and take hold further on. */
  update(dt: number, on: boolean, hard: number, whole: boolean): boolean {
    const { uniforms } = this;
    this.lifted += ((on ? 0 : 3.2) - this.lifted) * (1 - exp(-(on ? 5 : 0.9) * dt));
    const { visible } = this.group;
    this.group.visible = on || (visible && this.lifted < 2.9);
    if (!this.group.visible) {
      this.reach = this.wants = 0;
      return false;
    }
    let steps = false;
    this.still -= dt;
    if (on && this.still <= 0 && this.wants < 1) {
      // It never slides. It holds on, and lets go, and holds on again.
      this.wants = min(1, this.wants + (whole ? 0.3 : 0.1) + 0.12 * Math.random());
      this.still = whole ? 0.3 : 0.55 + 0.9 * Math.random();
      steps = true;
    }
    if (!on) this.wants = max(0.1, this.wants - 0.5 * dt);
    this.reach += (this.wants - this.reach) * (1 - exp(-(on ? 7 : 2) * dt));
    uniforms.reach.value = this.reach;
    uniforms.off.value = max(0, this.lifted);
    uniforms.squeeze.value += (hard - uniforms.squeeze.value) * (1 - exp(-3 * dt));
    const moves = abs(this.wants - this.reach) * 2 + (on ? 0.12 : 0.7);
    uniforms.stir.value += (min(1, moves) - uniforms.stir.value) * (1 - exp(-4 * dt));
    return steps;
  }
}

const eyeball = {
  vertexShader: `
    varying vec3 vAt;
    varying vec3 vOut;
    varying vec3 vOn;
    void main() {
      vOn = position;
      vec4 at = modelMatrix * vec4(position, 1.0);
      vAt = at.xyz;
      vOut = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * at;
    }`,
  fragmentShader: `
    uniform vec3 shine;
    uniform vec3 glint;
    uniform float open;
    uniform float now;
    ${hashes}
    varying vec3 vAt;
    varying vec3 vOut;
    varying vec3 vOn;
    void main() {
      vec3 p = normalize(vOn);
      vec3 n = normalize(vOut);
      vec3 look = normalize(cameraPosition - vAt);
      // It looks along -Z. The slit lies flat, however she does.
      float ahead = -p.z;
      vec2 q = p.xy;
      float r = length(q);
      float lids = smoothstep(open * 0.62, open * 0.62 - 0.05, abs(q.y + 0.03 * sin(q.x * 9.0)));
      float slit = length(vec2(max(0.0, abs(q.x) - 0.26), q.y * 1.9));
      float pupil = smoothstep(0.125, 0.1, slit);
      float rays = soft(vec2(atan(q.y, q.x) * 14.0, r * 4.0)) * 0.6 + soft(vec2(atan(q.y, q.x) * 40.0, r * 9.0)) * 0.4;
      vec3 gold = mix(vec3(0.5, 0.26, 0.05), vec3(1.0, 0.78, 0.3), rays) * smoothstep(0.62, 0.3, r);
      vec3 iris = mix(gold, vec3(0.12, 0.05, 0.04), smoothstep(0.46, 0.62, r));
      iris *= 1.0 - pupil;
      vec3 flesh = mix(vec3(0.24, 0.05, 0.04), vec3(0.5, 0.17, 0.12), soft(vec2(q.x * 9.0, q.y * 16.0)));
      vec3 col = mix(flesh, iris, lids * step(0.0, ahead));
      float faces = 0.35 + 0.65 * max(0.0, dot(n, look));
      vec3 seen = col * (shine + glint) * faces;
      // Wet, and so large that the whole ball is in it.
      vec3 back = reflect(-look, n);
      float spot = pow(max(0.0, dot(back, look)), 60.0) + 0.5 * pow(max(0.0, dot(back, normalize(look + vec3(0.25, -0.18, 0.0)))), 220.0);
      seen += (glint * 1.4 + vec3(0.1, 0.45, 0.2) * 0.5 + shine * 0.4) * spot * lids;
      gl_FragColor = vec4(seen, 1.0);
    }`,
};

/** Metres that the side of her head is wide where the eye sits in it. Its edge is lost in the dark. */
const HEAD = 5.4;
/** Skin round an eye: folds that run round it, and the shape of something that nobody sees the end of. */
const cheek = {
  vertexShader: eyeball.vertexShader,
  fragmentShader: `
    uniform vec3 shine;
    uniform vec3 glint;
    uniform float open;
    uniform float now;
    ${hashes}
    varying vec3 vAt;
    varying vec3 vOut;
    varying vec3 vOn;
    void main() {
      vec3 n = normalize(vOut);
      vec3 look = normalize(cameraPosition - vAt);
      vec2 q = normalize(vOn).xy * ${HEAD.toFixed(1)};
      float r = length(q * vec2(0.86, 1.1));
      float a = atan(q.y, q.x);
      // Lids that are drawn together when it shuts, and heavy folds further out.
      float rings = 0.5 + 0.5 * sin(r * 11.0 + 1.6 * soft(vec2(a * 3.0, r * 2.0)) + 0.6 * open);
      float folds = mix(rings, soft(q * 2.6 + 3.0), smoothstep(1.1, 2.6, r));
      float mottle = soft(q * 1.3 + vec2(0.0, now * 0.12));
      vec3 flesh = mix(vec3(0.13, 0.024, 0.022), vec3(0.4, 0.13, 0.1), folds * (0.5 + 0.5 * mottle));
      float facing = max(0.0, dot(n, look));
      vec3 seen = flesh * (shine * 0.8 + glint * 0.75 / (0.6 + 0.5 * r * r)) * smoothstep(0.1, 0.75, facing);
      gl_FragColor = vec4(seen, 1.0);
    }`,
};
/** Which way the row goes that it is put into. An eye does not come through her own eggs. */
const ROW = new Vector3(0.858, 0, 0.515);
const AWAY = new Vector3(-0.515, 0, 0.858);

/**
 * As much of her as ever comes near enough to be seen: arms on the glass, and once an eye. All the
 * rest is left to the dark, and to the ears.
 */
export class BrooderBody {
  readonly group = new Group();
  private readonly light = shared();
  private readonly arms: readonly Arm[];
  private readonly shapes = [sleeve(), rows(), specks()] as const;
  private readonly eyeLight = {
    ...{ shine: { value: new Vector3() }, glint: { value: new Vector3() } },
    ...{ open: { value: 0 }, now: this.light.now },
  };
  private readonly eye = new Mesh(
    new SphereGeometry(1, 40, 28),
    new ShaderMaterial({ uniforms: this.eyeLight, ...eyeball }),
  );
  private readonly face = new Mesh(
    new SphereGeometry(HEAD, 48, 32),
    new ShaderMaterial({ uniforms: this.eyeLight, ...cheek }),
  );
  private readonly way = new Vector3();
  private readonly over = new Vector3();
  private had: Brooder['mood'] = 'away';
  private touches = 0;
  private lid = 0;
  private blinks = 4;
  private near = 0;

  constructor() {
    this.arms = Array.from(
      { length: ARMS },
      (_, i) => new Arm(this.light, ...this.shapes, 0.05 * i),
    );
    this.group.name = 'brooder';
    this.eye.name = 'brooder-eye';
    this.face.name = 'brooder-face';
    this.eye.visible = this.face.visible = false;
    this.group.add(...this.arms.map(({ group }) => group), this.eye, this.face);
  }

  /**
   * `looks` is which way they look, in the frame of the ball. Returns how many suckers' worth of arm
   * have let go and taken hold again, for whoever makes that heard.
   */
  update(
    dt: number,
    now: number,
    { mood, press, side, touch }: Brooder,
    from: Vector3,
    looks: Vector3,
    lit: Lit,
    tall: number,
  ): number {
    const { arms, light, over, way } = this;
    light.dialsAt.value.copy(lit.dialsAt);
    light.dials.value = 1.7 * lit.dials;
    light.lampAt.value.copy(lit.lampAt);
    light.lamp.value.copy(lit.lamp);
    light.nest.value.copy(lit.nest);
    light.now.value = now % 500;
    light.tall.value = tall;
    const holds = mood === 'taking' || mood === 'keeping';
    const [first, second, third] = arms;
    if (!first || !second || !third) return 0;
    if (mood === 'feeling' && touch !== this.touches) {
      // From below or behind, and then right over their face.
      over.copy(looks).addScaledVector(way.set(0, 1, 0), 0.25 * sin(side * 3.1));
      first.lay(from, over, 0.45 * sin(side * 5.3), 2.6 + 0.5 * sin(side * 7.7));
      this.touches = touch;
    }
    if (holds && this.had !== mood && mood === 'taking') {
      for (const [i, arm] of [second, third].entries()) {
        const a = side + (i ? 2.2 : -2);
        way.set(cos(a), i ? -0.25 : 0.5, sin(a)).normalize();
        over.copy(looks).add(new Vector3(0, i ? 0.7 : -0.6, 0));
        arm.lay(way, over, i ? -0.5 : 0.4, 3 + 0.5 * i);
      }
    }
    if (mood === 'away') this.touches = 0;
    this.had = mood;
    let steps = 0;
    const feels = mood === 'feeling' || holds;
    if (first.update(dt, feels, press, holds)) steps++;
    for (const arm of [second, third]) if (arm.update(dt, holds, press, true)) steps++;
    this.stare(dt, mood === 'keeping', looks, lit);
    return steps;
  }

  /** One of the cups that are on the glass just now. */
  cup(out: Vector3): number {
    const on = this.arms.filter(({ group }) => group.visible);
    return on[Math.floor(Math.random() * on.length)]?.cup(out) ?? 0;
  }

  /** She has a look at it, from as near as she can get. Then she shuts it again. */
  private stare(dt: number, wants: boolean, looks: Vector3, lit: Lit): void {
    const { eye, eyeLight, face, over, way } = this;
    this.near += ((wants ? 1 : 0) - this.near) * (1 - exp(-(wants ? 0.5 : 1.2) * dt));
    eye.visible = face.visible = this.near > 0.03;
    if (!eye.visible) {
      this.lid = 0;
      return;
    }
    // A little to the side of where they look. It has all the time in the world to get there.
    if (this.lid < 0.1)
      over
        .copy(looks)
        .setY(looks.y * 0.4 + 0.08)
        .addScaledVector(ROW, -0.8 * looks.dot(ROW))
        .addScaledVector(AWAY, 0.06)
        .normalize();
    way.copy(over);
    const far = 2.75 + 9 * (1 - this.near) ** 1.5;
    eye.position.copy(way).multiplyScalar(far);
    eye.scale.setScalar(1.12);
    eye.updateWorldMatrix(true, false);
    eye.lookAt(
      eye
        .getWorldPosition(this.way)
        .multiplyScalar(2)
        .sub(eye.parent?.getWorldPosition(new Vector3()) ?? new Vector3()),
    );
    // The eye stands out of the side of her head by a third.
    face.position.copy(over).multiplyScalar(far + HEAD - 0.42);
    face.quaternion.copy(eye.quaternion);
    this.blinks -= dt;
    if (this.blinks < 0) this.blinks = 5 + 5 * Math.random();
    const wide = this.near > 0.55 && this.blinks > 0.35 ? 1 : 0;
    this.lid += (wide - this.lid) * (1 - exp(-(wide ? 1.7 : 9) * dt));
    eyeLight.open.value = this.lid;
    eyeLight.shine.value.copy(lit.nest).multiplyScalar(1.6);
    eyeLight.glint.value.copy(lit.lamp).multiplyScalar(0.55);
    eyeLight.glint.value.y += 0.05 * lit.dials;
    eyeLight.glint.value.x += 0.012 * lit.dials;
  }

  dispose(): void {
    for (const shape of this.shapes) shape.dispose();
    for (const { geometry, material } of [this.eye, this.face]) {
      geometry.dispose();
      material.dispose();
    }
    for (const { group } of this.arms)
      for (const child of group.children)
        if (child instanceof Mesh || child instanceof Points)
          (child.material as ShaderMaterial).dispose();
  }
}

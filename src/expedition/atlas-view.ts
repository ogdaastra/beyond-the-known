import {
  Color,
  CustomBlending,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  CylinderGeometry,
  Quaternion,
  ShaderMaterial,
  SkinnedMesh,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { GameServices, Handles } from '../contracts';
import { Atlas, EYE, FRAME, KNEELING, type Footfall, type Limb } from './atlas';
import {
  atlasOutfit,
  atlasParts,
  atlasPlaces,
  releaseAtlas,
  Rig,
  solidAtlas,
  Stance,
} from './atlas-model';
import { AtlasScreen, type AtlasReadings } from './atlas-screen';
import { fixture, footholds, handhold } from './handholds';
import { interiorMaterial } from './habitat-view';
import { leanPilot, PilotShape } from './pilot-figure';
import type { GroundKind } from './strider';

type Render = Pick<GameServices['render'], 'add' | 'remove'>;

const { ball: BALL, within: WITHIN, yoke: YOKE, pedal: PEDAL } = atlasPlaces;
/** The middle of the handle on a yoke, from its pivot, and the switches beside the screen. */
const GRASP = [0, 0.142, 0.005] as const;
/** How a boot lies on a treadle, with the toes up. In radians. */
const TREAD = 1.1;
const PANEL = [-0.2, EYE.y - 0.36, EYE.z - 0.62] as const;

/**
 * Legs and arms fold a long way up, and what of them would come through the wall of the cockpit
 * goes. Where no sun gets to, the suit still sees itself by its own lamps: the pair at the chin
 * falls on its knees and feet, and the light of the cockpit on the frame of the window.
 */
function selfLit(
  material: MeshStandardMaterial,
  glare: { value: number },
  dazzle: { value: number },
): MeshStandardMaterial {
  const spot = (at: readonly number[]) => `vec3(${at.map((x) => x.toFixed(3)).join()})`;
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms['glare'] = glare;
    shader.uniforms['dazzle'] = dazzle;
    shader.vertexShader = `varying vec3 vSuit;\nvarying vec3 vOut;\n${shader.vertexShader.replace(
      '#include <project_vertex>',
      'vSuit = transformed;\nvOut = objectNormal;\n#include <project_vertex>',
    )}`;
    shader.fragmentShader = `uniform float glare;\nuniform float dazzle;\nvarying vec3 vSuit;\nvarying vec3 vOut;\n${shader.fragmentShader
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if (distance(vSuit, ${spot(BALL)}) < ${(WITHIN + 0.035).toFixed(3)}) discard;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 own = vec3(0.0);
        if (glare > 0.0) {
          vec3 out_ = normalize(vOut);
          vec3 chin = ${spot([0, 2.62, -1.06])} - vSuit;
          float far = length(chin);
          chin /= far;
          float falls = smoothstep(0.25, 0.8, dot(chin, vec3(0.0, 0.93, 0.36))) * (0.3 + 0.7 * max(0.0, dot(chin, out_)));
          own = vec3(1.0, 0.9, 0.74) * falls * 0.62 / (1.0 + 0.22 * far * far);
          vec3 room = ${spot([0, 3.25, -1.15])} - vSuit;
          float near = dot(room, room);
          own += vec3(1.0, 0.72, 0.42) * 0.34 * (0.5 + 0.5 * dot(room, out_) / sqrt(near)) / (1.0 + 2.6 * near * near);
          vec3 tail = ${spot([0, 3.5, 1.86])} - vSuit;
          own += vec3(1.0, 0.45, 0.3) * 0.22 / (1.0 + 9.0 * dot(tail, tail));
          // Work lights under its shoulders and over the pack, for whoever stands next to it.
          vec3 pack = ${spot([0, 5.3, 2.7])} - vSuit;
          float high = dot(pack, pack);
          own += vec3(0.86, 0.95, 1.0) * 0.3 * max(0.0, 0.25 + 0.75 * dot(pack, out_) / sqrt(high)) / (1.0 + 0.16 * high);
          vec3 flank = vec3(sign(vSuit.x) * 3.3, 4.3, 0.6) - vSuit;
          float wide = dot(flank, flank);
          own += vec3(1.0, 0.93, 0.82) * 0.24 * max(0.0, 0.2 + 0.8 * dot(flank, out_) / sqrt(wide)) / (1.0 + 0.2 * wide);
          own *= glare;
          totalEmissiveRadiance += diffuseColor.rgb * own;
        }`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        // Its own hands are too near to its lamps for a lens that is open for the dark.
        vec3 lit = reflectedLight.directDiffuse + reflectedLight.directSpecular;
        float hot = dazzle * 3.6 * max(lit.r, max(lit.g, lit.b));
        reflectedLight.directDiffuse /= 1.0 + hot;
        reflectedLight.directSpecular /= 1.0 + hot;
        #ifdef SKY_KNOWN
          // Daylight is lost on the way down. Light that it brings along is not.
          skyLamp += own * 3.14159;
        #endif`,
      )}`;
  };
  material.customProgramCacheKey = () => 'atlas-hull';
  return material;
}

/** A window right behind its own lamps. They would light it up like a curtain. */
function clearPane(material: MeshStandardMaterial, dazzle: { value: number }) {
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms['dazzle'] = dazzle;
    shader.fragmentShader = `uniform float dazzle;\n${shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      reflectedLight.directDiffuse *= 1.0 - dazzle;
      reflectedLight.directSpecular *= 1.0 - dazzle;
      #ifdef SKY_KNOWN
        skyLamp *= 1.0 - dazzle;
      #endif`,
    )}`;
  };
  material.customProgramCacheKey = () => 'atlas-glass';
  return material;
}

/** Materials shared by every suit. */
export class AtlasPaint {
  readonly hull = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.06,
  });
  readonly glass = new MeshStandardMaterial({
    color: 0xbfe9ee,
    transparent: true,
    opacity: 0.14,
    roughness: 0.08,
    metalness: 0.1,
    side: DoubleSide,
    depthWrite: false,
  });
  readonly lit = new MeshBasicMaterial({ vertexColors: true, fog: false });
  readonly dark = new MeshBasicMaterial({ vertexColors: true, color: 0x2b3336 });
  readonly blank = new MeshBasicMaterial({ color: 0x041217 });
  /** Whoever sits in it, seen from outside. They are not cut away like the hull is. */
  readonly cloth = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  /** Fog is left out of the cockpit itself, and comes in again further off. */
  readonly clearance = { value: 6 };
  readonly screen = new AtlasScreen();
  readonly dash = new MeshBasicMaterial({ map: this.screen.texture, toneMapped: false });
  readonly pilot: PilotShape;
  constructor(wears?: () => string | undefined) {
    this.pilot = new PilotShape(
      {
        right: [YOKE[0], YOKE[1] + 0.15 - EYE.y, YOKE[2] - EYE.z],
        foot: [PEDAL[0], PEDAL[1] + 0.02 - EYE.y, PEDAL[2] + 0.05 - EYE.z],
      },
      wears,
    );
  }
  dispose(): void {
    const { hull, glass, lit, dark, blank, cloth, dash } = this;
    for (const material of [hull, glass, lit, dark, blank, cloth, dash]) material.dispose();
    this.screen.dispose();
    this.pilot.dispose();
  }
}

/** What one suit looks like at the moment. */
export interface AtlasFrame {
  /** Its limbs, its mode, its load and its footfalls are read from here. */
  readonly suit: Atlas;
  /** How far this picture lies between the last step and this one, from 0 to 1. */
  readonly alpha?: number;
  /** The cell has charge. */
  readonly live: boolean;
  readonly lights: boolean;
  /** 0 is shut and 1 is wide open. */
  readonly canopy: number;
  readonly driven: boolean;
  /** The camera is the pilot's eye. When it is not, whoever drives it can be seen in the seat. */
  readonly inside: boolean;
  readonly daylight: number;
  /** Metres from the eye. */
  readonly far: number;
  readonly still: boolean;
  /** Each from -1 to 1, as the pilot asks for it. */
  readonly forward: number;
  readonly right: number;
  /** 0 to 1: how hard the jets burn, and how hard the cutter works. */
  readonly jets: number;
  readonly working: number;
  /** The claw has something in it, and stays shut on the way. */
  readonly holding?: boolean;
  /** Where the pilot looks, in the world. The lamps go there. Without it they look ahead. */
  readonly yaw?: number;
  readonly pitch?: number;
  readonly readings: AtlasReadings | null;
}

const NIGHT = new Color(0.07, 0.085, 0.12);
const DAY = new Color(0.72, 0.74, 0.76);
const WARM = new Color(1, 0.97, 0.92);
const CLEAR = new Color(1, 1, 1);
const BLUE = new Color(0.42, 0.82, 0.95);
const EMBER = new Color(0.36, 0.13, 0.1);
/** Metres at which nobody can see what is behind the window. */
const INSIDE = 60;
/** Metres of water that a foot still throws up. Deeper than that there is only silt. */
const SHALLOW = 2.4;
/** Turns of the crown in a second when it cuts, in radians, and seconds to get there. */
const SPIN = 34;
const [UPWARD, ACROSS, BACK] = [new Vector3(0, 1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, 1)];

const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x));
const mix = (from: number, to: number, t: number) => from + (to - from) * t;
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const smooth = (x: number, from = 0, to = 1) => {
  const t = clamp((x - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const chance = (wide: number) => (Math.random() - 0.5) * 2 * wide;

const [a, b, c, d] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [q, r] = [new Quaternion(), new Quaternion()];
const [m, n] = [new Matrix4(), new Matrix4()];

/** Something with weight on a joint that gives: it comes late, goes too far, and settles. */
class Wobble {
  value = 0;
  speed = 0;
  constructor(
    private readonly rate: number,
    private readonly damping: number,
  ) {}
  /** `shove` is what pushes it off its goal, in radians a second each second. */
  step(goal: number, dt: number, shove = 0): number {
    const parts = Math.max(1, Math.ceil((dt * this.rate) / 0.5));
    const part = dt / parts;
    for (let i = 0; i < parts; i++) {
      const pull = (goal - this.value) * this.rate ** 2 - 2 * this.damping * this.rate * this.speed;
      this.speed += (pull + shove) * part;
      this.value += this.speed * part;
    }
    return this.value;
  }
  rest(value: number): number {
    this.value = value;
    this.speed = 0;
    return value;
  }
}

// ------------------------------------------------------------------- What it throws up and lets out

const COUNT = 640;
/** What a puff is made of. The card works each of them out in its own way. */
const DUST = 0;
const CLOD = 1;
/** Water, which is a stone that shines and is drawn out as it flies. */
const DROP = 1.25;
const SPARK = 2;
const BUBBLE = 3;

/** What a foot throws up from each kind of ground: how much of it, and how long it hangs. */
const thrown: Readonly<Record<GroundKind, readonly [tint: number, much: number, life: number]>> = {
  rock: [0x9a948c, 0.35, 1.3],
  cave: [0x7f7b78, 0.35, 1.3],
  cut: [0x8d7f7c, 0.1, 1.1],
  salt: [0xe9e4da, 0.8, 2],
  soil: [0xb0916f, 0.85, 2.1],
  gravel: [0xa99f8c, 0.75, 1.8],
  moss: [0x8f9070, 0.5, 1.5],
  sand: [0xd9c39a, 1.15, 2.4],
  ash: [0x77737a, 1.3, 3],
  mud: [0x4d4336, 0.4, 1],
};

/** Dust, silt, pebbles, sparks, bubbles and steam in one draw, worked out on the card. */
class Commotion {
  private readonly lists: Readonly<
    Record<'born' | 'moving' | 'tint' | 'made', InstancedBufferAttribute>
  >;
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly uniforms = {
    now: { value: 0 },
    light: { value: new Color(1, 1, 1) },
    /** Where its lamps are and look, and how strong they are. Silt shows in their beam. */
    lamp: { value: new Vector3() },
    beam: { value: new Vector3(0, 0, -1) },
    glare: { value: 0 },
  };
  private readonly colour = new Color();
  private next = 0;
  private until = 0;

  constructor() {
    const plane = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute('position', plane.getAttribute('position'));
    const list = (value = 0) =>
      new InstancedBufferAttribute(new Float32Array(COUNT * 4).fill(value), 4);
    this.lists = { born: list(-99), moving: list(), tint: list(), made: list() };
    for (const [name, attribute] of Object.entries(this.lists))
      geometry.setAttribute(name, attribute);
    geometry.instanceCount = COUNT;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: this.uniforms,
        userData: { inSea: true },
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        vertexShader: `
          attribute vec4 born;   // Where, and when.
          attribute vec4 moving; // Which way, and for how long.
          attribute vec4 tint;
          attribute vec4 made;   // Of what, how wide at first and at last, and how fast it falls.
          uniform float now, glare;
          uniform vec3 light, lamp, beam;
          varying vec2 vAt;
          varying vec4 vTint;
          varying vec3 vMade;
          varying float vSeed;
          varying vec3 vWhere;
          void main() {
            float s = now - born.w;
            float t = s / max(0.01, moving.w);
            float kind = made.x;
            float soft = 1.0 - step(0.5, kind);
            float drop = step(0.5, kind) * step(kind, 2.5);
            float bubble = step(2.5, kind);
            vAt = position.xy * 2.0;
            vSeed = fract(born.x * 7.31 + born.z * 3.17 + born.w);
            // Dust is stopped by the air at once. Stones and sparks go on, and come down.
            float drag = mix(mix(2.6, 1.3, bubble), 0.5, drop);
            vec3 at = born.xyz + moving.xyz * (1.0 - exp(-drag * s)) / drag;
            at.y -= 0.5 * made.w * s * s * drop - soft * (-made.w) * s;
            at.y += bubble * (1.4 + 0.8 * vSeed) * s;
            at.xz += bubble * 0.06 * vec2(sin(s * 9.0 + vSeed * 40.0), cos(s * 7.0 + vSeed * 30.0));
            vWhere = at;
            float size = mix(made.y, made.z, soft * sqrt(clamp(t, 0.0, 1.0)) + bubble * t);
            vec4 view = viewMatrix * vec4(at, 1.0);
            float shows = mix(smoothstep(0.0, 0.1, t) * (1.0 - t) * (1.0 - t), 1.0 - smoothstep(0.75, 1.0, t), 1.0 - soft);
            // Nobody wants a face full of it.
            shows *= mix(1.0, smoothstep(0.9, 3.6, -view.z), soft);
            vec3 to = at - lamp;
            float far = length(to);
            float lit = glare * smoothstep(0.86, 0.97, dot(to / max(0.01, far), beam)) / (1.0 + 0.03 * far * far);
            float spark = step(1.5, kind) * step(kind, 2.5);
            vTint = vec4(tint.rgb * mix(light + lit * vec3(1.0, 0.94, 0.8), vec3(1.0), spark), tint.a * shows);
            float streak = max(spark, step(1.2, kind) * step(kind, 1.5));
            vMade = vec3(kind, spark, t);
            // A spark is drawn out along the way it flies.
            vec3 way = (viewMatrix * vec4(moving.xyz - vec3(0.0, made.w * s, 0.0), 0.0)).xyz;
            vec2 along = normalize(way.xy + vec2(0.0001, 0.0));
            vec2 flat_ = position.xy * size;
            vec2 long_ = (along * position.y * (1.0 + mix(0.22, 1.1, spark) * length(way.xy)) + vec2(along.y, -along.x) * position.x) * size;
            view.xy += mix(flat_, long_, streak);
            gl_Position = t < 0.0 || t > 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
          }`,
        fragmentShader: `
          #include <sea_from_above>
          varying vec2 vAt;
          varying vec4 vTint;
          varying vec3 vMade;
          varying float vSeed;
          varying vec3 vWhere;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
          float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          void main() {
            float far = length(vAt);
            float a = vTint.a;
            vec3 colour = vTint.rgb;
            if (vMade.x < 0.5) {
              // It billows: thick in some places and thin in others, and lit from above.
              vec2 own = vec2(vSeed * 37.0, vSeed * 91.0);
              float thick = 0.62 * noise(vAt * 1.7 + own) + 0.38 * noise(vAt * 4.4 + own * 1.7);
              a *= (1.0 - smoothstep(0.1, 1.0, far)) * smoothstep(0.12, 0.72, thick + 0.4 * (1.0 - far));
              colour *= 0.92 + 0.34 * vAt.y + 0.9 * (thick - 0.5);
            } else if (vMade.x > 1.2 && vMade.x < 1.5) {
              a *= 1.0 - smoothstep(0.35, 1.0, far);
              colour *= 0.85 + 0.4 * vAt.y;
            } else if (vMade.x < 1.5) {
              // A stone is not round.
              float round_ = atan(vAt.y, vAt.x);
              float edge = 0.78 + 0.1 * sin(round_ * 2.0 + vSeed * 20.0) + 0.08 * sin(round_ * 5.0 + vSeed * 50.0);
              a *= 1.0 - smoothstep(edge - 0.1, edge, far);
              colour *= 0.8 + 0.5 * vAt.y;
            } else if (vMade.x < 2.5) {
              a *= 1.0 - smoothstep(0.2, 1.0, far);
              colour *= mix(3.0, 1.0, vMade.z);
            } else {
              float ring = smoothstep(0.55, 0.85, far) * (1.0 - smoothstep(0.9, 1.0, far));
              float shine = 1.0 - smoothstep(0.0, 0.3, length(vAt - vec2(-0.35, 0.4)));
              a *= clamp(ring * 0.8 + shine + 0.1 * (1.0 - step(1.0, far)), 0.0, 1.0);
              colour *= 1.0 + shine;
            }
            if (a < 0.004) discard;
            gl_FragColor = vec4(colour, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            vec4 sunk = seaSunk(gl_FragColor.rgb, vWhere);
            gl_FragColor.rgb = sunk.rgb;
            a *= sunk.a;
            // Light of its own is added to what is behind it. Everything else covers it.
            gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vMade.y));
          }`,
      }),
    );
    this.mesh.name = 'atlas-commotion';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** One piece of something: where, how fast it goes, for how long, how wide, and how it falls. */
  puff(
    kind: number,
    at: Vector3,
    way: Vector3,
    life: number,
    [first, last]: readonly [number, number],
    tint: number,
    show: number,
    falls = 0,
  ): void {
    const { born, moving, tint: tints, made } = this.lists;
    const i = this.next;
    this.next = (i + 1) % COUNT;
    const now = this.uniforms.now.value;
    born.setXYZW(i, at.x, at.y, at.z, now);
    moving.setXYZW(i, way.x, way.y, way.z, life);
    this.colour.set(tint).multiplyScalar(0.86 + Math.random() * 0.28);
    tints.setXYZW(i, this.colour.r, this.colour.g, this.colour.b, show);
    made.setXYZW(i, kind, first, last, falls);
    for (const list of Object.values(this.lists)) list.needsUpdate = true;
    this.until = Math.max(this.until, now + life);
  }
  update(dt: number, daylight: number, wet: boolean): void {
    const { now, light } = this.uniforms;
    now.value += dt;
    // Water takes the red out of whatever light there is.
    light.value.copy(wet ? BLUE : CLEAR).multiplyScalar(0.06 + 0.94 * daylight);
    this.mesh.visible = now.value < this.until;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** The fire under both nacelles, or under water the white of what they push away. */
class Burners {
  readonly mesh: InstancedMesh<BufferGeometry, ShaderMaterial>;
  readonly uniforms = { now: { value: 0 }, power: { value: 0 }, wet: { value: 0 } };
  constructor() {
    const cone = new CylinderGeometry(1, 0.55, 1, 18, 6, true).translate(0, -0.5, 0);
    this.mesh = new InstancedMesh(
      cone,
      new ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        side: DoubleSide,
        vertexShader: `
          uniform float now, power;
          varying float vDown;
          varying float vRound;
          varying float vFacing;
          void main() {
            vDown = -position.y;
            vRound = atan(position.z, position.x);
            float flicker = 0.86 + 0.14 * sin(now * 71.0 + float(gl_InstanceID) * 2.0) * sin(now * 43.0);
            float wide = mix(0.19, 0.07, vDown * vDown) * (0.75 + 0.45 * power);
            vec3 at = vec3(position.x * wide, position.y * (0.45 + 1.75 * power) * flicker, position.z * wide);
            at.x += 0.03 * vDown * sin(now * 31.0 + vDown * 9.0);
            vec4 view = modelViewMatrix * instanceMatrix * vec4(at, 1.0);
            vec3 out_ = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * vec3(position.x, 0.0, position.z));
            vFacing = abs(dot(out_, normalize(view.xyz)));
            gl_Position = projectionMatrix * view;
          }`,
        fragmentShader: `
          uniform float now, power, wet;
          varying float vDown;
          varying float vRound;
          varying float vFacing;
          void main() {
            float rush = 0.7 + 0.3 * sin(vDown * 26.0 - now * 60.0 + sin(vRound * 3.0 + now * 9.0) * 1.4);
            float a = power * vFacing * vFacing * pow(1.0 - vDown, 1.3) * rush;
            vec3 fire = mix(vec3(0.16, 0.42, 1.9), vec3(1.9, 0.42, 0.04), smoothstep(0.05, 0.42, vDown));
            // Where it is thickest it is nearly white, and beats like any jet.
            fire += vec3(1.1, 0.7, 0.3) * pow(vFacing, 5.0) * (1.0 - vDown) * (0.5 + 0.5 * sin(vDown * 40.0 - 1.0));
            vec3 wash = vec3(0.45, 0.75, 0.8);
            a = clamp(a * mix(2.3, 0.7, wet), 0.0, 1.0);
            gl_FragColor = vec4(mix(fire, wash, wet), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            gl_FragColor = vec4(gl_FragColor.rgb * a, a * 0.72);
          }`,
      }),
      2,
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

// ------------------------------------------------------------------------------------- The suit

/** How far each joint of a finger is shut, for what the hand is doing. */
const curls: Readonly<
  Record<'easy' | 'fist' | 'open' | 'hook' | 'grab' | 'wide', readonly [number, number, number]>
> = {
  easy: [0.12, 0.5, 0.45],
  fist: [0.95, 1.35, 1],
  open: [-0.42, 0.18, 0.12],
  hook: [0.3, 0.95, 0.75],
  grab: [0.42, 0.72, 0.55],
  wide: [-0.2, 0.32, 0.26],
};

/** What a view remembers about one limb from one picture to the next. */
interface Trace {
  down: boolean;
  readonly turn: Quaternion;
  readonly tread: Quaternion;
  readonly wrist: Vector3;
  readonly pole: Vector3;
  fresh: boolean;
}
const trace = (): Trace => ({
  down: true,
  turn: new Quaternion(),
  tread: new Quaternion(),
  wrist: new Vector3(),
  pole: new Vector3(),
  fresh: true,
});

/** One Atlas in the world, inside and out. */
export class AtlasView {
  readonly root = new Group();
  private readonly rig = new Rig();
  private readonly now = new Stance();
  private readonly room = new Group();
  private readonly cabin: MeshBasicMaterial;
  private readonly plates: MeshStandardMaterial;
  private readonly pane: MeshStandardMaterial;
  /** How bright its own lamps are on its own paint. */
  private readonly glare = { value: 0 };
  /** How far everybody's eyes are open for the dark that those lamps shine into. */
  private readonly dazzle = { value: 0 };
  private readonly hull: SkinnedMesh;
  private readonly glow: SkinnedMesh;
  private readonly lamps: SkinnedMesh;
  private readonly screen: Mesh;
  private readonly pilot: Mesh;
  /** The bones of the two yokes, for whatever has to go along with them. */
  private readonly yokes: readonly [Object3D, Object3D];
  private readonly triggers: [number, number] = [0, 0];
  /** What the pilot has hold of. */
  readonly handles: Handles;
  private readonly stuff = new Commotion();
  private readonly burners = new Burners();
  private twin = 1;

  private readonly legs = [trace(), trace()] as const;
  private readonly hands = [trace(), trace()] as const;
  private lastFall: Footfall | null = null;
  private kind: GroundKind = 'rock';
  /** Metres of water over the foot that came down last. */
  private water = 0;
  private time = Math.random() * 40;
  private primed = false;

  /** Plates that hang loose, and what they hear from below. */
  private readonly shells = [new Wobble(15, 0.16), new Wobble(16, 0.16)] as const;
  private readonly skirts = [new Wobble(13, 0.18), new Wobble(12.4, 0.18)] as const;
  private readonly rod = [new Wobble(11, 0.07), new Wobble(11, 0.07)] as const;
  private readonly load = [new Wobble(12, 0.14), new Wobble(14, 0.16)] as const;
  private readonly whale = [new Wobble(7, 0.08), new Wobble(7, 0.08)] as const;
  private readonly swivels = [0, 1, 2, 3].map(() => new Wobble(8.5, 0.5));
  private readonly looks = [new Wobble(9, 0.62), new Wobble(9, 0.62)] as const;
  private readonly sticks = [new Wobble(16, 0.6), new Wobble(16, 0.6)] as const;
  private readonly treads = [new Wobble(20, 0.6), new Wobble(20, 0.6)] as const;
  private readonly splay = [new Wobble(17, 0.3), new Wobble(17, 0.3)] as const;
  private readonly petals = new Wobble(13, 0.45);
  private readonly flaps = new Wobble(15, 0.35);
  private readonly guards = new Wobble(10, 0.42);
  private readonly shake = new Wobble(26, 0.2);
  private readonly speed = new Vector3();
  private readonly felt = new Vector3();
  private readonly plumb = new Vector3(0, -1, 0);
  private readonly inverse = new Quaternion();
  private turned = 0;
  private turning = 0;
  private spinning = 0;
  private fanning = 0;
  private heat = 0;
  private venting = 0;
  private jet = 0;
  private raised = 0;
  private quiet = 0;
  private readonly owed = { jets: 0, work: 0, steam: 0 };

  constructor(
    private readonly render: Render,
    private readonly paint: AtlasPaint,
  ) {
    const parts = atlasParts();
    const { root, room, rig } = this;
    root.name = 'atlas';
    this.cabin = interiorMaterial(paint.clearance);
    this.plates = selfLit(paint.hull.clone(), this.glare, this.dazzle);
    const skinned = (shape: BufferGeometry, material: Material, into: Group = root) => {
      const mesh = new SkinnedMesh(shape, material);
      // Its bones are laid out in its own frame, and it goes where the root goes.
      mesh.bindMode = 'detached';
      mesh.bind(rig.skeleton, new Matrix4());
      mesh.boundingSphere = new Sphere(new Vector3(0, 2.4, 0), 4.6);
      into.add(mesh);
      return mesh;
    };
    const outfit = atlasOutfit(() => false);
    this.hull = skinned(outfit.hull, this.plates);
    this.glow = skinned(outfit.glow, paint.dark);
    this.pane = clearPane(paint.glass.clone(), this.dazzle);
    skinned(parts.glass, this.pane).renderOrder = 2;
    skinned(parts.cabin.geometry, this.cabin, room);
    this.lamps = skinned(parts.cabinGlow.geometry, paint.dark, room);
    this.screen = new Mesh(parts.screen, paint.blank);
    room.add(this.screen);
    this.pilot = new Mesh(parts.screen, paint.cloth);
    this.pilot.visible = false;
    room.add(this.pilot);
    this.yokes = [
      fixture(room, [-YOKE[0], YOKE[1], YOKE[2]]),
      fixture(room, [YOKE[0], YOKE[1], YOKE[2]]),
    ];
    this.handles = {
      seat: fixture(room, EYE.toArray()),
      grips: [handhold(this.yokes[0], -1, GRASP), handhold(this.yokes[1], 1, GRASP)],
      soles: footholds(room, [PEDAL[0], PEDAL[1], PEDAL[2] + 0.02], TREAD),
      triggers: this.triggers,
      panel: fixture(room, PANEL),
    };
    root.add(room, this.burners.mesh);
    rig.pose(this.now);
    render.add(root, 'world');
    render.add(this.stuff.mesh, 'effects');
  }

  /** Modules that change what it wears. */
  fit(modules: { count(item: string): number }): void {
    const has = (item: string) => modules.count(item) > 0;
    const { hull, glow } = atlasOutfit(has);
    this.hull.geometry = hull;
    this.glow.geometry = glow;
    this.twin = has('itm_twin_jets') ? 1.22 : 1;
  }

  pose(position: Vector3, turn: Quaternion): void {
    this.root.position.copy(position);
    this.root.quaternion.copy(turn);
  }

  /** Where the light comes from and where it goes, in the world. Between both lamps. */
  beam(from: Vector3, way: Vector3): void {
    const [left, right] = [this.rig.matrix('lampL'), this.rig.matrix('lampR')];
    from.setFromMatrixPosition(left).add(a.setFromMatrixPosition(right)).multiplyScalar(0.5);
    way
      .set(0, 0, -1)
      .transformDirection(left)
      .add(a.set(0, 0, -1).transformDirection(right));
    from.applyQuaternion(this.root.quaternion).add(this.root.position);
    way.applyQuaternion(this.root.quaternion).normalize();
  }
  /** The end of the cutter, in the world. */
  tip(into: Vector3): Vector3 {
    into.set(0, -0.42, 0).applyMatrix4(this.rig.matrix('crown'));
    return into.applyQuaternion(this.root.quaternion).add(this.root.position);
  }

  update(dt: number, frame: AtlasFrame): void {
    const { suit } = frame;
    const step = Math.min(dt, 0.1);
    this.time = (this.time + step) % 3600;
    this.inverse.copy(this.root.quaternion).invert();
    this.feel(step, frame);
    this.hear(suit, frame);
    this.stand(step, frame);
    this.handle(step, frame);
    this.dress(step, frame);
    this.sit(step, frame);
    this.rig.pose(this.now);
    this.burn(step, frame);
    this.toil(step, frame);
    this.beam(this.stuff.uniforms.lamp.value, this.stuff.uniforms.beam.value);
    const shines = frame.live && frame.lights;
    this.glare.value = shines ? 1 : 0;
    this.dazzle.value = shines ? (suit.depth > 1 ? 1 : 1 - frame.daylight) : 0;
    this.stuff.uniforms.glare.value = shines ? 1.1 : 0;
    this.stuff.update(step, frame.daylight, suit.depth > 0);
    this.show(frame);
    this.primed = true;
  }

  // ------------------------------------------------------------------------------ What it feels

  /** How it is thrown about, in its own frame, and which way down seems to be. */
  private feel(dt: number, { suit, still }: AtlasFrame): void {
    const { speed, felt, plumb, inverse } = this;
    if (dt <= 0) return;
    const jolt = a.copy(suit.velocity).sub(speed).divideScalar(dt).clampLength(0, 40);
    speed.copy(suit.velocity);
    if (!this.primed) {
      jolt.setScalar(0);
      this.turned = suit.heading;
    }
    jolt.applyQuaternion(inverse);
    felt.lerp(jolt, ease(24, dt));
    const down = b.set(0, -11, 0).applyQuaternion(inverse).addScaledVector(felt, -0.8);
    plumb.lerp(down.divideScalar(11), ease(20, dt));
    const round = Math.atan2(
      Math.sin(suit.heading - this.turned),
      Math.cos(suit.heading - this.turned),
    );
    this.turning += (clamp(round / dt, -3, 3) - this.turning) * ease(9, dt);
    this.turned = suit.heading;
    if (still) felt.setScalar(0);
  }

  /** Every foot and hand that comes down is heard by the plates above it, and leaves the ground worse. */
  private hear(suit: Atlas, { still }: AtlasFrame): void {
    let fresh = false;
    let past = suit.footfalls.indexOf(this.lastFall as Footfall) + 1;
    for (; past < suit.footfalls.length; past++) {
      const fall = suit.footfalls[past];
      if (!fall) continue;
      this.lastFall = fall;
      this.kind = fall.kind;
      fresh = true;
      const [x, , z] = a
        .fromArray(fall.at)
        .sub(this.root.position)
        .applyQuaternion(this.inverse)
        .toArray();
      this.water = fall.water;
      this.stomp(b.fromArray(fall.at), fall.weight, fall.kind);
      if (!still) this.jar(x, z, fall.weight);
    }
    for (const [i, limb] of [...suit.legs, ...suit.arms].entries()) {
      const mark = i < 2 ? this.legs[i] : this.hands[i - 2];
      if (!mark) continue;
      if (limb.down && !mark.down && !mark.fresh) {
        // Pictures can be fewer than steps, and then a footfall has gone by unseen.
        if (i < 2 && !fresh) this.stomp(limb.at, 0.9, this.kind);
        if (i > 1) {
          this.crumble(limb, suit.depth > 0);
          if (!still) this.shells[i - 2]?.step(0, 0.001, 700);
        }
      }
      // A foot that leaves in a hurry flicks something up behind it.
      if (i < 2 && !limb.down && mark.down && Math.abs(suit.pace) > 2) this.flick(limb, suit);
      mark.down = limb.down;
      mark.fresh = false;
    }
  }
  /** A blow from below, at a place under the suit. */
  private jar(x: number, z: number, weight: number): void {
    const side = Math.sign(x) || 1;
    const hit = Math.min(2.6, weight);
    for (const [i, end] of [-1, 1].entries()) {
      const near = end === side ? 1 : 0.55;
      const [shell, skirt, toes] = [this.shells[i], this.skirts[i], this.splay[i]];
      if (shell) shell.speed += 1.15 * hit * near;
      if (skirt) skirt.speed += 1.5 * hit * near;
      if (toes && end === side) toes.speed += 3.2 * hit;
    }
    this.rod[0].speed += chance(0.35) * hit - 0.32 * hit * Math.sign(z || 1);
    this.rod[1].speed += -side * 0.4 * hit;
    this.load[0].speed += 0.9 * hit;
    this.load[1].speed += side * 0.45 * hit;
    this.shake.speed += 1.4 * hit;
    this.flaps.speed += 0.8 * hit;
    this.whale[0].speed += 0.5 * hit;
    this.whale[1].speed += side * 0.35 * hit;
  }

  // ------------------------------------------------------------------------------------- Limbs

  /** Out of the world, and into the suit's own frame. */
  private own(at: Vector3): Vector3 {
    return at.sub(this.root.position).applyQuaternion(this.inverse);
  }

  private stand(dt: number, { suit, alpha = 1, still }: AtlasFrame): void {
    const { now, inverse, time } = this;
    // The hips are bolted to the body in the waist, and only turn there.
    now.pelvis.copy(suit.turn).invert().multiply(suit.pelvis);
    if (!still && suit.mode === 'stand') {
      const shift = Math.sin(time * 0.9) * 0.012;
      now.pelvis.multiply(q.setFromAxisAngle(BACK, shift));
    }
    for (const [i, leg] of now.legs.entries()) {
      const limb = suit.legs[i];
      const mark = this.legs[i];
      if (!limb || !mark) continue;
      suit.ankle(limb, leg.ankle).sub(limb.at);
      leg.ankle.add(b.lerpVectors(limb.was, limb.at, alpha));
      this.own(leg.ankle);
      // The way the toes point, laid on the ground.
      const { normal, yaw, pitch } = limb;
      const ahead = a.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      ahead.addScaledVector(normal, -ahead.dot(normal)).normalize();
      const right = b.crossVectors(ahead, normal);
      m.makeBasis(right, normal, ahead.negate());
      const flat = q.setFromRotationMatrix(m).premultiply(inverse);
      const quick = mark.fresh ? 1 : limb.down ? ease(60, dt) : ease(34, dt);
      mark.tread.slerp(flat, quick);
      leg.sole.copy(mark.tread).multiply(r.setFromAxisAngle(ACROSS, -pitch));
      // Toes stay on the ground while the heel comes up, and hang from the foot in the air.
      leg.tread
        .copy(mark.tread)
        .slerp(leg.sole, pitch < 0 ? 1 : limb.down ? 0 : 0.35 + 0.65 * limb.lift);
      const give = this.splay[i]?.step(0, dt) ?? 0;
      for (const [k, bend] of limb.toes.entries()) {
        const curl = limb.down
          ? bend + give * (k === 1 ? 0.5 : 1)
          : mix(bend, -0.24 - 0.1 * k, limb.lift);
        const old = leg.toes[k] ?? 0;
        leg.toes[k] = old + (clamp(curl, -0.5, 0.6) - old) * ease(limb.down ? 30 : 10, dt);
      }
      const shove = still ? 0 : -this.felt.y * 0.35 + this.felt.x * leg.side * 0.4;
      leg.skirt = 0.08 + clamp(this.skirts[i]?.step(0, dt, shove) ?? 0, -0.12, 0.35);
    }
  }

  private handle(dt: number, frame: AtlasFrame): void {
    const { suit, alpha = 1, still, inside, working } = frame;
    const { now, time, inverse } = this;
    const moves = suit.mode !== 'kneel' && suit.mode !== 'climb' && suit.mode !== 'haul';
    this.raised += ((inside && moves ? 1 : 0) - this.raised) * ease(3.5, dt);
    for (const [i, arm] of now.arms.entries()) {
      const limb = suit.arms[i];
      const mark = this.hands[i];
      if (!limb || !mark) continue;
      const { side } = arm;
      const { task } = limb;
      const along = a.copy(limb.along).applyQuaternion(inverse);
      const end = this.own(b.lerpVectors(limb.was, limb.at, alpha));
      const wrist = c.copy(end).addScaledVector(along, -FRAME.hand);
      if (task === 'hang' && !still) {
        // Oil moves in the rams even while it only stands there.
        wrist.y += 0.014 * Math.sin(time * 1.3 + side);
        wrist.z += 0.018 * Math.sin(time * 0.8 + side * 1.4);
      }
      if (task === 'hang' && this.raised > 0.001) {
        // From the seat both hands are carried higher, so that the pilot has them in sight.
        const spread = suit.mode === 'sink' || suit.mode === 'float' || suit.mode === 'air' ? 1 : 0;
        const swing = clamp(wrist.z + 0.45, -0.9, 0.9);
        d.set(
          side * (1.27 + 0.3 * spread),
          3.02 + 0.12 * spread - 0.1 * Math.abs(swing) + 0.03 * Math.sin(time * 1.1 + side),
          -1.2 + 0.42 * swing,
        );
        wrist.lerp(d, this.raised);
        d.set(side * (-0.12 + 0.35 * spread), -0.14 + 0.12 * swing, -1).normalize();
        along.lerp(d, this.raised).normalize();
      }
      // A hand is held square to the body, whichever way it points.
      const up = d.copy(along).negate();
      const across = b.copy(ACROSS).addScaledVector(up, -up.x).normalize();
      m.makeBasis(across, up, wristBack.crossVectors(across, up));
      const turn = q.setFromRotationMatrix(m);
      if (side < 0) turn.multiply(r.setFromAxisAngle(UPWARD, task === 'hang' ? 0.55 : 0));
      const quick = mark.fresh ? 1 : ease(task === 'hang' ? 16 : 30, dt);
      mark.turn.slerp(turn, quick);
      arm.hand.copy(mark.turn);
      arm.wrist.copy(wrist);
      // The drill pushes back.
      if (side > 0 && working > 0.05 && !still) {
        const bite = working * (0.4 + 0.6 * limb.press);
        arm.wrist.x += 0.012 * bite * Math.sin(time * 91);
        arm.wrist.y += 0.014 * bite * Math.sin(time * 77 + 1);
        arm.wrist.addScaledVector(along, -0.02 * bite * (0.5 + 0.5 * Math.sin(time * 23)));
      }
      const pole =
        task === 'hold' || task === 'reach'
          ? d.set(side * 0.95, -0.75, 0.35)
          : task === 'work' || task === 'grasp'
            ? d.set(side * 0.75, -0.8, 0.45)
            : task === 'brace'
              ? d.set(side * 0.85, 0.1, 0.8)
              : d.set(side * mix(0.5, 0.62, this.raised), mix(-0.2, -0.75, this.raised), 1);
      if (mark.fresh || mark.pole.lengthSq() === 0) mark.pole.copy(pole);
      arm.elbow.copy(mark.pole.lerp(pole, ease(7, dt)));
      const shove = still ? 0 : -this.felt.y * 0.32 + this.felt.x * side * 0.3;
      const shell = this.shells[i]?.step(0, dt, shove) ?? 0;
      arm.shell = clamp(shell, -0.05, 0.4) + (still ? 0 : 0.01 * Math.sin(time * 1.3 + side));
    }
    this.fingers(dt, suit.arms[0], still, frame.holding);

    const cuts = working > 0.02;
    const busy = cuts || suit.arms[1].task === 'work';
    now.guards = clamp(this.guards.step(busy ? 0.92 : 0.12, dt), 0.03, 1.15);
    // A heavy crown: it takes its time to come up, and longer to stop.
    const goal = cuts ? SPIN * (0.45 + 0.55 * working) : 0;
    this.spinning += (goal - this.spinning) * ease(goal > this.spinning ? 2.3 : 0.9, dt);
    if (this.spinning < 0.02) this.spinning = 0;
    now.spin = (now.spin + this.spinning * dt) % (Math.PI * 2);
  }

  /** The fingers shut one after another, never all at once. */
  private fingers(dt: number, hand: Limb, still: boolean, holding = false): void {
    const { time } = this;
    const { task, press, lift, down } = hand;
    const shape =
      task === 'grasp'
        ? press > 0.45 || holding
          ? curls.grab
          : curls.open
        : task === 'hold'
          ? curls.hook
          : task === 'reach'
            ? lift > 0.4
              ? curls.open
              : curls.hook
            : task === 'brace'
              ? curls.fist
              : down
                ? curls.hook
                : curls.easy;
    // Now and then it flexes, as if to see that all three still work.
    const flex = still || task !== 'hang' ? 0 : ((time % 9.5) - 1) / 1.5;
    for (const [i, joints] of this.now.fingers.entries()) {
      const wave = clamp(flex - i * 0.22, 0, 1);
      const idle = Math.sin(wave * Math.PI) * 0.75;
      for (const [k, bend] of joints.entries()) {
        const goal =
          (shape[k] ?? 0) +
          idle * (k ? 0.8 : 0.45) +
          (still ? 0 : 0.03 * Math.sin(time * 1.7 + i * 2 + k));
        joints[k] = bend + (goal - bend) * ease([13, 9, 6.5][i] ?? 9, dt);
      }
    }
  }

  // ------------------------------------------------------------------------------ Everything else

  /** The canopy, the jets, the lamps and all that hangs loose. */
  private dress(dt: number, frame: AtlasFrame): void {
    const { suit, still, live, canopy } = frame;
    const { now, time, plumb, felt } = this;
    now.canopy = smooth(canopy);
    now.ballast = !suit.light;

    // Each nacelle turns to push where the pilot wants to go, and the two of them against a turn.
    const drive = live ? Math.max(0, Math.min(1, frame.jets)) : 0;
    this.jet += (drive - this.jet) * ease(drive > this.jet ? 14 : 7, dt);
    const swims = suit.mode === 'sink' || suit.mode === 'float' || suit.mode === 'air';
    const push = a.set(frame.right * 0.75, 1, -frame.forward * 0.85);
    if (!swims) push.set(0, 1, 0);
    b.copy(UPWARD).applyQuaternion(this.inverse);
    for (const [i, side] of [-1, 1].entries()) {
      const trim = swims && !still ? 0.07 * Math.sin(time * 1.9 + side * 1.1) : 0;
      const idle = still ? 0 : 0.03 * Math.sin(time * 0.6 + side);
      const [x, z] =
        drive > 0.03 || swims
          ? [
              Math.atan2(push.z * 0.8 + b.z, 1.1) + side * this.turning * 0.22 + trim,
              -Math.atan2(push.x * 0.8 + b.x, 1.1) + side * (0.09 + 0.16 * drive),
            ]
          : [-0.34 + idle - 0.1 * clamp(frame.forward, 0, 1), side * -0.05];
      const [pitch, roll] = [this.swivels[i * 2], this.swivels[i * 2 + 1]];
      const shove = still ? 0 : felt.y * 0.25;
      now.nacelles[i]
        ?.setFromAxisAngle(ACROSS, clamp(pitch?.step(x, dt, shove) ?? 0, -1.35, 1.1))
        .multiply(q.setFromAxisAngle(BACK, clamp(roll?.step(z, dt) ?? 0, -0.75, 0.75)));
    }
    const breath = still ? 0 : 0.03 * Math.sin(time * 1.1);
    now.petals = this.petals.step(this.jet > 0.04 ? 0.24 + 0.3 * this.jet : -0.02 + breath, dt);

    // After hard work it opens its vents and lets the heat out.
    this.heat += (suit.load - this.heat) * ease(suit.load > this.heat ? 0.3 : 0.16, dt);
    if (this.heat > 0.4 && suit.load < 0.3 && live) this.venting = 2.6;
    if (this.venting > 0) this.heat *= 1 - ease(0.5, dt);
    this.venting = Math.max(0, this.venting - dt);
    now.flaps = clamp(
      this.flaps.step(this.venting > 0 ? 0.95 : this.heat > 0.55 ? 0.3 : 0, dt),
      0,
      1.2,
    );

    // Both lamps go where the pilot looks. With nobody there they hang their heads.
    const { yaw = suit.heading, pitch = -0.12 } = frame;
    const off = Math.atan2(Math.sin(yaw - suit.heading), Math.cos(yaw - suit.heading));
    this.quiet = suit.mode === 'stand' && frame.driven ? this.quiet + dt : 0;
    const scan =
      still || this.quiet < 6
        ? 0
        : 0.35 * Math.sin((this.quiet - 6) * 0.55) * smooth(this.quiet, 6, 9);
    const aim = this.looks[0].step(live ? clamp(off + scan, -0.9, 0.9) : 0, dt);
    c.set(0, 0, -1).applyQuaternion(this.inverse);
    const level = Math.asin(clamp(-b.z, -1, 1));
    const tilt = this.looks[1].step(live ? clamp(pitch + level, -0.9, 0.7) : -0.75, dt);
    for (const [i, side] of [-1, 1].entries())
      now.lamps[i]
        ?.setFromAxisAngle(UPWARD, aim - side * 0.02)
        .multiply(q.setFromAxisAngle(ACROSS, tilt + (still ? 0 : this.shake.value * 0.02 * side)));
    this.shake.step(0, dt);

    // The mast, the basket and the whale hang where their weight takes them, a moment late.
    if (still) {
      now.mast.identity();
      now.basket.identity();
      now.charm.identity();
      return;
    }
    const back = this.rod[0].step(plumb.z * 0.12 + 0.012 * suit.speed, dt, plumb.z * 3);
    const aside = this.rod[1].step(-plumb.x * 0.12, dt, -plumb.x * 3);
    now.mast
      .setFromAxisAngle(ACROSS, clamp(back, -0.5, 0.5))
      .multiply(q.setFromAxisAngle(BACK, clamp(aside, -0.5, 0.5)));
    const jolts = this.load[0].step(0, dt, felt.y * 0.3);
    const slides = this.load[1].step(0, dt, felt.x * 0.3);
    now.basket
      .setFromAxisAngle(ACROSS, clamp(jolts, -0.03, 0.12))
      .multiply(q.setFromAxisAngle(BACK, clamp(slides, -0.05, 0.05)));
  }

  /** What the pilot has in front of them. */
  private sit(dt: number, frame: AtlasFrame): void {
    const { suit, still, readings, live } = frame;
    const { now, plumb, time } = this;
    if (frame.far > INSIDE) return;
    if (!still) {
      // It hangs from the canopy, so it goes up with it.
      const open = now.canopy * 1.28;
      const swings = this.whale[0].step(-Math.atan2(plumb.z, Math.max(0.2, -plumb.y)) - open, dt);
      const sways = this.whale[1].step(Math.atan2(plumb.x, Math.max(0.2, -plumb.y)), dt);
      now.charm
        .setFromAxisAngle(ACROSS, clamp(swings, -1.9, 1.1))
        .multiply(q.setFromAxisAngle(BACK, clamp(sways, -1, 1)))
        .multiply(q.setFromAxisAngle(UPWARD, 0.4 * Math.sin(time * 0.7) + sways));
    }
    const ahead = this.sticks[0].step(frame.forward, dt);
    const aside = this.sticks[1].step(frame.right, dt);
    const knock = still ? 0 : this.shake.value * 0.02;
    for (const [i, yoke] of now.yokes.entries()) {
      const side = i ? 1 : -1;
      const own = side > 0 ? frame.working * 0.12 : suit.arms[0].task === 'grasp' ? 0.12 : 0;
      yoke
        .setFromAxisAngle(ACROSS, -0.24 * ahead - side * this.turning * 0.07 - own + knock)
        .multiply(q.setFromAxisAngle(BACK, -0.22 * aside - knock * side));
      this.yokes[i]?.quaternion.copy(yoke);
      const works = side > 0 ? frame.working : suit.arms[0].task === 'grasp' ? 1 : 0;
      const pulled = this.triggers[i] ?? 0;
      this.triggers[i] = pulled + (works - pulled) * ease(16, dt);
      const tread = frame.driven ? smooth(suit.legs[i]?.lift ?? 0) * 0.3 + this.jet * 0.35 : 0;
      now.pedals[i] = -(this.treads[i]?.step(tread, dt) ?? 0);
      const sole = this.handles.soles[i];
      if (sole) sole.rotation.x = TREAD - now.pedals[i];
    }
    this.fanning += ((live ? 26 : 0) - this.fanning) * ease(live ? 1.4 : 0.6, dt);
    now.fan = (now.fan + this.fanning * dt) % (Math.PI * 2);
    const shiver = still ? 0 : this.shake.value * 0.02;
    const shown = [
      readings && live ? (readings.depth / Math.max(1, readings.rated)) * 0.72 : 0,
      readings && live ? readings.charge : 0,
      live ? Math.min(1, suit.load) : 0,
    ];
    for (const [i, goal] of shown.entries()) {
      const old = now.needles[i] ?? 0;
      now.needles[i] = old + (goal + shiver - old) * ease(5, dt);
    }
  }

  private show(frame: AtlasFrame): void {
    const { paint, room, pilot } = this;
    const { live, readings, still } = frame;
    this.glow.material = live && frame.lights ? paint.lit : paint.dark;
    room.visible = frame.far < INSIDE;
    if (!room.visible) return;
    pilot.visible = frame.driven && !frame.inside;
    if (pilot.visible) {
      pilot.geometry = paint.pilot.geometry;
      const [aside, ahead] = still ? [0, 0] : [this.plumb.x * 0.2, this.plumb.z * -0.2];
      leanPilot(pilot, EYE.toArray(), -aside, ahead + 0.02);
    }
    this.lamps.material = live ? paint.lit : paint.dark;
    const { color } = this.cabin;
    color.lerpColors(NIGHT, DAY, frame.daylight);
    if (live) color.lerp(WARM, frame.lights ? 0.94 : 0.6);
    else color.lerp(EMBER, 0.5 * (1 - frame.daylight));
    this.screen.material = readings && live ? paint.dash : paint.blank;
    if (readings && live) paint.screen.draw(this.last, readings, frame.suit);
  }
  private last = 1 / 60;

  // --------------------------------------------------------------------------------- Loose things

  /** Out of the suit's own frame, and into the world. */
  private out(at: Vector3): Vector3 {
    return at.applyQuaternion(this.root.quaternion).add(this.root.position);
  }

  /** One foot comes down. The ground jumps all round it, or the water that lies over it. */
  private stomp(at: Vector3, weight: number, kind: GroundKind): void {
    const { stuff, water } = this;
    const heavy = Math.min(3, weight);
    if (water > 0 && water < SHALLOW) {
      this.splash(at, heavy);
      return;
    }
    const [tint, much, life] = thrown[kind];
    const from = this.throws;
    const deep = water > 0;
    // Silt under water goes further than dust, and hangs for long.
    const puffs = Math.round((8 + 7 * heavy) * Math.min(1.2, 0.5 + much * 0.6));
    const kick = (deep ? 1.1 : 2) * (0.6 + 0.5 * heavy + 0.6 * Math.max(0, heavy - 1.4));
    for (let i = 0; i < puffs; i++) {
      const round = ((i + Math.random()) / puffs) * Math.PI * 2;
      const speed = kick * (0.6 + Math.random() * 0.8);
      const way = a.set(
        Math.cos(round) * speed,
        0.25 + Math.random() * 0.5 * heavy,
        Math.sin(round) * speed,
      );
      from
        .copy(at)
        .addScaledVector(way, 0.2 / speed)
        .setY(at.y + 0.1);
      const wide = (0.5 + 0.35 * heavy) * (0.8 + Math.random() * 0.5);
      const lasts = life * (deep ? 2 : 1) * (0.7 + Math.random() * 0.6);
      const show = (deep ? 0.4 : 0.5) * Math.min(1, 0.45 + much * 0.6);
      stuff.puff(
        DUST,
        from,
        way,
        lasts,
        [wide * 0.6, wide * (deep ? 3 : 2.7)],
        tint,
        show,
        deep ? 0.02 : -0.05,
      );
    }
    const falls = deep ? 2.6 : 9.8;
    for (let i = Math.round(7 * heavy); i > 0; i--) {
      const round = Math.random() * Math.PI * 2;
      const speed = (0.7 + Math.random() * 1.9) * (deep ? 0.5 : 1);
      const up = (1.4 + Math.random() * 2.3 * Math.sqrt(heavy)) * (deep ? 0.6 : 1);
      const way = a.set(Math.cos(round) * speed, up, Math.sin(round) * speed);
      from
        .copy(at)
        .addScaledVector(way, 0.22)
        .setY(at.y + 0.06);
      const size = 0.035 + Math.random() * 0.075;
      stuff.puff(
        CLOD,
        from,
        way,
        (2 * up) / falls + 0.1,
        [size, size],
        darker[kind] ?? tint,
        1,
        falls,
      );
    }
  }
  /** Water that is no higher than its hips flies up round the leg, and foams where it was. */
  private splash(at: Vector3, heavy: number): void {
    const { stuff, water } = this;
    const from = this.throws;
    const top = at.y + water;
    const thick = smooth(water, 0, 0.35) * (1 - 0.45 * smooth(water, 1, SHALLOW));
    for (let i = Math.round(44 * heavy * (0.35 + 0.65 * thick)); i > 0; i--) {
      const round = Math.random() * Math.PI * 2;
      const speed = 0.8 + Math.random() * 2.2;
      const up = (1.6 + Math.random() * 3.2) * Math.sqrt(heavy) * (0.6 + 0.4 * thick);
      const way = a.set(Math.cos(round) * speed, up, Math.sin(round) * speed);
      from.set(at.x + Math.cos(round) * 0.4, top, at.z + Math.sin(round) * 0.4);
      const size = 0.025 + Math.random() ** 3 * 0.085;
      stuff.puff(DROP, from, way, (2 * up) / 9.8, [size, size], 0xe6f3f4, 0.85, 9.8);
    }
    const rings = Math.round(12 * heavy);
    for (let i = 0; i < rings; i++) {
      const round = ((i + Math.random()) / rings) * Math.PI * 2;
      // Some of it goes up as spray. The rest spreads out over the water.
      const flies = i % 3 === 0;
      const speed = flies ? 0.7 : 1.6 + Math.random() * 1.2;
      const way = a.set(
        Math.cos(round) * speed,
        flies ? 2.2 + Math.random() * 2 : 0.05,
        Math.sin(round) * speed,
      );
      from.set(
        at.x + Math.cos(round) * 0.45,
        top + (flies ? 0.1 : 0.04),
        at.z + Math.sin(round) * 0.45,
      );
      const wide = (flies ? 0.5 : 0.35) * (0.7 + 0.5 * Math.random()) * Math.sqrt(heavy);
      stuff.puff(
        DUST,
        from,
        way,
        flies ? 0.8 : 1.5,
        [wide, wide * (flies ? 2.2 : 2.8)],
        0xeaf5f5,
        flies ? 0.55 : 0.42,
        flies ? -0.6 : 0,
      );
    }
  }
  private flick(limb: Limb, suit: Atlas): void {
    const wades = this.water > 0 && this.water < SHALLOW;
    const wet = suit.depth > 0;
    const tint = wades ? 0xe6f3f4 : (darker[this.kind] ?? thrown[this.kind][0]);
    for (let i = wades ? 12 : 4; i > 0; i--) {
      const up = 1.1 + Math.random() * (wades ? 2.4 : 1.6);
      a.copy(suit.velocity)
        .multiplyScalar(-0.12 - Math.random() * 0.25)
        .setY(up);
      a.x += chance(0.5);
      a.z += chance(0.5);
      const from = this.throws.copy(limb.at);
      if (wades) from.y += this.water;
      const size = 0.03 + Math.random() * 0.05;
      this.stuff.puff(
        wades ? DROP : CLOD,
        from,
        a,
        (2 * up) / (wet ? 3 : 9.8),
        [size, size],
        tint,
        wades ? 0.8 : 1,
        wet ? 3 : 9.8,
      );
    }
  }
  /** Fingers go into the rock, and some of it comes loose. */
  private crumble(limb: Limb, wet: boolean): void {
    const [tint] = thrown.rock;
    for (let i = 0; i < 7; i++) {
      a.copy(limb.normal).multiplyScalar(0.6 + Math.random() * 1.3);
      a.x += chance(0.8);
      a.y += 0.3 + chance(0.8);
      a.z += chance(0.8);
      if (i < 3) this.stuff.puff(DUST, limb.at, a, 1.4 + Math.random(), [0.25, 1.3], tint, 0.34, 0);
      else {
        const size = 0.03 + Math.random() * 0.07;
        this.stuff.puff(CLOD, limb.at, a, 1.1, [size, size], 0x6f6a64, 1, wet ? 3 : 9.8);
      }
    }
  }

  /** Fire, bubbles and haze out of the nacelles. */
  private burn(dt: number, { suit, still }: AtlasFrame): void {
    const { burners, jet, owed, rig, stuff } = this;
    const { mesh, uniforms } = burners;
    const wet = suit.depth > 0.5;
    uniforms.now.value = this.time;
    uniforms.power.value = jet;
    uniforms.wet.value = wet ? 1 : 0;
    mesh.visible = jet > 0.03;
    if (!mesh.visible) return;
    const s = this.twin;
    for (const i of [0, 1]) {
      n.makeTranslation(0, -0.42 * s, 0).scale(a.setScalar(s));
      mesh.setMatrixAt(i, m.multiplyMatrices(rig.matrix(i ? 'nacelleR' : 'nacelleL'), n));
    }
    mesh.instanceMatrix.needsUpdate = true;
    owed.jets += dt * jet * (wet ? 90 : 30) * (still ? 0.4 : 1);
    for (; owed.jets >= 1; owed.jets--) {
      const nozzle = rig.matrix(Math.random() < 0.5 ? 'nacelleL' : 'nacelleR');
      const at = b.set(chance(0.12), -0.62 * s, chance(0.12)).applyMatrix4(nozzle);
      const way = c
        .set(chance(0.12), -1, chance(0.12))
        .transformDirection(nozzle)
        .applyQuaternion(this.root.quaternion);
      this.out(at);
      if (wet) {
        const size = 0.03 + Math.random() ** 2 * 0.13;
        stuff.puff(
          BUBBLE,
          at,
          way.multiplyScalar(5 + Math.random() * 4).add(suit.velocity),
          1.2 + Math.random() * 1.6,
          [size, size * 1.7],
          0xcfeef2,
          0.6,
        );
      } else
        stuff.puff(
          DUST,
          at,
          way.multiplyScalar(7 + Math.random() * 4).add(suit.velocity),
          0.7 + Math.random() * 0.4,
          [0.3, 1.7],
          0xb9b4ad,
          0.16,
          0,
        );
    }
  }

  /** Chips and sparks where the crown bites, and steam from the vents. */
  private toil(dt: number, { suit, working, still }: AtlasFrame): void {
    const { owed, stuff } = this;
    this.last = dt;
    const [, hand] = suit.arms;
    const wet = suit.depth > 0;
    const bites =
      working * (hand.task === 'work' ? hand.press : 0) * Math.min(1, this.spinning / 12);
    if (bites > 0.05) {
      owed.work += dt * bites * 170;
      const back = d.copy(hand.along).negate();
      for (; owed.work >= 1; owed.work--) {
        // It throws them out round the crown, and back past the arm.
        const way = a.set(chance(1), chance(1), chance(1));
        way.addScaledVector(back, 0.35 - way.dot(back)).normalize();
        b.copy(hand.at).addScaledVector(way, 0.16);
        const luck = Math.random();
        if (luck < (wet ? 0.3 : 0.72))
          stuff.puff(
            SPARK,
            b,
            way.multiplyScalar(3 + Math.random() * 7),
            0.2 + Math.random() ** 2 * 0.6,
            [0.022, 0.022],
            0xff8c2a,
            1,
            wet ? 1 : 8,
          );
        else if (luck < 0.88) {
          const size = 0.03 + Math.random() * 0.07;
          stuff.puff(
            CLOD,
            b,
            way.multiplyScalar(1.5 + Math.random() * 3),
            0.9,
            [size, size],
            0x77716a,
            1,
            wet ? 3 : 9.8,
          );
        } else
          stuff.puff(
            DUST,
            b,
            way.multiplyScalar(0.9),
            wet ? 2.6 : 1.5,
            [0.25, 1.7],
            0x857c72,
            0.26,
            0,
          );
      }
    } else owed.work = 0;
    if (this.venting <= 0 || still) return;
    owed.steam += dt * 34 * smooth(this.venting, 0, 1.4);
    for (; owed.steam >= 1; owed.steam--) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const at = this.out(b.set(side * 0.27 + chance(0.08), 4.08, 1.32 + chance(0.08)));
      const way = a
        .set(side * 0.5 + chance(0.3), 1.8 + Math.random(), 0.9)
        .applyQuaternion(this.root.quaternion);
      if (wet) stuff.puff(BUBBLE, at, way, 1 + Math.random(), [0.04, 0.1], 0xcfeef2, 0.6);
      else
        stuff.puff(
          DUST,
          at,
          way.multiplyScalar(1.5),
          0.9 + Math.random() * 0.6,
          [0.22, 1.5],
          0xf2f4f2,
          0.36,
          0.5,
        );
    }
  }
  private readonly throws = new Vector3();

  /** All of the outside in one piece, as it is held now. */
  solid(): BufferGeometry {
    return solidAtlas(this.rig);
  }

  dispose(): void {
    this.render.remove(this.root);
    this.render.remove(this.stuff.mesh);
    this.root.clear();
    this.stuff.dispose();
    this.burners.dispose();
    this.cabin.dispose();
    this.plates.dispose();
    this.pane.dispose();
    this.rig.skeleton.dispose();
  }
}
const wristBack = new Vector3();

let kneeling: BufferGeometry | null = null;
/** A whole one, down on one knee on level ground, for the habitat builder to show and to put together. */
export function kneelingAtlas(): BufferGeometry {
  if (kneeling) return kneeling;
  const paint = new AtlasPaint();
  const view = new AtlasView({ add: () => undefined, remove: () => undefined }, paint);
  const suit = new Atlas({
    ray: ([x, y, z], [, down], metres) =>
      down < -0.9 && y < metres ? { distance: y, point: [x, 0, z], normal: [0, 1, 0] } : null,
    footing: () => ({ kind: 'rock', damp: 0 }),
    water: () => 0,
    charted: () => true,
  });
  suit.place({ position: [0, KNEELING - FRAME.hip, 0], turn: [0, 0, 0, 1] });
  view.pose(suit.position, suit.turn);
  const frame: AtlasFrame = {
    ...{ suit, live: false, lights: false, canopy: 0, driven: false, inside: false, daylight: 1 },
    ...{ far: 0, still: true, forward: 0, right: 0, jets: 0, working: 0, readings: null },
  };
  for (let i = 0; i < 60; i++) view.update(1 / 30, frame);
  kneeling = view.solid();
  view.dispose();
  paint.dispose();
  return kneeling;
}
export function releaseAtlases(): void {
  kneeling?.dispose();
  kneeling = null;
  releaseAtlas();
}
/** Stones are darker than the dust that they lie in. */
const darker: Readonly<Partial<Record<GroundKind, number>>> = {
  sand: 0x9c8258,
  soil: 0x6b4f36,
  salt: 0xb9b3a6,
  ash: 0x3c393f,
  mud: 0x33291f,
};

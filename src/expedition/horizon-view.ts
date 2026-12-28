import {
  BackSide,
  Bone,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Skeleton,
  ShaderMaterial,
  SkinnedMesh,
  Sphere,
  TorusGeometry,
  Vector3,
  Vector4,
  type Material,
  type Object3D,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { Grasp, Handles, Vec3 } from '../contracts';
import { facing, riding, tipOf } from '../core/grasps';
import { Tapped, thrown } from './at-hand';
import {
  CORE,
  FITTINGS,
  ZONES,
  horizonParts,
  reaches,
  tunnel,
  type Moving,
  type Zone,
} from './horizon-model';
import { EYE, HAWSE, OPEN_EYE, THRUSTERS, built, place, type RoomName } from './horizon-plan';
import { HorizonScreen, type HorizonReadings } from './horizon-screen';
import { HorizonWash, HorizonWet, noise, type Seen } from './horizon-wash';
import { fixture, footholds, handhold } from './handholds';
import { TAPE_KEY, throttleKnobs, wing, WING_TIP, type AtWing } from './horizon-rooms';
import { Pilot } from './pilot';
import { PilotShape } from './pilot-figure';
import { LEANS } from './stalk';

/** Room for a relief of the sea bed in the tray of the chart table: metres along her, and across. */
export const CHART = [1.07, 1.05] as const;
/** The renderer's word for a group that is given more to show after it was added to the world. */
const GROWS = 'grows';

type Circuit = 'drive' | 'pumps' | 'house' | 'bay';
export type DoorName = Exclude<RoomName, 'bridge' | 'stair'>;

/** What she looks like at the moment. Vectors are in her own frame: -Z ahead, +Y up, +X starboard. */
export interface HorizonFrame {
  /** The four breakers in the engine room. */
  readonly power: Readonly<Record<Circuit, boolean>>;
  /** How far the emergency stop is pulled, 0 to 1. With it the rooms go to their red backup lamps. */
  readonly stopped: number;
  /** No charge. Only the backup lamps burn. */
  readonly flat: boolean;
  /** The floodlights. */
  readonly lights: boolean;
  /** She holds a course by herself. */
  readonly keeps?: boolean;
  /** Turns a second, port and starboard. Astern is negative. */
  readonly screws: readonly [number, number];
  /** Bow and stern thrusters, from -1 to 1. 1 pushes that end to starboard. */
  readonly thrust: readonly [number, number];
  /** -1 to 1. Hard over to starboard is 1, and so is hard up. */
  readonly rudder: number;
  readonly planes: number;
  readonly throttle: number;
  /** How hard the engines work, 0 to 1. */
  readonly load: number;
  readonly quiet: boolean;
  /** 0 is empty and floating, 1 is full. */
  readonly tanks: number;
  /** Water going in, and air blowing it out again, from 0 to 1. */
  readonly venting: number;
  readonly blowing: number;
  /** Metres a second along her, and metres of water over her deck: 0 on the surface. */
  readonly speed: number;
  readonly depth: number;
  /** Metres of water under her keel. Silt rises when there are few. Left out, there are plenty. */
  readonly under?: number;
  /** Metres of chain that are out, and the way from her side to the anchor, in metres. */
  readonly anchor: { readonly chain: number; readonly lead: Vector3 } | null;
  /** 0 is shut and 1 is open. The doors across her are named after the room behind them. */
  readonly doors: Readonly<Record<DoorName, number>>;
  /** The door of the sail, and the leaves under the pool. */
  readonly hatch: number;
  readonly pool: number;
  /** 0 is folded away and 1 is gripping. */
  readonly clamps: number;
  /** Who holds which wheel. */
  readonly driven: 'bridge' | 'deck' | null;
  /** The camera is aboard. */
  readonly inside: boolean;
  /** The way that whoever steers looks, in the world. */
  readonly gaze?: Quaternion;
  /** One for each of the seams, 0 to 1. */
  readonly leaks: readonly number[];
  /** Metres of water on her floors. */
  readonly bilge: number;
  /** 0 is sound and 1 is wrecked. */
  readonly harm: number;
  readonly alarm: boolean;
  /** Which way is down for things that hang. */
  readonly plumb: Vector3;
  readonly daylight: number;
  /** Metres from the eye. */
  readonly far: number;
  readonly still: boolean;
  /** For the screens on the bridge, which only light up for somebody who is there to read them. */
  readonly readings: HorizonReadings | null;
}

// ------------------------------------------------------------------------------------ Paint

/** What the light in a room is made of at the moment. */
export interface RoomLight {
  readonly lamps: { readonly value: Color };
  readonly day: { readonly value: Color };
  readonly backup: { readonly value: Color };
  readonly glow: { value: number };
  readonly clearance: { readonly value: number };
  /** The light of the core on whatever stands round it. */
  readonly heart: { readonly value: Color };
  /** How strongly the light that comes up through the pool plays on the walls, and the time there. */
  readonly pool: { readonly value: Vector4 };
}
export const roomLight = (): RoomLight => ({
  lamps: { value: new Color(1, 0.93, 0.8) },
  day: { value: new Color(0, 0, 0) },
  backup: { value: new Color(0, 0, 0) },
  glow: { value: 1 },
  clearance: { value: 26 },
  heart: { value: new Color(0, 0, 0) },
  pool: { value: new Vector4() },
});

/** How a stage goes up: a front that climbs through her from the stern. */
interface Front {
  readonly value: number;
}
type Phase = 'hidden' | 'coming' | 'there' | 'going';
const ways = { coming: 1, there: 0, going: -1 } as const;
/** Where the front begins and ends, in metres ahead of her middle, with a share of the height. */
const [LEAN, ASTERN, AHEAD] = [0.28, -22.6, 19.8];
/** Whatever is on the wrong side of the front is not there, and what is right on it still glows. */
const fronted = {
  pars: `uniform float front;
    uniform float way;
    varying vec3 vShip;
    float seamGlow() {
      if (way == 0.0) return 0.0;
      float past = (vShip.y * ${LEAN.toFixed(2)} - vShip.z - front) * way;
      float ragged = 0.12 * sin(vShip.x * 9.0 + vShip.y * 5.0) + 0.07 * sin(vShip.y * 23.0 - vShip.x * 17.0);
      if (past > ragged) discard;
      return way > 0.0 ? exp((past - ragged) * 5.0) : 0.0;
    }
    `,
  vertex: `#include <project_vertex>
        vShip = transformed;`,
} as const;

/** Her walls carry their light with them, and this turns each kind of it up and down. */
export function roomMaterial(
  light: RoomLight,
  phase: Exclude<Phase, 'hidden'> = 'there',
  front: Front = { value: 0 },
): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, {
      lampLight: light.lamps,
      dayLight: light.day,
      backupLight: light.backup,
      glow: light.glow,
      clearance: light.clearance,
      heart: light.heart,
      pool: light.pool,
      front,
      way: { value: ways[phase] },
    });
    shader.vertexShader =
      `attribute vec4 lit;
      varying vec4 vLit;
      varying vec3 vFacing;
      varying vec3 vSeen;
      varying vec3 vShip;
      ` +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `${fronted.vertex}
        vLit = lit;
        #ifdef USE_SKINNING
          vFacing = transformedNormal;
        #else
          vFacing = normalMatrix * normal;
        #endif
        vSeen = -mvPosition.xyz;`,
      );
    shader.fragmentShader =
      `uniform vec3 lampLight;
      uniform vec3 dayLight;
      uniform vec3 backupLight;
      uniform vec3 heart;
      uniform vec4 pool;
      uniform float glow;
      uniform float clearance;
      varying vec4 vLit;
      varying vec3 vFacing;
      varying vec3 vSeen;
      ${fronted.pars}` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float seam = seamGlow();
          if (vLit.w < -0.62) diffuseColor.rgb *= 0.12 + 1.5 * glow;
          else if (vLit.w < -0.37) diffuseColor.rgb *= 0.16 + 2.6 * backupLight.r;
          else if (vLit.w < 0.0) diffuseColor.rgb *= 0.05 + 0.2 * dayLight + 0.25 * backupLight + 2.0 * lampLight;
          else {
            vec3 fall = lampLight * vLit.x + dayLight * vLit.y + backupLight * vLit.z;
            vec3 facing = normalize(vFacing);
            vec3 seen = normalize(vSeen);
            vec3 over = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
            if (vShip.z > 14.7) {
              // Round the core everything has a little of its colour.
              vec3 to = vec3(0.0, 0.2, ${(-CORE[0]).toFixed(2)}) - vShip;
              to.y = clamp(to.y, -1.0, 1.0) * 0.4;
              float far = dot(to, to);
              fall += heart * (0.35 + 0.65 * vLit.x) / (0.6 + 0.75 * far);
            } else if (pool.x > 0.0 && vShip.z > 7.6) {
              // Light comes up through the open water, and wanders over the walls and the ceiling.
              vec2 p = vec2(vShip.z + 0.35 * vShip.y, vShip.x * 0.9 + vShip.y * 0.6) * 1.9;
              float t = pool.y;
              float web = sin(p.x * 1.7 + t * 1.3 + 1.9 * sin(p.y * 1.3 - t * 0.9));
              web += sin(p.y * 1.9 - t * 1.1 + 1.7 * sin(p.x * 1.1 + t * 0.7));
              web = pow(max(0.0, 1.0 - abs(web) * 0.8), 3.0);
              float under_ = 0.55 - 0.45 * dot(facing, over);
              fall += pool.x * vec3(0.24, 0.72, 0.74) * (0.12 + web) * under_ * (0.25 + vLit.x)
                * smoothstep(-3.6, 0.4, vShip.y);
            }
            float edge = pow(1.0 - abs(dot(facing, seen)), 4.0);
            float spark = pow(max(0.0, dot(facing, normalize(seen + over))), 42.0);
            diffuseColor.rgb = fall * (diffuseColor.rgb * (1.0 + vLit.w * 0.25 * edge) +
              vLit.w * (0.55 * spark + 0.13 * edge));
          }
          diffuseColor.rgb += seam * vec3(2.2, 0.8, 0.2);`,
        )
        .replace(
          '#include <fog_fragment>',
          `#ifdef USE_FOG
            float haze = max(0.0, vFogDepth - clearance);
            #ifdef FOG_EXP2
              float fogFactor = 1.0 - exp(-fogDensity * fogDensity * haze * haze);
            #else
              float fogFactor = smoothstep(fogNear, fogFar, haze);
            #endif
            gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
          #endif`,
        );
  };
  material.customProgramCacheKey = () => 'horizon-room';
  return material;
}

/** What the outside of her has of its own, over what the sun and the sea do to it. */
interface Skin {
  /** Light of her own windows and lamps on her shell, 0 to 1. */
  readonly glare: { value: number };
  /** How wet she is above the waterline, 0 to 1. */
  readonly wet: { value: number };
  /** 1 once nobody can make out what is behind the glass. */
  readonly shut: { value: number };
  /** What the windows look like from there. */
  readonly pane: { value: Color };
  /** The light in the sea outside her windows, how fast it runs by, and the time. */
  readonly sea: { value: Vector4 };
  readonly front: { value: number };
}

/**
 * Small lamps under the edge of her deck throw their light down her sides and in over the planks,
 * one behind another, and there is one more behind each screw. Nobody would see her pass without.
 */
const wash = /* glsl */ `
  vec3 washed() {
    float along = vShip.z + 11.6;
    float gap = along - 4.6 * clamp(floor(along / 4.6 + 0.5), 0.0, 6.0);
    float below = 2.02 - vShip.y;
    float wide = smoothstep(1.4, 3.4, abs(vShip.x));
    float down = max(0.0, below);
    float side = exp(-gap * gap / (0.3 + 0.75 * down)) * exp(-0.62 * down) * wide;
    float planks = exp(-0.3 * gap * gap) * exp(-1.1 * (4.4 - min(4.4, abs(vShip.x)))) * 0.8;
    float deck = 1.0 - smoothstep(-0.05, 0.1, below);
    float tower = exp(-0.55 * length(vec3(vShip.x, vShip.y - 2.4, vShip.z - 5.9)));
    float screws = exp(-0.75 * length(vec3(abs(vShip.x) - 3.0, vShip.y + 1.2, vShip.z - 19.4)));
    return vec3(1.0, 0.8, 0.54) * (1.5 * mix(side, planks, deck) + 0.9 * tower)
      + vec3(0.6, 0.9, 1.0) * 0.9 * screws;
  }
`;

/** Her shell. Wet it is darker and shines, and at night it has the light of her windows on it. */
function shellMaterial(skin: Skin, phase: Exclude<Phase, 'hidden'>): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.06,
  });
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, {
      glare: skin.glare,
      wet: skin.wet,
      front: skin.front,
      way: { value: ways[phase] },
    });
    shader.vertexShader = `attribute vec3 own;\nvarying vec3 vOwn;\nvarying vec3 vShip;\n${shader.vertexShader.replace(
      '#include <project_vertex>',
      `${fronted.vertex}\nvOwn = own;`,
    )}`;
    shader.fragmentShader = `uniform float glare;\nuniform float wet;\nvarying vec3 vOwn;\n${fronted.pars}${wash}${shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float seam = seamGlow();
        // Water runs off from the top, and what has been in the sea stays dark for longest.
        float damp = wet * smoothstep(-0.5, 1.2, wet * 7.5 - vShip.y - 1.2);
        diffuseColor.rgb *= 1.0 - 0.3 * damp;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.2, damp);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * (vOwn + washed()) * glare + seam * vec3(5.0, 1.7, 0.4);`,
      )}`;
  };
  material.defines = { ...material.defines, SEA_OWN_LAMPS: '' };
  material.customProgramCacheKey = () => 'horizon-shell';
  return material;
}

/**
 * While she floats, the sea stands against the lower half of her great window, and runs by. It is a
 * second pane inside the first, and only somebody aboard sees it.
 */
function seaAgainst(skin: Skin): ShaderMaterial {
  return new ShaderMaterial({
    name: 'horizon-waterline',
    side: BackSide,
    uniforms: { sea: skin.sea },
    vertexShader: /* glsl */ `
      varying vec3 vShip;
      varying float vHigh;
      void main() {
        vShip = position;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vHigh = world.y;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec4 sea; // Light, metres a second, and seconds.
      varying vec3 vShip;
      varying float vHigh;
      ${noise}
      void main() {
        vec2 p = vec2(vShip.z + abs(vShip.x) * 0.4, vHigh);
        float run = sea.z * (0.35 + sea.y);
        float ripple = noise(vec2(p.x * 1.7 - run, sea.z * 0.7)) - 0.5;
        float lap = 0.03 * sin(p.x * 2.1 - run * 1.3) + 0.09 * ripple * (1.0 + 0.3 * sea.y);
        float deep = lap - vHigh;
        if (deep < 0.0) discard;
        float white = clamp(sea.y * 0.12, 0.0, 1.0) * exp(-deep * 1.6);
        // Long threads of air are drawn out along the glass, and stand still when she does.
        float threads = 0.6 * noise(vec2(p.x * 0.9 - run, p.y * 6.0 + ripple))
          + 0.4 * noise(vec2(p.x * 2.6 - run * 1.6, p.y * 15.0));
        float foam = smoothstep(0.92 - 0.72 * white, 1.12 - 0.55 * white, threads);
        foam += 0.7 * exp(-deep * 38.0);
        vec3 tint = mix(vec3(0.07, 0.27, 0.3), vec3(0.01, 0.085, 0.115), smoothstep(0.0, 1.8, deep));
        tint *= 0.8 + 0.4 * noise(vec2(p.x * 0.5 - run * 0.5, p.y * 0.8 - sea.z * 0.1));
        gl_FragColor = vec4(mix(tint, vec3(0.8, 0.92, 0.94), min(1.0, foam)) * sea.x * 0.85, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Glass that anybody near can look in through. From far off there is only a shine on it. */
function paneMaterial(skin: Skin, phase: Exclude<Phase, 'hidden'>): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    color: 0xbfe9ee,
    transparent: true,
    opacity: 0.17,
    roughness: 0.08,
    metalness: 0.1,
    side: DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
  });
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, {
      shut: skin.shut,
      pane: skin.pane,
      front: skin.front,
      way: { value: ways[phase] },
    });
    shader.vertexShader = `varying vec3 vShip;\n${shader.vertexShader.replace(
      '#include <project_vertex>',
      fronted.vertex,
    )}`;
    shader.fragmentShader = `uniform float shut;\nuniform vec3 pane;\n${fronted.pars}${shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float seam = seamGlow();
        diffuseColor = mix(diffuseColor, vec4(0.02, 0.05, 0.06, 1.0), shut);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += pane * shut + seam * vec3(5.0, 1.7, 0.4);`,
      )}`;
  };
  material.customProgramCacheKey = () => 'horizon-pane';
  return material;
}

/** Metres from the ring of the anchor to its crown, and from the hawse inside her out to her skin. */
const [ANCHOR, SKIN] = [0.93, 0.46];
/** One link of the anchor chain: metres from the middle of it to the next, and how thick it is. */
const LINK = 0.27;
const LINKS = 226;

/** What does not differ from one ship to another. */
export class HorizonPaint {
  readonly cloth = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  readonly iron = new MeshStandardMaterial({ color: 0x6b7a82, roughness: 0.5, metalness: 0.25 });
  readonly blank = new MeshBasicMaterial({ color: 0x041217 });
  readonly screen = new HorizonScreen();
  readonly dash = new MeshBasicMaterial({ map: this.screen.texture, toneMapped: false });
  readonly link = new TorusGeometry(0.095, 0.027, 6, 12).scale(1.62, 1, 1);
  /** Whoever has the wheel. */
  readonly pilot: PilotShape;
  constructor(wears?: () => string | undefined) {
    this.pilot = new PilotShape(wears);
  }
  dispose(): void {
    for (const one of [this.cloth, this.iron, this.blank, this.dash, this.link]) one.dispose();
    this.pilot.dispose();
    this.screen.dispose();
  }
}

// ----------------------------------------------------------------------------- Moving parts

/** One thing that moves by itself, and where it rests from whatever carries it. */
interface Joint {
  readonly bone: Bone;
  readonly rest: Vector3;
  readonly stage: number;
  /** Metres ahead of her middle, as the front of a stage counts them. */
  readonly along: number;
}

/** Everything that moves together, drawn in one go. */
class Limbs {
  readonly mesh: SkinnedMesh;
  readonly joints = new Map<string, Joint>();

  constructor({ geometry, parts }: Moving, material: Material, middle: number, radius: number) {
    this.mesh = new SkinnedMesh(geometry, material);
    const bones = parts.map(() => new Bone());
    for (const [i, { name, at, stage, parent }] of parts.entries()) {
      const bone = bones[i];
      if (!bone) continue;
      const base = parts[parent]?.at ?? [0, 0, 0];
      bone.name = name;
      bone.position.set(at[0] - base[0], at[1] - base[1], at[2] - base[2]);
      (bones[parent] ?? this.mesh).add(bone);
      const along = at[1] * LEAN - at[2];
      this.joints.set(name, { bone, rest: bone.position.clone(), stage, along });
    }
    this.mesh.bind(
      new Skeleton(
        bones,
        bones.map(() => new Matrix4()),
      ),
      new Matrix4(),
    );
    this.mesh.boundingSphere = new Sphere(new Vector3(0, 0, middle), radius);
  }
  /** More that hangs on the same bones. */
  also(geometry: BufferGeometry, material: Material): SkinnedMesh {
    const mesh = new SkinnedMesh(geometry, material);
    mesh.bind(this.mesh.skeleton, new Matrix4());
    mesh.boundingSphere = this.mesh.boundingSphere;
    return mesh;
  }
}

/** Something on a spring: a lever that somebody threw, or a needle. */
class Spring {
  value: number;
  private speed = 0;
  constructor(at: number) {
    this.value = at;
  }
  step(dt: number, target: number, stiff: number, damp: number): number {
    const steps = Math.max(1, Math.ceil(dt * 90));
    const step = Math.min(dt, 0.1) / steps;
    for (let i = 0; i < steps; i++) {
      this.speed += ((target - this.value) * stiff * stiff - this.speed * 2 * damp * stiff) * step;
      this.value += this.speed * step;
    }
    return this.value;
  }
}

/** Something that hangs: where its weight takes it, a moment behind everything that she does. */
class Pendulum {
  readonly x: Spring = new Spring(0);
  readonly z: Spring = new Spring(0);
  constructor(
    private readonly stiff: number,
    private readonly damp: number,
  ) {}
  step(dt: number, x: number, z: number): this {
    this.x.step(dt, x, this.stiff, this.damp);
    this.z.step(dt, z, this.stiff, this.damp);
    return this;
  }
}

const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const TURN = Math.PI * 2;

/** Metres at which her rooms are drawn no longer, and from where the windows begin to close. */
const [INSIDE, HAZY] = [80, 58];
/** Metres that a leaf slides, and in which direction, along or across her. */
const slides: Readonly<
  Record<string, { door: DoorName; axis: 'x' | 'z'; way: number; tight: boolean }>
> = {
  'saloon-left': { door: 'saloon', axis: 'x', way: -1.42, tight: false },
  'saloon-right': { door: 'saloon', axis: 'x', way: 1.42, tight: false },
  passage: { door: 'passage', axis: 'x', way: 1.3, tight: true },
  bay: { door: 'bay', axis: 'x', way: -1.3, tight: true },
  engines: { door: 'engines', axis: 'x', way: 1.1, tight: true },
  workshop: { door: 'workshop', axis: 'z', way: 1.2, tight: false },
  stores: { door: 'stores', axis: 'z', way: 1.2, tight: false },
  quarters: { door: 'quarters', axis: 'z', way: -1.2, tight: false },
  laboratory: { door: 'laboratory', axis: 'z', way: -1.2, tight: false },
};
/** The joints of a clamp from its shoulder down: folded under the ceiling, and closed on a hull. */
const FOLDED = [1.7, -3.08, 0] as const;
const GRIPPING = [3.112, -0.787, -0.75] as const;
/** Turns a second of the engines, ticking over and flat out. */
const [IDLE, FLAT_OUT] = [0.42, 2.6];
/** Where in a turn each cylinder of an engine fires. */
const FIRING = [0, Math.PI, Math.PI * 1.5, Math.PI / 2] as const;
const SIDES = [
  ['port', -1],
  ['starboard', 1],
] as const;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const Z = new Vector3(0, 0, 1);
/** The axis of the knob on the course dial, which leans towards whoever sits at it. */
/** Along the switches beside the wheel, and out of what they stand on. */
const [ACROSS, OUT] = [new Vector3(), new Vector3()];
wing.extractBasis(ACROSS, new Vector3(), OUT);
const KNOB = new Vector3(0, Math.cos(0.42), Math.sin(0.42));
/** The ends of her that have a tunnel, and the way out of each of them to starboard. */
const TUNNELS = (['bow', 'stern'] as const).map((end, i) => {
  const [, y, z] = THRUSTERS[i] ?? [0, 0, 0];
  const out = new Vector3().setFromMatrixColumn(tunnel(-z, y), 1);
  return { end, axis: new Vector3(out.z, out.y, -out.x) };
});

/** One Horizon in the world, inside and out. */
export class HorizonView {
  readonly root = new Group();
  readonly room = new Group();
  private readonly skin: Skin = {
    glare: { value: 0 },
    wet: { value: 0 },
    shut: { value: 0 },
    pane: { value: new Color() },
    sea: { value: new Vector4() },
    front: { value: 0 },
  };
  /** The light in her rooms, for whatever somebody puts into them. */
  readonly light = roomLight();
  /** The lamps outside, which burn for reasons of their own. */
  private readonly signal = roomLight();
  private readonly hull = {
    coming: shellMaterial(this.skin, 'coming'),
    there: shellMaterial(this.skin, 'there'),
    going: shellMaterial(this.skin, 'going'),
  };
  private readonly lapping = seaAgainst(this.skin);
  private readonly waterline = {
    coming: this.lapping,
    there: this.lapping,
    going: this.lapping,
  };
  private readonly glass = {
    coming: paneMaterial(this.skin, 'coming'),
    there: paneMaterial(this.skin, 'there'),
    going: paneMaterial(this.skin, 'going'),
  };
  private readonly walls = {
    coming: roomMaterial(this.light, 'coming', this.skin.front),
    there: roomMaterial(this.light, 'there', this.skin.front),
    going: roomMaterial(this.light, 'going', this.skin.front),
  };
  private readonly shining = roomMaterial(this.signal);
  private readonly chart = new MeshBasicMaterial({ vertexColors: true });

  /** Pieces that are there from one stage and gone at another. */
  private readonly pieces = new Map<
    string,
    {
      readonly mesh: Mesh;
      readonly from: number;
      readonly until: number;
      readonly paint: Readonly<Record<Exclude<Phase, 'hidden'>, Material>>;
    }
  >();
  private readonly joints = new Map<string, Joint>();
  private readonly spare: Joint = {
    bone: new Bone(),
    rest: new Vector3(),
    stage: 0,
    along: 0,
  };
  private readonly zones = new Set<Zone>();
  private readonly movers: SkinnedMesh[] = [];
  private outer: SkinnedMesh | null = null;
  private faces: Mesh | null = null;
  private relief: Mesh | null = null;
  private readonly pilot: Pilot;
  private readonly chain: InstancedMesh;
  private readonly wash: HorizonWash;
  private readonly damp: HorizonWet;

  private stages = 0;
  private rising = 0;
  private modules: { count(item: string): number } = { count: () => 0 };
  /** The stage and the front that everything was last put in order for. */
  private ordered = '';

  private time = 0;
  private readonly springs = new Map<string, Spring>();
  private readonly hanging = {
    lamp: new Pendulum(4.1, 0.05),
    small: new Pendulum(9.5, 0.09),
    heavy: new Pendulum(3.3, 0.07),
    leaves: new Pendulum(5.2, 0.12),
    cloth: new Pendulum(4.6, 0.22),
  };
  private readonly turning = { port: 0, starboard: 0, bow: 0, stern: 0, radar: 0, tape: 0 };
  private readonly engines = { port: 0, starboard: 0, portPace: 0, starboardPace: 0 };
  private pumps = 0;
  private windlass = 0;
  private paid = 0;
  private lamps = 0;
  private lampAge = 9;
  private mast = 1;
  private planed = 0;
  private flutter = 0;
  private soaked = 0;
  private readonly spot = new Vector3();
  private readonly tint = new Color();
  private readonly next = new Vector3();
  private readonly along = new Vector3();
  private readonly ring = new Vector3();
  private readonly down = new Vector3();
  private readonly turn = new Quaternion();
  private readonly twist = new Quaternion();
  private readonly frame = new Matrix4();
  private readonly size = new Vector3(1, 1, 1);

  /** How brightly the floodlights burn. */
  private burning = 0;

  constructor(
    private readonly render: Seen,
    private readonly paint: HorizonPaint,
  ) {
    const { root, room } = this;
    root.name = 'horizon';
    room.name = 'horizon-rooms';
    root.add(room);
    this.pilot = new Pilot(root, paint.cloth, paint.pilot);
    this.chain = new InstancedMesh(paint.link, paint.iron, LINKS);
    this.chain.visible = false;
    this.chain.frustumCulled = false;
    // The rooms and the plates come later. The renderer sees all of their paint now, so that the
    // light of the sea is in it whenever that is.
    const bare = new BufferGeometry();
    for (const paints of [this.hull, this.glass, this.walls])
      for (const material of Object.values(paints)) {
        const swatch = new Mesh(bare, material);
        swatch.visible = false;
        root.add(swatch);
      }
    this.wash = new HorizonWash(render, root);
    this.damp = new HorizonWet(room, this.light);
    root.add(this.chain);
    root.userData[GROWS] = room.userData[GROWS] = true;
    render.add(root, 'world');
  }

  // --------------------------------------------------------------------------- What is there

  /** Stages built, and how far the next one is, from 0 to 1. */
  build(stages: number, rising: number): void {
    this.stages = stages;
    this.rising = stages < 4 ? clamp(rising) : 0;
    this.skin.front.value = ASTERN + (AHEAD - ASTERN) * this.rising;
  }
  /** What has been bolted on to her. */
  fit(modules: { count(item: string): number }): void {
    this.modules = modules;
    this.ordered = '';
  }
  /**
   * Lays a relief of the sea bed in the tray of the chart table, or takes it away. It is measured
   * in metres from the middle of the tray's floor, with +Y up and -Z towards the bow, and has
   * room for `CHART` each way. It stays its owner's.
   */
  lay(relief: BufferGeometry | null): void {
    if (this.relief) this.room.remove(this.relief);
    this.relief = null;
    if (!relief) return;
    const [x0, x1, , top, z0, z1] = built.chart;
    this.relief = new Mesh(relief, this.chart);
    this.relief.position.set(...place([(x0 + x1) / 2, top - 0.044, (z0 + z1) / 2]));
    this.room.add(this.relief);
  }

  private phase(from: number, until: number): Phase {
    const { stages, rising } = this;
    const next = rising > 0 ? 1 : 0;
    if (stages + next < from || stages >= until) return 'hidden';
    if (stages < from) return 'coming';
    return next && stages + 1 === until ? 'going' : 'there';
  }

  private piece(
    name: string,
    make: () => BufferGeometry,
    paint: Readonly<Record<Exclude<Phase, 'hidden'>, Material>>,
    [from, until]: readonly [number, number],
    into: Group = this.root,
  ): void {
    const phase = this.phase(from, until);
    let piece = this.pieces.get(name);
    if (phase !== 'hidden' && !piece) {
      const geometry = make();
      if (!geometry.hasAttribute('position')) return;
      piece = { mesh: new Mesh(geometry, paint.there), from, until, paint };
      if (paint === this.glass) piece.mesh.renderOrder = 2;
      this.pieces.set(name, piece);
      into.add(piece.mesh);
    }
    if (!piece) return;
    piece.mesh.visible = phase !== 'hidden';
    if (phase !== 'hidden') piece.mesh.material = piece.paint[phase];
  }

  private limbs(moving: Moving, material: Material, middle: number, radius: number): Limbs {
    const limbs = new Limbs(moving, material, middle, radius);
    for (const [name, joint] of limbs.joints) this.joints.set(name, joint);
    return limbs;
  }

  /** Makes whatever the stage she is at has to show. One room at a time, so that nothing halts. */
  private order(inside: boolean, near: boolean): void {
    const { stages, rising, hull, glass, walls } = this;
    const waiting =
      near && stages + rising > 1 ? ZONES.find((zone) => !this.zones.has(zone)) : null;
    const key = `${String(stages)} ${rising.toFixed(4)} ${String(near)} ${waiting ?? ''}`;
    if (key === this.ordered) return;
    this.ordered = key;
    if (stages + rising === 0) return;
    const parts = horizonParts();
    this.piece('skeleton', () => parts.skeleton, hull, [1, 2]);
    this.piece('outrigger', () => parts.outrigger, hull, [1, 3]);
    this.piece('shell', () => parts.shell, hull, [2, 9]);
    this.piece('glass', () => parts.glass, glass, [2, 9]);
    this.piece('waterline', () => parts.wetted, this.waterline, [2, 9]);
    this.piece('works', () => parts.works, hull, [3, 9]);
    if (!this.outer) {
      const outer = this.limbs(parts.rig, hull.there, 1, 24);
      this.outer = outer.mesh;
      const lamps = outer.also(parts.lamps, this.shining);
      this.root.add(outer.mesh, lamps, this.wash.beams(outer.mesh.skeleton));
    }
    if (near && stages + rising > 1) {
      if (stages < 4) {
        this.piece('walls', () => parts.bare.walls, walls, [2, 4], this.room);
        this.piece('early', () => parts.bare.early, walls, [2, 3], this.room);
      } else for (const name of ['walls', 'early']) this.drop(name);
      if (!this.faces) {
        this.faces = new Mesh(parts.faces, this.paint.blank);
        this.room.add(this.faces);
      }
      if (waiting) this.furnish(waiting);
      for (const zone of this.zones) {
        this.piece(`${zone} works`, () => parts.room(zone).works, walls, [3, 9], this.room);
        this.piece(`${zone} home`, () => parts.room(zone).home, walls, [4, 9], this.room);
      }
      this.faces.visible = stages > 2;
    }
    for (const { bone, stage, along } of this.joints.values()) {
      let size = stage <= stages ? 1 : 0;
      if (stage === stages + 1 && rising > 0) size = smooth(0, 1.6, this.skin.front.value - along);
      bone.scale.setScalar(Math.max(1e-4, size));
    }
    for (const name of FITTINGS)
      if (!this.modules.count(name)) this.joints.get(name)?.bone.scale.setScalar(1e-4);
    // Whoever is aboard cannot be left without a wall for a moment.
    if (waiting && inside) this.order(inside, near);
  }
  private drop(name: string): void {
    const piece = this.pieces.get(name);
    if (piece) piece.mesh.visible = false;
  }
  private furnish(zone: Zone): void {
    this.zones.add(zone);
    const [aft, fore] = reaches[zone];
    const { mesh } = this.limbs(
      horizonParts().room(zone).moving,
      this.walls.there,
      -(aft + fore) / 2,
      (fore - aft) / 2 + 3.6,
    );
    this.movers.push(mesh);
    this.room.add(mesh);
  }

  pose(position: Vector3, turn: Quaternion): void {
    this.root.position.copy(position);
    this.root.quaternion.copy(turn);
  }

  // ------------------------------------------------------------------------------ Every frame

  /** What whoever steers has hold of: the yoke and the throttles below, or the wheel on deck. */
  get handles(): Handles | null {
    const { helmsman } = this;
    if (!helmsman) return null;
    const { bone } = this.joint(helmsman === 'bridge' ? 'yoke' : 'wheel');
    const known = this.helms.get(bone);
    if (known) return helmsman === 'bridge' && this.shoving > 0 ? known.shoves : known.steers;
    // There is a wheel on deck long before there are any rooms.
    const at = helmsman === 'bridge' ? this.room : this.root;
    const [wide, high] = helmsman === 'bridge' ? [0.205, 0.075] : [0.4, 0.02];
    const hold = (side: -1 | 1) => handhold(bone, side, [wide * side, high, 0.02], [0, 0.1, 0]);
    const [seat, soles, tip] =
      helmsman === 'bridge'
        ? ([EYE, [0.14, EYE[1] - 1.3, EYE[2] - 0.5], 0.3] as const)
        : ([OPEN_EYE, [0.13, OPEN_EYE[1] - 1.62, OPEN_EYE[2]], 0] as const);
    const steers: Handles = {
      seat: fixture(at, seat),
      soles: footholds(at, soles, tip),
      stands: helmsman === 'deck',
      grips: [hold(-1), hold(1)],
      // On deck there is nothing but the wheel.
      ...(helmsman === 'bridge' && {
        switches: [
          ['lamp', this.flicked('lamps')],
          ['use_equipment', this.flicked('course')],
          ['horn', this.flicked('horn')],
        ],
      }),
    };
    const { bone: lever } = this.joint('throttle-starboard');
    // From above, with the thumb inwards.
    const shoves: Handles = {
      ...steers,
      grips: [steers.grips[0], handhold(lever, 1, throttleKnobs(), [-0.5, 0, Math.PI / 2])],
    };
    this.helms.set(bone, { steers, shoves });
    return steers;
  }
  /** The switches beside the wheel, and the knob of the horn. */
  private flicked(name: AtWing): Grasp {
    const [side, tip] = [new Matrix4().extractRotation(wing), new Vector3(0, 0, WING_TIP[name])];
    tip.applyMatrix4(side);
    if (name !== 'horn') side.multiply(new Matrix4().makeRotationX(LEANS));
    return { way: 'press', at: tipOf(this.joint(`wing-${name}`).bone, tip, side) };
  }
  /** The horn is sounded. */
  toot(): void {
    this.tooted.tap();
  }
  private readonly tooted = new Tapped();
  private readonly flips = { lamps: 0, course: 0 };

  /** What a hand goes to on that part of her. */
  grasp(part: string): Grasp | null {
    const on = (name: string, at: Vec3, normal: Vec3): Grasp['at'] => {
      const { bone } = this.joint(name);
      return tipOf(bone, new Vector3(...at), facing([0, 0, 0], normal, [1, 0, 0]));
    };
    switch (part) {
      case 'course':
        return {
          way: 'pinch',
          turns: 1.1,
          holds: 0.4,
          at: on('course', KNOB.clone().multiplyScalar(0.03).toArray(), KNOB.toArray()),
        };
      case 'anchor':
        return {
          way: 'grip',
          thick: 0.013,
          holds: 0.5,
          at: on('drop', KNOB.clone().multiplyScalar(0.17).toArray(), KNOB.toArray()),
        };
      case 'drive':
      case 'pumps':
      case 'house':
      case 'bay':
        return {
          way: 'grip',
          thick: 0.024,
          holds: 0.45,
          at: on(`breaker-${part}`, [0, 0.19, 0.035], [0, 0, 1]),
        };
      case 'stop':
        return { way: 'grip', thick: 0.033, holds: 0.5, at: on('stop', [0, 0, 0.11], [0, 0, 1]) };
      // The red one of the keys under the reels.
      case 'music':
        return { way: 'press', at: riding(this.root, facing(TAPE_KEY, [-1, 0, 0])) };
      default:
        return null;
    }
  }
  private readonly helms = new Map<
    Object3D,
    { readonly steers: Handles; readonly shoves: Handles }
  >();
  private helmsman: HorizonFrame['driven'] = null;
  /** Seconds for which a hand stays on the throttles, and how far they were pushed. */
  private shoving = 0;
  private pushed = 0;

  private joint(name: string): Joint {
    return this.joints.get(name) ?? this.spare;
  }
  /** Follows `target` on a spring of its own. */
  private sprung(name: string, dt: number, target: number, stiff = 13, damp = 0.55): number {
    let spring = this.springs.get(name);
    if (!spring) this.springs.set(name, (spring = new Spring(target)));
    return spring.step(dt, target, stiff, damp);
  }

  update(dt: number, frame: HorizonFrame): void {
    this.time = (this.time + dt) % 3600;
    this.helmsman = frame.driven;
    const near = frame.inside || frame.far < INSIDE;
    this.order(frame.inside, near);
    this.shine(dt, frame);
    this.outside(dt, frame);
    this.ground(frame);
    this.wash.update(dt, frame, this.stages);
    const { room } = this;
    room.visible = near && this.stages + this.rising > 1;
    for (const mesh of this.movers) mesh.visible = frame.inside || frame.far < 45;
    if (room.visible) {
      this.sway(dt, frame);
      this.bridge(dt, frame);
      this.passages(dt, frame);
      this.bay(dt, frame);
      this.plant(dt, frame);
      this.damp.update(dt, frame, this.stages);
    }
    this.steered(dt, frame);
  }

  /** Whoever has the wheel, as long as they are seen from outside. */
  private steered(dt: number, { driven, inside, far, still, gaze }: HorizonFrame): void {
    const { handles, pilot } = this;
    if (!driven || !handles || inside || far > 260 || !this.stages) {
      pilot.leave();
      return;
    }
    const { x, z } = this.hanging.heavy;
    const [aside, ahead] = still ? [0, 0] : [x.value * -0.5, z.value * 0.5];
    pilot.sit(dt, handles, aside, ahead, gaze);
  }

  /** All the light there is, inside and on her skin. */
  private shine(dt: number, frame: HorizonFrame): void {
    const { light, signal, skin } = this;
    const { daylight, depth, harm, still, alarm } = frame;
    const live = !frame.flat && frame.stopped < 0.5;
    const house = live && frame.power.house && this.stages > 1;
    this.lampAge = house ? this.lampAge + dt : 0;
    this.lamps += ((house ? 1 : 0) - this.lamps) * (1 - Math.exp(-(house ? 7 : 16) * dt));
    let lamps = this.lamps;
    if (!still) {
      // They stutter as they come on, and again whenever something has shaken a wire loose.
      if (this.lampAge < 0.7) lamps *= Math.sin(this.lampAge * 61) > -0.2 ? 1 : 0.35;
      const loose =
        Math.sin(this.time * 1.7) + Math.sin(this.time * 4.3) + Math.sin(this.time * 0.7);
      if (harm > 0.3 && loose > 2.9 - 1.6 * harm) lamps *= 0.45 + 0.4 * Math.sin(this.time * 47);
    }
    const day = daylight * Math.exp(-depth * 0.045);
    light.lamps.value.setRGB(1, 0.9, 0.74).multiplyScalar(lamps * (1 - 0.42 * day));
    light.day.value
      .setRGB(
        0.95 * Math.exp(-depth * 0.13),
        Math.exp(-depth * 0.045),
        1.02 * Math.exp(-depth * 0.04),
      )
      .multiplyScalar(daylight);
    light.day.value.r += 0.02;
    light.day.value.g += 0.045;
    light.day.value.b += 0.06;
    const pulse = still ? 1 : 0.86 + 0.14 * Math.sin(this.time * (alarm ? 6.5 : 1.7));
    light.backup.value.setRGB(1, 0.12, 0.06).multiplyScalar((1 - this.lamps) * pulse);
    light.glow.value = frame.flat ? 0.06 : live ? 1 : 0.32;
    const beat = still ? 0.5 : 0.5 + 0.5 * Math.sin(this.time * (1.4 + 3.2 * frame.load));
    if (live)
      light.heart.value
        .setRGB(0.1, 0.62, 0.58)
        .multiplyScalar(0.7 + 0.35 * beat + 0.5 * frame.load);
    else
      light.heart.value.setRGB(0.42, 0.06, 0.03).multiplyScalar(frame.flat ? 0 : 0.4 + 0.3 * beat);
    light.pool.value.set(
      this.stages > 1 ? (0.2 + 0.55 * frame.pool) * (0.35 + 0.65 * Math.max(day, lamps)) : 0,
      still ? 0 : this.time,
      0,
      0,
    );
    this.chart.color.copy(light.day.value).multiplyScalar(0.4);
    this.chart.color.add(this.tint.copy(light.lamps.value).multiplyScalar(0.7));
    this.chart.color.r += 0.25 * light.backup.value.r;

    const floods = live && frame.lights && this.stages > 2;
    const lit = (this.burning = this.sprung('floods', dt, floods ? 1 : 0, 9, 1));
    signal.lamps.value.setRGB(1.6, 1.5, 1.3).multiplyScalar(Math.max(0, lit));
    signal.day.value.copy(light.day.value);
    signal.glow.value = frame.flat ? 0 : 1.4;
    const dark = 1 - smooth(0.06, 0.6, day);
    // Before she has a cell of her own there are lamps on hooks, which somebody sees to.
    skin.glare.value =
      dark * (this.stages > 1 ? 0.62 * lamps + 0.55 * Math.max(0, lit) : frame.flat ? 0 : 0.8);
    skin.shut.value = this.stages > 1 ? smooth(HAZY, INSIDE - 4, frame.far) : 0;
    skin.pane.value.copy(light.lamps.value).multiplyScalar(0.55 * (1 - 0.8 * day));
    skin.pane.value.r += 0.3 * light.backup.value.r;
    skin.sea.value.set(
      0.06 + 0.9 * daylight,
      still ? 0 : Math.abs(frame.speed),
      still ? 0 : this.time,
      0,
    );
    const waterline = this.pieces.get('waterline');
    if (waterline)
      waterline.mesh.visible = frame.inside && this.stages > 1 && this.root.position.y > -0.7;
    // Under water she is as wet as she can be, and she dries in a minute or so.
    if (depth > 0.05) this.soaked = 1;
    else this.soaked = Math.max(0, this.soaked - dt / 50);
    skin.wet.value = this.soaked;
  }
  /** Whatever moves on her skin. */
  private outside(dt: number, frame: HorizonFrame): void {
    const { turning, time } = this;
    const { depth, still, screws, speed } = frame;
    const live = !frame.flat && frame.stopped < 0.5;
    const spin = (name: string, angle: number) => {
      this.joint(name).bone.rotation.z = angle;
    };
    for (const [i, [name, side]] of SIDES.entries()) {
      // Never so fast that the blades seem to stand still.
      const rate = clamp(screws[i] ?? 0, -1.6, 1.6);
      turning[name] = (turning[name] - rate * TURN * dt) % TURN;
      spin(`${name}-fore`, turning[name] * side);
      spin(`${name}-aft`, -turning[name] * side);
      this.joint(`plane-${name}`).bone.rotation.x = -0.42 * this.sprung('planes', 0, frame.planes);
    }
    // The planes at her bow fold out for a dive, and lie up against her side for the rest of it.
    const out = depth > 0.3 || frame.tanks > 0.45 ? 1 : 0;
    this.planed += clamp(out - this.planed, -dt * 0.45, dt * 0.45);
    const planes = this.sprung('planes', dt, frame.planes, 6, 0.9);
    const folded = 1.32 * (1 - smooth(0, 1, this.planed));
    for (const [name, side] of SIDES) {
      const { bone } = this.joint(`fin-${name}`);
      bone.quaternion.setFromAxisAngle(Z, side * folded);
      bone.quaternion.multiply(this.twist.setFromAxisAngle(X, 0.4 * planes * this.planed));
    }
    const rudder = this.sprung('rudder', dt, frame.rudder, 7, 0.9);
    this.joint('rudder').bone.rotation.y = 0.58 * rudder;
    const wheel = this.joint('wheel').bone;
    wheel.rotation.z = -1.05 * rudder;

    for (const [i, { end, axis }] of TUNNELS.entries()) {
      const push = frame.thrust[i] ?? 0;
      const open = this.sprung(`${end}-slats`, dt, Math.abs(push) > 0.04 ? 1 : 0, 7, 0.75);
      turning[end] = (turning[end] + push * 1.7 * TURN * dt) % TURN;
      for (const [name, side] of SIDES) {
        this.along.set(axis.x * side, axis.y, axis.z);
        this.joint(`${end}-blades-${name}`).bone.quaternion.setFromAxisAngle(
          this.along,
          turning[end] * side,
        );
        for (let k = 0; k < 5; k++)
          spin(`${end}-slat-${name}-${String(k)}`, side * open * (1.38 + 0.02 * k));
      }
    }

    // Nothing sticks up that the water could bend.
    const up = depth < 0.15 && frame.tanks < 0.8 ? 1 : 0;
    this.mast += clamp(up - this.mast, -dt * 0.5, dt * 0.38);
    const mast = this.joint('mast');
    mast.bone.position.y = mast.rest.y - 1.42 * (1 - smooth(0, 1, this.mast));
    if (live && frame.power.house && this.mast > 0.9)
      turning.radar = (turning.radar - dt * (still ? 0.5 : 1.9)) % TURN;
    this.joint('radar').bone.rotation.y = turning.radar;
    const periscope = this.joint('periscope');
    const peeps = depth > 0.3 && depth < 6 ? 1 : 0;
    periscope.bone.position.y =
      periscope.rest.y + 0.85 * this.sprung('periscope', dt, peeps, 2.4, 1);
    periscope.bone.rotation.y = still ? 0 : 0.9 * peeps * Math.sin(time * 0.4);

    const sweep = still ? 0 : 0.24 * Math.sin(time * 0.31) * this.burning;
    this.joint('searchlight').bone.rotation.y = this.sprung(
      'beam',
      dt,
      sweep - 0.55 * rudder,
      2.6,
      0.9,
    );
    this.joint('searchlight-drum').bone.rotation.x = -0.1 - 0.1 * smooth(0, 4, depth);
    for (let i = 0; i < 3; i++) {
      // They look at something for a while, and then at something else.
      const beat = Math.floor(time * 0.33 + i * 0.37);
      const pick = (k: number) => Math.sin(beat * (12.9 + k) + i * 78.2) * (still || !live ? 0 : 1);
      this.joint(`camera-${String(i)}`).bone.rotation.y =
        (i === 2 ? Math.PI : 0) + this.sprung(`pan-${String(i)}`, dt, pick(0) * 0.9, 5, 0.8);
      this.joint(`camera-${String(i)}-eye`).bone.rotation.x = this.sprung(
        `tilt-${String(i)}`,
        dt,
        pick(3) * 0.3 - 0.12,
        5,
        0.8,
      );
    }

    this.joint('door').bone.rotation.y = 1.95 * smooth(0.06, 1, frame.hatch);
    for (let i = 0; i < 8; i++) {
      const lid = this.joint(`vent-${String(i)}`);
      const rattle = still ? 0 : 0.018 * Math.sin(time * 43 + i * 2.4) * frame.venting;
      const lift = this.sprung(
        `lid-${String(i % 2)}`,
        i < 2 ? dt : 0,
        frame.venting > 0.02 ? 1 : 0,
        19,
        0.4,
      );
      lid.bone.position.y = lid.rest.y + 0.075 * lift + rattle;
    }

    // Her colours stream in the wind that she makes, or in the water, and hang when there is none.
    const wind = depth > 0 ? clamp(Math.abs(speed) / 5) : clamp(0.3 + Math.abs(speed) / 9);
    this.flutter =
      (this.flutter + dt * (depth > 0 ? 1.4 + 2.6 * wind : 4 + 7 * wind)) % (TURN * 20);
    for (let i = 0; i < 5; i++) {
      const { bone } = this.joint(`colours-${String(i)}`);
      const wave = still ? 0.12 : 0.34 * Math.sin(this.flutter - i * 1.15);
      bone.rotation.y = wave * (0.45 + 0.13 * i) * (i ? 1 : 0.7);
      bone.rotation.x =
        (i ? 0.1 : 0.62) * (1 - wind) + (still ? 0 : 0.05 * Math.sin(this.flutter * 0.6 - i));
    }

    // Two pairs of leaves fold together as they go down, with their middle hinge drawn along.
    const leaves = 1.6 * smooth(0.02, 1, frame.pool);
    for (const [name, side] of SIDES) {
      this.joint(`leaf-${name}`).bone.rotation.z = side * leaves;
      this.joint(`fold-${name}`).bone.rotation.z = -side * Math.min(3.06, 2 * leaves);
    }
  }

  private show(name: string, on: boolean): void {
    const { bone, stage } = this.joint(name);
    bone.scale.setScalar(on && stage <= this.stages ? 1 : 1e-4);
  }

  /** The anchor, wherever it is, and whoever has the wheel. */
  private ground(frame: HorizonFrame): void {
    const { chain, down } = this;
    const { anchor, plumb } = frame;
    const metres = anchor?.chain ?? 0;
    this.windlass = (this.windlass + (metres - this.paid) / 0.19) % TURN;
    this.paid = metres;
    this.joint('windlass').bone.rotation.x = this.windlass;
    const iron = this.joint('anchor');
    down.copy(plumb).normalize();
    chain.visible = anchor !== null && metres > 0.15 && this.stages > 2;
    iron.bone.position.copy(iron.rest);
    iron.bone.quaternion.identity();
    let free = 0;
    if (anchor && metres > 0.15) {
      const { lead } = anchor;
      const { along, ring } = this;
      free = smooth(0.1, 1.6, metres);
      // Once there is more chain out than it takes to reach the bottom, it has toppled over there,
      // with its flukes away from her.
      const deep = lead.dot(down);
      along.copy(lead).addScaledVector(down, -deep);
      const aside = along.length();
      const long = Math.max(lead.length(), 0.01);
      const laid = Math.max(smooth(1.03, 1.15, metres / long), smooth(0.3, 0.45, aside / long));
      if (aside > 0.05) along.divideScalar(aside);
      else along.set(0, 0, -1);
      ring.copy(lead).addScaledVector(down, laid * (ANCHOR - 0.16) - ANCHOR);
      along.multiplyScalar(laid).addScaledVector(down, 1 - 0.94 * laid);
      ring.addScaledVector(along.normalize(), -0.8 * laid);
      iron.bone.position.addScaledVector(ring, free);
      iron.bone.quaternion.setFromUnitVectors(DOWN, along);
      // It turns as it falls.
      const twist = frame.still ? 0 : 0.5 * Math.sin(metres * 0.8) * free * (1 - laid);
      iron.bone.quaternion.multiply(this.turn.setFromAxisAngle(Y, twist));
      iron.bone.quaternion.slerp(this.turn.identity(), 1 - free);
      if (this.stages > 2) this.hang(ring, Math.max(0.1, metres - ANCHOR));
    }
    iron.bone.position.x += SKIN * (1 - free);
  }
  /** Lays the chain from her side to the anchor: it sags, and where it can it lies on the bottom. */
  private hang(ring: Vector3, metres: number): void {
    const { chain, spot, next, along, down } = this;
    const span = Math.min(Math.hypot(ring.x - SKIN, ring.y, ring.z), 90);
    const sag = Math.sqrt(Math.max(0, 0.375 * span * (metres - span))) + 0.01 * span;
    const deepest = ring.dot(down) + 0.1;
    const at = (t: number, into: Vector3) => {
      into.copy(ring).multiplyScalar(t);
      into.x += (SKIN + 0.12) * (1 - t);
      const under = into.dot(down) + sag * 4 * t * (1 - t);
      return into.addScaledVector(down, Math.min(Math.max(deepest, 0), under) - into.dot(down));
    };
    // Link by link from the anchor up, so that they come out of her side as it goes down.
    let t = 1;
    let count = 0;
    let rate = Math.max(span, metres);
    at(t, spot);
    for (let i = 0; i < LINKS && t > 0; i++) {
      for (let tries = 0; tries < 2; tries++) {
        const by = LINK / rate;
        rate = clamp(at(t - by, next).distanceTo(spot) / by, 0.2 * span, 6 * span);
      }
      t -= LINK / rate;
      at(t, next);
      count++;
      along.copy(next).sub(spot).normalize();
      this.turn.setFromUnitVectors(X, along);
      this.turn.multiply(this.twist.setFromAxisAngle(X, (i % 2) * (Math.PI / 2) + 0.3));
      along.copy(spot).add(next).multiplyScalar(0.5);
      along.x += HAWSE[0];
      along.y += HAWSE[1];
      along.z += HAWSE[2];
      chain.setMatrixAt(i, this.frame.compose(along, this.turn, this.size));
      spot.copy(next);
    }
    chain.count = count;
    chain.instanceMatrix.needsUpdate = true;
  }

  /** Whatever hangs on a hook goes on swinging after she has stopped. */
  private sway(dt: number, { plumb, still }: HorizonFrame): void {
    const deep = Math.max(0.1, -plumb.y);
    const [x, z] = still ? [0, 0] : [Math.atan2(plumb.x, deep), Math.atan2(plumb.z, deep)];
    const { lamp, small, heavy, leaves, cloth } = this.hanging;
    for (const one of [lamp, small, heavy, leaves, cloth]) one.step(dt, x, z);
    const swing = (name: string, by: Pendulum, share = 1) => {
      this.joint(name).bone.rotation.set(-by.z.value * share, 0, by.x.value * share);
    };
    swing('lamp', lamp);
    swing('hook', heavy);
    swing('trailing', leaves, 0.9);
    swing('charm', small, 1.2);
    for (let i = 0; i < 4; i++) swing(`cup-${String(i)}`, small, 0.8 + 0.13 * i);
    for (const i of [0, 1])
      this.joint(`curtain-${String(i)}`).bone.rotation.set(0, 0, cloth.x.value * (0.9 + 0.2 * i));
  }

  /** What somebody at the wheel has in their hands and in front of them. */
  private bridge(dt: number, frame: HorizonFrame): void {
    const { readings, still } = frame;
    const column = this.joint('column');
    column.bone.position.z =
      column.rest.z + 0.075 * this.sprung('column', dt, frame.planes, 10, 0.8);
    this.joint('yoke').bone.rotation.z = -0.95 * this.sprung('yoke', dt, frame.rudder, 10, 0.8);
    this.shoving = Math.max(0, this.shoving - dt);
    if (Math.abs(frame.throttle - this.pushed) > 0.004) this.shoving = 0.7;
    this.pushed = frame.throttle;
    const lever = this.sprung('lever', dt, frame.throttle, 12, 0.7);
    // Port and starboard are pushed together, and the hand is never quite even about it.
    this.joint('throttle-port').bone.rotation.x = -0.56 * lever;
    this.joint('throttle-starboard').bone.rotation.x = -0.56 * lever + 0.02 * Math.abs(lever);
    const { flips } = this;
    flips.lamps = thrown(flips.lamps, Number(frame.lights), dt, still);
    flips.course = thrown(flips.course, Number(!!frame.keeps), dt, still);
    for (const name of ['lamps', 'course'] as const)
      this.joint(`wing-${name}`).bone.quaternion.setFromAxisAngle(
        ACROSS,
        LEANS * (1 - 2 * flips[name]),
      );
    const horn = this.joint('wing-horn');
    horn.bone.position.copy(horn.rest).addScaledVector(OUT, -0.012 * this.tooted.step(dt));
    const dropped = this.sprung('drop', dt, frame.anchor ? 1 : 0, 15, 0.45);
    this.joint('drop').bone.rotation.x = 0.35 - 1.0 * dropped;

    this.along.set(0, 0, -1).applyQuaternion(this.root.quaternion);
    const yaw = Math.atan2(-this.along.x, -this.along.z);
    const { x, z } = this.hanging.heavy;
    this.joint('card').bone.rotation.set(-z.value, -yaw, x.value, 'XZY');
    const course = readings?.course ?? null;
    this.joint('course').bone.quaternion.setFromAxisAngle(
      KNOB,
      this.sprung(
        'course',
        dt,
        course === null ? 0 : -Math.atan2(Math.sin(course), Math.cos(course)),
        9,
        0.8,
      ),
    );

    const on = readings !== null && !frame.flat && this.stages > 2;
    if (this.faces) this.faces.material = on ? this.paint.dash : this.paint.blank;
    if (on) this.paint.screen.draw(still ? dt * 0.4 : dt, readings);
  }

  /** Doors. A tight one lets go of its seal first, and then it runs. */
  private passages(dt: number, frame: HorizonFrame): void {
    for (const [name, { door, axis, way, tight }] of Object.entries(slides)) {
      const { bone, rest } = this.joint(name);
      const open = frame.doors[door];
      const run = tight
        ? 0.03 * smooth(0, 0.08, open) + 0.97 * smooth(0.14, 1, open)
        : smooth(0, 1, open);
      bone.position.copy(rest);
      bone.position[axis] += way * run;
      if (tight) bone.position.z += 0.012 * smooth(0, 0.08, open) * (1 - smooth(0.9, 1, open));
    }
    const { turning } = this;
    const music = frame.power.house && !frame.flat && frame.stopped < 0.5;
    if (music && !frame.still) turning.tape = (turning.tape + dt * 2.1) % TURN;
    this.joint('reel-left').bone.rotation.x = -turning.tape;
    this.joint('reel-right').bone.rotation.x = -turning.tape * 1;
  }

  /** The arms that hold what comes up through the floor, and the hoist over it. */
  private bay(dt: number, frame: HorizonFrame): void {
    const grip = [
      smooth(0, 0.78, frame.clamps),
      smooth(0.12, 0.95, frame.clamps),
      smooth(0.5, 1, frame.clamps),
    ];
    for (const [name, side] of SIDES)
      for (const [i, joint] of ['clamp', 'grip', 'pad'].entries()) {
        const [from, to] = [FOLDED[i] ?? 0, GRIPPING[i] ?? 0];
        this.joint(`${joint}-${name}`).bone.rotation.z =
          side * (from + (to - from) * (grip[i] ?? 0));
      }
    const hoist = this.joint('hoist');
    hoist.bone.position.z =
      hoist.rest.z + this.sprung('hoist', dt, 2.1 * (1 - frame.clamps) * frame.pool, 1.1, 1);
    const moving = frame.pool > 0.01 && frame.pool < 0.99;
    for (const i of [0, 1]) {
      const { bone } = this.joint(`beacon-${String(i)}`);
      if (frame.alarm || moving)
        bone.rotation.y = (bone.rotation.y + dt * (frame.still ? 1 : 5.2)) % TURN;
    }
  }

  /** Two engines and what they drive. Everything in them hangs together by the same crank. */
  private plant(dt: number, frame: HorizonFrame): void {
    const { engines, power, still } = {
      engines: this.engines,
      power: frame.power,
      still: frame.still,
    };
    const live = !frame.flat && frame.stopped < 0.5;
    const paces: [number, number] = [0, 0];
    for (const [i, [name, side]] of SIDES.entries()) {
      const work = clamp(Math.max(frame.load, Math.abs(frame.screws[i] ?? 0) / 3));
      const asked =
        live && power.drive ? (IDLE + (FLAT_OUT - IDLE) * work) * (frame.quiet ? 0.6 : 1) : 0;
      const pace: 'portPace' | 'starboardPace' = `${name}Pace`;
      // Half a tonne of flywheel is slow to start, and slower to stop.
      const ease = 1 - Math.exp(-dt * (asked > engines[pace] ? 1.1 : 0.55));
      engines[pace] += (asked - engines[pace]) * ease;
      if (engines[pace] < 0.02 && !asked) engines[pace] = 0;
      paces[i] = engines[pace];
      // They are never quite in step with each other.
      const rate = clamp(engines[pace] * (i ? 1 : 0.985), 0, still ? 0.8 : FLAT_OUT);
      engines[name] = (engines[name] + rate * TURN * dt) % TURN;
      const crank = engines[name];
      this.joint(`${name}-flywheel`).bone.rotation.z = -crank * side;
      for (const [k, fires] of FIRING.entries()) {
        const lift = 0.062 * Math.cos(crank + fires);
        const rod = this.joint(`${name}-push-${String(k)}`);
        rod.bone.position.y = rod.rest.y + lift;
        this.joint(`${name}-rocker-${String(k)}`).bone.rotation.z = -side * Math.asin(lift / 0.34);
        const piston = this.joint(`${name}-piston-${String(k)}`);
        piston.bone.position.y = piston.rest.y - lift * 1.06;
      }
    }
    const wanted = live && power.pumps ? 0.5 + 4 * Math.max(frame.venting, frame.blowing) : 0;
    this.pumps += (wanted - this.pumps) * (1 - Math.exp(-1.4 * dt));
    for (const [name, side] of SIDES) {
      const pump = this.joint(`${name}-pump`).bone;
      pump.rotation.z = (pump.rotation.z - side * Math.min(this.pumps, 1.8) * TURN * dt) % TURN;
    }

    for (const name of ['drive', 'pumps', 'house', 'bay'] as const) {
      const on = power[name];
      this.joint(`breaker-${name}`).bone.rotation.x =
        2.3 * this.sprung(`breaker-${name}`, dt, on ? 0 : 1, 21, 0.34);
      this.show(`lit-${name}`, on && !frame.flat);
    }
    const stop = this.joint('stop');
    stop.bone.position.z = stop.rest.z + 0.15 * this.sprung('stop', dt, frame.stopped, 24, 0.45);

    const { readings } = frame;
    const shiver = still ? 0 : 0.012 * Math.sin(this.time * 31);
    const values = [
      paces[0] / FLAT_OUT + shiver * paces[0],
      paces[1] / FLAT_OUT - shiver * paces[1],
      live ? 0.12 + 0.8 * frame.load : 0,
      frame.tanks,
      readings?.charge ?? (frame.flat ? 0 : 0.7),
      readings ? readings.depth / Math.max(1, readings.rated) : frame.depth / 200,
    ];
    for (const [i, value] of values.entries())
      this.joint(`needle-${String(i)}`).bone.rotation.z =
        2.1 - 4.2 * this.sprung(`needle-${String(i)}`, dt, clamp(value, 0, 1.04), 7, 0.5);
  }

  dispose(): void {
    this.wash.dispose();
    this.damp.dispose();
    this.pilot.dispose();
    this.render.remove(this.root);
    this.root.clear();
    this.room.clear();
    for (const one of this.movers) one.skeleton.dispose();
    this.outer?.skeleton.dispose();
    this.chain.dispose();
    const { hull, glass, walls } = this;
    for (const one of [hull, glass, walls])
      for (const material of Object.values<Material>(one)) material.dispose();
    this.shining.dispose();
    this.lapping.dispose();
    this.chart.dispose();
  }
}

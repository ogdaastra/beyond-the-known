import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector2,
  Vector3,
  Vector4,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { GameServices, Handles } from '../contracts';
import { crustOn, crustUniforms, showCrust, type CrustUniforms } from './fouling/crust';
import type { Growth } from './fouling/growth';
import { HelmScreen, type Readings } from './helm-screen';
import { HAND_COUNT, MantaDials } from './manta-dials';
import { EyeShape, MantaEye, type EyeFrame } from './manta-eye';
import type { Stick } from './manta';
import { MantaHelm } from './manta-helm';
import { MantaHud } from './manta-hud';
import { cabinHalf, DUCTS, mantaParts, type MantaParts } from './manta-model';
import { MantaSwitches } from './manta-switches';
import { Pilot } from './pilot';
import { PilotShape } from './pilot-figure';
import { CoatOfPaint, coatHull, coatPart, type CoatUniforms } from './livery/coat';
import type { Livery } from './livery/livery';
import { solarFilm } from './solar-film';
import type { Life } from './stirring/life';
import type { Manner } from './stirring/manner';
import { aliveSkin, showSkin, skinUniforms, type SkinUniforms } from './stirring/skin';

type Render = Pick<GameServices['render'], 'add' | 'remove'>;

/** Materials shared by every hull that is seen from outside. */
export class MantaPaint {
  readonly hull = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.5,
    metalness: 0.07,
  });
  readonly glass = new MeshStandardMaterial({
    color: 0xbfe9ee,
    transparent: true,
    opacity: 0.2,
    roughness: 0.08,
    metalness: 0.1,
    side: DoubleSide,
    depthWrite: false,
  });
  /** Whoever sits at the controls. */
  readonly pilot: PilotShape;
  readonly eye = new EyeShape();
  constructor(wears?: () => string | undefined) {
    this.pilot = new PilotShape(wears);
  }
  dispose(): void {
    this.hull.dispose();
    this.glass.dispose();
    this.pilot.dispose();
    this.eye.dispose();
  }
}

/** What has settled in a hull, what that is up to, and how dark it is out there, from 0 to 1. */
export interface Stirring {
  readonly life: Life;
  readonly manner: Manner;
  readonly dark: number;
}

/** What a hull that somebody flies is doing, for whoever sees it from outside. */
export interface HullFrame {
  /** The cell has charge. */
  readonly lit: boolean;
  /** What the motors are doing, from 0 to 1, and what the pilot asks for, from -1 to 1. */
  readonly load: number;
  /** It is out of the water, and its motors have nothing to push. */
  readonly dry?: boolean;
  readonly forward: number;
  readonly right: number;
  readonly rise: number;
  /** Radians a second that the nose swings to port, and that it comes up. */
  readonly turning: number;
  readonly lifting: number;
  /** And that its left wing goes down. */
  readonly rolling?: number;
  /** What the pilot does with the columns, when they fly it by hand. */
  readonly stick?: Stick | null;
  /** Metres a second. */
  readonly speed: number;
  /** Where the wings are in waiting for a swell, from 1 up to -0.7 down, and how much of one they ride. */
  readonly beat: number;
  readonly carried: number;
  /** Somebody at the controls can be seen, and the way that they look, in the world. */
  readonly pilot: boolean;
  readonly gaze?: Quaternion;
  readonly still: boolean;
  /** Light of the lamps over the place that it hangs in, or null out in the open. */
  readonly lamps: Color | null;
  /** The scanner under its nose, if it has one. */
  readonly eye?: EyeFrame | null;
  readonly stirring?: Stirring | null;
  /** What somebody has painted it with, and what they call it. */
  readonly livery?: Livery | null;
  /** What grows on it. */
  readonly growth?: Growth | null;
}

/** The light of the screen and the lamps in there, and how much of it is on somebody's back. */
const CABIN = new Color(1.25, 1.4, 1.25);
const WORN = CABIN.clone().multiplyScalar(0.25);

/** Radians that a motor swivels at most, up and down and to the sides. */
const [TILT, VEER] = [0.5, 0.32];

/**
 * The wings give like the animal's that it is named after. They are bent on the card, tips and
 * trailing edges a little behind the rest, and the lights on their tips go with them.
 */
const flex = /* glsl */ `
  // Metres that the tips move by: how far into a stroke, how much of one, both up, and starboard
  // up with port down.
  uniform vec4 stroke;
  // Metres that the trailing edges are turned up by, port and starboard.
  uniform vec2 flaps;
  // Metres that the tips tremble by, port and starboard, and how far into that they are.
  uniform vec3 shiver;
  float wingLift(vec2 p) {
    float span = clamp((abs(p.x) - 1.05) / 1.37, 0.0, 1.1);
    float bend = span * span * (1.6 - 0.6 * span);
    float beat = stroke.y * sin(stroke.x - 1.5 * span - 1.1 * p.y);
    float edge = smoothstep(0.45, 1.4, p.y) * smoothstep(0.1, 0.45, span);
    float fine = (p.x < 0.0 ? shiver.x : shiver.y) * sin(shiver.z - 5.0 * span - 6.0 * p.y);
    return bend * (beat + stroke.z + sign(p.x) * stroke.w) + edge * (p.x < 0.0 ? flaps.x : flaps.y)
      + fine * (0.6 * span + edge);
  }
`;
/** The same bend for whoever swims under one: a share of what the tip moves by, `x` to either side. */
export function wingBend(x: number): number {
  const span = Math.max(0, Math.min(1.1, (Math.abs(x) - 1.05) / 1.37));
  return span * span * (1.6 - 0.6 * span);
}
/** Metres that the tips rise while they wait for a swell. */
export const GATHERS = 0.42;
interface Bend {
  readonly stroke: { readonly value: Vector4 };
  readonly flaps: { readonly value: Vector2 };
  readonly shiver: { readonly value: Vector3 };
}
const bendUniforms = (): Bend => ({
  stroke: { value: new Vector4(0, 0, 0, 0) },
  flaps: { value: new Vector2() },
  shiver: { value: new Vector3() },
});
/** What it does by itself comes on top of how it flies. */
function stirs({ stroke, flaps, shiver }: Bend, { manner }: Stirring): void {
  stroke.value.z += manner.stroke;
  stroke.value.w += manner.lean;
  flaps.value.x += manner.flaps[0];
  flaps.value.y += manner.flaps[1];
  shiver.value.set(...manner.shiver, manner.flutter);
}
function flexible<T extends Material>(material: T, own: Bend): T {
  const grow = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, own);
    shader.vertexShader =
      flex +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          float wingHere = wingLift(position.xz);
          objectNormal.xz -= objectNormal.y * 20.0 * vec2(
            wingLift(position.xz + vec2(0.05, 0.0)) - wingHere,
            wingLift(position.xz + vec2(0.0, 0.05)) - wingHere);
          objectNormal = normalize(objectNormal);`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          transformed.y += wingLift(position.xz);`,
        );
  };
  // The sea calls `grow` for whatever it colours. A light that shines through it is left alone.
  if ('fog' in material && !material.fog) material.onBeforeCompile = grow;
  else material.userData['grow'] = grow;
  material.customProgramCacheKey = () => 'manta-wing';
  return material;
}

/**
 * Lamps in a bay are drawn, and light nothing by themselves. What hangs under them takes its light
 * from here, most of it from above. Deep water between it and the eye leaves it as it is.
 */
function lamplit<T extends Material>(material: T, lamps: { value: Color }): T {
  const { grow } = material.userData as {
    grow?: (shader: WebGLProgramParametersWithUniforms) => void;
  };
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    grow?.(shader);
    shader.uniforms['bayLamps'] = lamps;
    shader.fragmentShader =
      'uniform vec3 bayLamps;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float bayOver = 0.5 + 0.5 * dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
        totalEmissiveRadiance += diffuseColor.rgb * bayLamps * (0.22 + 0.6 * bayOver);`,
      );
  };
  material.defines = { ...material.defines, SEA_OWN_LAMPS: '' };
  const key = grow ? 'manta-wing-lamps' : 'manta-lamps';
  material.customProgramCacheKey = () => key;
  return material;
}

/** What somebody has painted it with, for whatever is bolted to the hull. */
function painted<T extends Material>(material: T, coat: CoatUniforms): T {
  const { grow } = material.userData as {
    grow?: (shader: WebGLProgramParametersWithUniforms) => void;
  };
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    grow?.(shader);
    Object.assign(shader.uniforms, coat);
    shader.vertexShader =
      'attribute float coat;\nvarying vec4 vCoatAt;\nvarying float vCoat;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCoat = coat;
        vCoatAt = vec4(position, normal.y);`,
      );
    shader.fragmentShader =
      `varying vec4 vCoatAt;\nvarying float vCoat;\n${coatPart}` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float coatGloss = 0.0;
          coatOver(vCoat, vCoatAt.xyz, vCoatAt.w, diffuseColor.rgb, coatGloss);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor -= coatGloss;`,
        );
  };
  const key = `${material.customProgramCacheKey()}-coat`;
  material.customProgramCacheKey = () => key;
  return material;
}

/** What lies on the skin, from the paint outwards. `at` and `up` are how the shader calls them. */
const overHull = (at: string, up: string, paint: string, light: string) => `
          float coatGloss = 0.0;
          vec3 coatYard = ${paint};
          float coatHere = coatOver(vCoat, ${at}, ${up}, ${paint}, coatGloss);
          vec2 film = solarFilm(${at} + aliveWarp(${at}), ${up});
          ${paint} *= solarTint(film);
          // Cells are dark by themselves, and shine a little on whatever is as dark as they are.
          ${paint} += coatHere * film.x * vec3(0.012, 0.024, 0.042) * (0.8 + 0.4 * film.y);
          float crusted = crustOver(${at}, ${up}, film.x, ${paint});
          float coatPalm = coatHere > 0.0 ? coatHand(${at}) : 0.0;
          ${paint} = mix(${paint}, coatYard * 0.8, 0.62 * coatPalm);
          coatSigned(vCoat, ${at}, ${up}, ${paint});
          aliveOn(${at}, ${up}, ${paint}, ${light});
          // It remembers who that was.
          ${light} += aliveHue * coatPalm * 0.4 * alive.y * alive.w;`;

/**
 * The film that charges the cell, on top of the wings and a little smoother than they are, and
 * whatever has come through the skin.
 */
function filmed<T extends Material>(
  material: T,
  skin: SkinUniforms,
  coat: CoatUniforms,
  crust: CrustUniforms,
): T {
  const { grow } = material.userData as {
    grow?: (shader: WebGLProgramParametersWithUniforms) => void;
  };
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    grow?.(shader);
    Object.assign(shader.uniforms, skin, coat, crust);
    shader.vertexShader =
      'attribute float coat;\nvarying vec4 vWing;\nvarying float vCoat;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCoat = coat;
        vWing = vec4(position, normal.y);`,
      );
    shader.fragmentShader =
      `varying vec4 vWing;\nvarying float vCoat;\n${solarFilm}${aliveSkin}${coatHull}${crustOn}` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 aliveLight = vec3(0.0);
          ${overHull('vWing.xyz', 'vWing.w', 'diffuseColor.rgb', 'aliveLight')}`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += aliveLight;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor -= 0.16 * film.x + coatGloss * (1.0 - 0.6 * coatPalm);
          roughnessFactor = mix(roughnessFactor, 0.92, crusted);`,
        );
  };
  const key = `${material.customProgramCacheKey()}-film`;
  material.customProgramCacheKey = () => key;
  return material;
}

/** The blur of a propeller, and the stream of bright water that it leaves. */
const washed = {
  vertexShader: /* glsl */ `
    varying vec2 vAt;
    varying float vFar;
    varying float vRim;
    void main() {
      vAt = uv;
      vec4 view = modelViewMatrix * vec4(position, 1.0);
      vFar = -view.z;
      // The cone is thickest to look through along its edges, and that must not show.
      vec3 out_ = normalize(normalMatrix * vec3(position.xy, 0.0));
      vRim = abs(dot(out_, normalize(view.xyz)));
      gl_Position = projectionMatrix * view;
    }`,
  fragmentShader: /* glsl */ `
    uniform float power, time, fogDensity;
    uniform vec3 fogColor;
    varying vec2 vAt;
    varying float vFar;
    varying float vRim;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    float grain(vec2 p, float round_) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      vec2 j = vec2(mod(i.x + 1.0, round_), i.y + 1.0);
      return mix(mix(hash(i), hash(vec2(j.x, i.y)), f.x),
        mix(hash(vec2(i.x, j.y)), hash(j), f.x), f.y);
    }
    void main() {
      float shown;
      if (vAt.y < 0.1) {
        float blades = 0.5 + 0.5 * sin(vAt.x * 6.2832 * 7.0 - time * 9.0);
        shown = power * (0.22 + 0.2 * blades) * smoothstep(0.0, 0.03, vAt.y);
      } else {
        float along = (vAt.y - 0.1) / 0.9;
        float reach = along / max(0.05, power);
        // Threads of small bubbles, wound round the stream and drawn out along it.
        float turn = vAt.x * 24.0;
        float threads = grain(vec2(mod(turn + along * 9.0, 24.0), along * 5.0 - time * 5.5), 24.0);
        threads = smoothstep(0.42, 0.95, threads);
        shown = (0.1 + 0.9 * threads) * power * 0.55 * pow(max(0.0, 1.0 - reach), 1.5);
        shown *= smoothstep(0.0, 0.05, along) * smoothstep(0.0, 0.7, vRim);
      }
      float away = exp(-fogDensity * fogDensity * vFar * vFar);
      gl_FragColor = vec4(fogColor * 1.9 + 0.05, shown * away);
    }`,
};

/** One Manta standing in the world, seen from outside. */
export class MantaView {
  readonly root = new Group();
  private readonly glow: Mesh;
  private readonly motors: { readonly root: Group; readonly rotor: Mesh; readonly wash: Mesh }[] =
    [];
  private readonly helm: MantaHelm;
  private readonly pilot: Pilot;
  private readonly eye: MantaEye;
  private readonly bend = bendUniforms();
  private readonly skin = skinUniforms();
  private readonly coat = new CoatOfPaint();
  private readonly crust = crustUniforms();
  private readonly lamps = { value: new Color(0) };
  private readonly cabin = { value: new Color(0) };
  private readonly worn = { value: new Color(0) };
  /** The wings and the skin, which give, and everything on it that does not. */
  private readonly hull: MeshStandardMaterial;
  private readonly stiff: MeshStandardMaterial;
  /** What is under the glass, and whoever sits there. The light of the cabin is on both. */
  private readonly inside: MeshStandardMaterial;
  private readonly cloth: MeshStandardMaterial;
  private readonly lit: MeshBasicMaterial;
  private readonly dark: MeshBasicMaterial;
  private readonly power = { value: 0 };
  private readonly time = { value: 0 };
  private readonly stream = new ShaderMaterial({
    name: 'manta-wash',
    ...washed,
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.fog),
      power: this.power,
      time: this.time,
    },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: true,
    toneMapped: false,
  });
  private angle = 0;
  /** What the motors are up to by now. They take a moment to do as they are told. */
  private spin = 0;
  private effort = 0;
  private turning = 0;
  private lifting = 0;
  private rolling = 0;
  private rise = 0;
  private aside = 0;

  constructor(
    private readonly render: Render,
    paint: MantaPaint,
  ) {
    const parts = mantaParts();
    const { root, bend } = this;
    root.name = 'manta';
    root.rotation.order = 'YXZ';
    const { uniforms } = this.coat;
    this.hull = filmed(
      lamplit(flexible(paint.hull.clone(), bend), this.lamps),
      this.skin,
      uniforms,
      this.crust,
    );
    this.stiff = painted(lamplit(paint.hull.clone(), this.lamps), uniforms);
    this.inside = lamplit(paint.hull.clone(), this.cabin);
    this.cloth = lamplit(paint.hull.clone(), this.worn);
    this.cloth.roughness = 0.8;
    this.lit = flexible(new MeshBasicMaterial({ vertexColors: true, fog: false }), bend);
    this.dark = flexible(new MeshBasicMaterial({ vertexColors: true, color: 0x2b3336 }), bend);
    this.glow = new Mesh(parts.glow, this.dark);
    const glass = new Mesh(parts.glass, paint.glass);
    glass.renderOrder = 2;
    root.add(new Mesh(parts.body, this.hull), new Mesh(parts.tub, this.inside), this.glow, glass);
    for (const [i, at] of DUCTS.entries()) {
      const motor = new Group();
      motor.position.set(...at);
      motor.rotation.order = 'YXZ';
      const rotor = new Mesh(parts.rotor, this.stiff);
      const wash = new Mesh(parts.wash, this.stream);
      wash.renderOrder = 1;
      wash.visible = false;
      motor.add(new Mesh(i ? parts.starboard : parts.port, this.stiff), rotor, wash);
      this.motors.push({ root: motor, rotor, wash });
      root.add(motor);
    }
    this.helm = new MantaHelm(root, () => new Mesh(parts.column, this.inside));
    this.pilot = new Pilot(root, this.cloth, paint.pilot);
    this.eye = new MantaEye(root, this.stiff, paint.eye);
    render.add(root, 'world');
  }

  update(dt: number, frame: HullFrame): void {
    this.glow.material = frame.lit ? this.lit : this.dark;
    // Its lights come up with the wings.
    const eager = Math.max(0, frame.beat, frame.carried);
    const { stirring } = frame;
    this.lit.color.setScalar((1 + 0.8 * eager) * (stirring?.manner.tips ?? 1));
    if (frame.lamps) this.lamps.value.copy(frame.lamps);
    else this.lamps.value.setScalar(0);
    this.cabin.value.copy(this.lamps.value);
    this.worn.value.copy(this.lamps.value);
    if (frame.pilot && frame.lit) {
      this.cabin.value.add(CABIN);
      // They stand out against the cabin in front of them, which is lit from there.
      this.worn.value.add(WORN);
    }
    const { helm, pilot, motors, bend } = this;
    const ease = (rate: number) => 1 - Math.exp(-rate * dt);
    const way = frame.forward < 0 ? -1 : 1;
    this.spin += (way * frame.load - this.spin) * ease(2.6);
    this.effort += (frame.load - this.effort) * ease(1.3);
    this.turning += (frame.turning - this.turning) * ease(4);
    this.lifting += (frame.lifting - this.lifting) * ease(4);
    this.rolling += ((frame.rolling ?? 0) - this.rolling) * ease(6);
    this.rise += (frame.rise - this.rise) * ease(3);
    this.aside += (frame.right - this.aside) * ease(3);
    const { spin, effort, turning, lifting, rolling, rise, aside } = this;

    // Fast enough to blur, and never so fast that the blades seem to stand still.
    this.angle = (this.angle + dt * (frame.load > 0.01 ? 2.5 : 0) + dt * 26 * spin) % (Math.PI * 2);
    const power = Math.max(0, spin);
    this.power.value = power;
    this.time.value = (this.time.value + dt) % 600;
    for (const [i, { root, rotor, wash }] of motors.entries()) {
      rotor.rotation.z = i ? -this.angle : this.angle;
      wash.visible = !frame.still && !frame.dry && power > 0.04;
      // Whatever has to move the tail one way is blown out the other way.
      const side = i ? 1 : -1;
      root.rotation.x = clamp(
        TILT * rise - lifting * 0.35 - side * (turning * 0.12 - rolling * 0.14),
        TILT,
      );
      root.rotation.y = clamp(-turning * 0.2 - aside * 0.28, VEER);
    }

    const { stroke, flaps } = bend;
    if (frame.still) {
      stroke.value.set(0, 0, 0, 0);
      flaps.value.set(0, 0);
    } else {
      const lift = Math.min(1, frame.speed / 8);
      stroke.value.x = (stroke.value.x + dt * (0.8 + 4.2 * effort)) % (Math.PI * 2);
      stroke.value.y = 0.025 + 0.2 * effort;
      stroke.value.z = 0.1 * lift - 0.16 * rise + clamp(lifting * 0.2, 0.16) + GATHERS * frame.beat;
      // The tips are the last to go along when it rolls, and the trailing edges are what rolls it.
      stroke.value.w = clamp(turning * 0.15 - rolling * 0.07, 0.2);
      const nose = clamp(lifting * 0.16, 0.12) + 0.05 * rise;
      const bank = clamp(turning * 0.1 + rolling * 0.07, 0.18);
      flaps.value.set(nose + bank, nose - bank);
    }
    if (stirring) {
      stirs(bend, stirring);
      showSkin(this.skin, stirring.life, stirring.manner, stirring.dark);
    }

    if (frame.livery) this.coat.show(dt, frame.livery, frame.still);
    if (frame.growth) showCrust(this.crust, frame.growth);

    this.eye.update(dt, frame.lit, frame.eye ?? null);
    helm.steer(dt, frame, frame.still);
    if (!frame.pilot) pilot.leave();
    else if (frame.still) pilot.sit(dt, helm.handles, 0, 0, frame.gaze);
    else pilot.sit(dt, helm.handles, turning * 0.09, lifting * -0.08, frame.gaze);
  }

  dispose(): void {
    this.render.remove(this.root);
    this.pilot.dispose();
    this.eye.dispose();
    this.coat.dispose();
    this.root.clear();
    for (const material of [
      this.hull,
      this.stiff,
      this.inside,
      this.cloth,
      this.lit,
      this.dark,
      this.stream,
    ])
      material.dispose();
  }
}

const clamp = (value: number, most: number) => Math.max(-most, Math.min(most, value));

/** What the cabin needs to know for one frame. */
export interface CabinFrame {
  /** Where the pilot looks and how the hull lies, in world axes. */
  readonly eye: Quaternion;
  readonly hull: Quaternion;
  /** The pilot's head, in the hull's own frame. */
  readonly seat: Vector3;
  readonly forward: number;
  readonly right: number;
  readonly rise: number;
  readonly stick?: Stick | null;
  /** Metres of sea over the canopy. Negative in the open air. */
  readonly depth: number;
  /** Light of the hour, from 0 to 1. */
  readonly daylight: number;
  readonly powered: boolean;
  readonly lights: boolean;
  /** They are on their way out, or into a dock. */
  readonly leaves: boolean;
  /** Height of water inside, in the hull's frame, or null when it is dry. */
  readonly flood: number | null;
  /** That water is laid over the whole picture afterwards, and only has to know where the glass is. */
  readonly filled: boolean;
  readonly still: boolean;
  readonly elapsed: number;
  /** How close a swell is, or how much of one the wings have, from 0 to 1. */
  readonly gather: number;
  readonly stirring?: Stirring | null;
  readonly livery?: Livery | null;
  /** What grows on it. */
  readonly growth?: Growth | null;
}

/** Seconds that a cabin drips after the last of the water is out of it. */
const DRIPS = 5;

/** Only the turn in a place, for what a light needs to know. */
const turnOf = (m: readonly number[]) => [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];

const LIGHT = `
  uniform vec3 above;
  uniform vec3 below;
  uniform vec3 sun;
  uniform vec3 screen;
  uniform float ripple;
  uniform float time;
  varying vec3 vTint;
  varying vec3 vOut;
  varying vec3 vAt;
  vec3 lit(vec3 normal) {
    vec3 light = mix(below, above, 0.5 + 0.5 * normal.y);
    light += sun * max(0.0, dot(normal, normalize(vec3(-0.35, 0.85, 0.4))));
    // Bent sunlight wanders over whatever faces up, and fades out a few metres down.
    vec2 p = vAt.xz * 5.0;
    float web = sin(p.x * 1.7 + time * 1.3 + 1.9 * sin(p.y * 1.3 - time * 0.9));
    web += sin(p.y * 1.9 - time * 1.1 + 1.7 * sin(p.x * 1.1 + time * 0.7));
    light += above * ripple * pow(max(0.0, 1.0 - abs(web) * 0.75), 3.0) * max(0.0, normal.y);
    vec3 to = vec3(0.0, 0.3, -0.58) - vAt;
    float d = length(to);
    return light + screen * (0.2 + 0.8 * max(0.0, dot(normal, to / d))) * 0.085 / (0.05 + d * d);
  }`;
const vertexShader = `
  #ifdef WINGS
    ${flex}
  #endif
  varying vec3 vTint;
  varying vec3 vOut;
  varying vec3 vAt;
  uniform mat3 place;
  uniform vec3 pivot;
  #ifdef WINGS
    attribute float coat;
    varying float vCoat;
  #endif
  void main() {
    #ifdef WINGS
      vCoat = coat;
    #endif
    #ifdef USE_COLOR
      vTint = color;
    #else
      vTint = vec3(1.0);
    #endif
    vOut = place * normal;
    vAt = pivot + place * position;
    vec3 stands = position;
    #ifdef WINGS
      stands.y += wingLift(position.xz);
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * vec4(stands, 1.0);
  }`;

/** What comes through the lining at the very last, from where the wings are joined to it. */
const LINING = `
  void aliveLining(vec3 at, inout vec3 paint, inout vec3 light) {
    float come = smoothstep(0.45, 1.0, alive.y);
    if (come <= 0.0 || abs(at.x) < 0.5) return;
    vec2 root = vec2(0.5 - at.z, at.y + 0.06);
    float blur = max(fwidth(root.x) + fwidth(root.y), 1e-4);
    float wander = aliveDrifts(root * 5.0 + at.x * 3.0 + alive.z * 13.0).x;
    float far = length(root);
    float turn = atan(root.y, root.x) / 6.2832 + 0.06 * wander + 0.5;
    float vein = max(aliveVein(turn, far, 15.0, 0.1, 0.006, 1.9 * come, blur),
      0.6 * aliveVein(turn + 0.02 * wander, far, 37.0, 0.4, 0.004, 1.9 * come, blur));
    vein *= smoothstep(0.5, 0.62, abs(at.x));
    paint *= mix(vec3(1.0), vec3(1.3) + 0.8 * aliveHue, 0.5 * vein);
    light += aliveHue * vein * 0.16 * alive.w;
  }`;

/** The cabin round the pilot. It is lit by the water outside, and in the deep by its own screen. */
export class MantaCabin {
  private readonly root = new Group();
  private readonly shared = {
    above: { value: new Color(1, 1, 1) },
    below: { value: new Color(0.4, 0.4, 0.4) },
    sun: { value: new Color(0, 0, 0) },
    ripple: { value: 0 },
    time: { value: 0 },
    /** How much of the sea is still on the glass, for how long it has run, and the light on it. */
    beads: { value: 0 },
    ran: { value: 0 },
    day: { value: 1 },
  };
  private readonly glowing = { value: new Color(0, 0, 0) };
  private readonly materials: Material[] = [];
  /** Its wings hold still for whoever sits between them, but for what they do by themselves. */
  private readonly bend = bendUniforms();
  private readonly skin = skinUniforms();
  private readonly coat = new CoatOfPaint();
  private readonly crust = crustUniforms();
  private readonly lamps = flexible(
    new MeshBasicMaterial({ vertexColors: true, fog: false }),
    this.bend,
  );
  private readonly helm: MantaHelm;
  /** What a pilot presses and throws in there. */
  readonly switches: MantaSwitches;
  /** Whatever moves in there, and how that stands by now for the light on it. */
  private readonly places: { readonly mesh: Mesh; readonly place: { value: unknown } }[] = [];
  /** What the pilot has hold of. */
  readonly handles: Handles;
  private readonly water: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly pane: ShaderMaterial;
  private drips = 0;
  private readonly screen = new HelmScreen();
  private readonly dials = new MantaDials();
  private readonly hud = new MantaHud();
  private shown = false;
  private submerged = false;

  constructor(
    private readonly render: Render & Pick<GameServices['render'], 'setCockpit'>,
    parts: MantaParts = mantaParts(),
  ) {
    const { root } = this;
    root.name = 'manta-cabin';
    const outside = this.paint({ value: new Color(0, 0, 0) }, 'wings');
    const inside = this.paint(this.glowing, 'lining');
    const glass = (this.pane = this.canopy());
    root.add(new Mesh(parts.hull, outside), new Mesh(parts.tub, inside));
    root.add(new Mesh(parts.glow, this.lamps));
    const moving = (geometry: BufferGeometry, pivot: Vector3): Mesh => {
      const material = this.paint(this.glowing);
      (material.uniforms['pivot'] ?? { value: null }).value = pivot;
      const mesh = new Mesh(geometry, material);
      this.places.push({ mesh, place: material.uniforms['place'] ?? { value: null } });
      return mesh;
    };
    this.helm = new MantaHelm(root, (pivot) => moving(parts.column, pivot));
    this.switches = new MantaSwitches(root, moving);
    this.handles = { ...this.helm.handles, switches: this.switches.grasps };
    const dash = new MeshBasicMaterial({ map: this.screen.texture, toneMapped: false });
    this.materials.push(dash, this.lamps);
    root.add(new Mesh(parts.screen, dash), new Mesh(this.dials.geometry, this.print()));
    this.water = new Mesh(waterline(), this.surface());
    this.water.renderOrder = 1;
    this.water.visible = false;
    const pane = new Mesh(parts.glass, glass);
    pane.renderOrder = 2;
    root.add(this.water, pane, this.hud.mesh);
    root.traverse((child) => (child.frustumCulled = false));
  }

  private paint(screen: { value: Color }, part?: 'wings' | 'lining'): ShaderMaterial {
    const wings = part === 'wings';
    const material = new ShaderMaterial({
      defines: wings ? { WINGS: '' } : {},
      uniforms: {
        ...this.shared,
        ...(part && this.skin),
        ...(wings && { ...this.bend, ...this.coat.uniforms, ...this.crust }),
        screen,
        place: { value: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]) },
        pivot: { value: new Vector3() },
      },
      vertexColors: true,
      vertexShader,
      fragmentShader: `${LIGHT}${wings ? solarFilm : ''}${part ? aliveSkin : ''}${part === 'lining' ? LINING : ''}${wings ? `varying float vCoat;\n${coatHull}${crustOn}` : ''}
        void main() {
          vec3 tint = vTint;
          vec3 own = vec3(0.0);
          ${wings ? overHull('vAt', 'vOut.y', 'tint', 'own') : part ? 'aliveLining(vAt, tint, own);' : ''}
          gl_FragColor = vec4(tint * lit(normalize(vOut)) + own, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.materials.push(material);
    return material;
  }

  /** Faces of the dials with their hands, the card of the compass, and the words on the panels. */
  private print(): ShaderMaterial {
    const material = new ShaderMaterial({
      uniforms: {
        ...this.shared,
        screen: this.glowing,
        sheet: { value: this.dials.sheet },
        turned: { value: this.dials.turned },
      },
      defines: { HANDS: HAND_COUNT },
      transparent: true,
      side: DoubleSide,
      vertexShader: `
        attribute float hand;
        uniform mat4 turned[HANDS];
        varying vec3 vOut;
        varying vec3 vAt;
        varying vec2 vUv;
        void main() {
          mat4 turn = turned[int(hand + 0.5)];
          vec4 at = turn * vec4(position, 1.0);
          vOut = mat3(turn) * normal;
          vAt = at.xyz;
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * at;
        }`,
      fragmentShader: `${LIGHT}
        uniform sampler2D sheet;
        varying vec2 vUv;
        void main() {
          vec4 ink = texture2D(sheet, vUv);
          if (ink.a < 0.02) discard;
          // A little light comes through the print, or nobody could read it in the deep.
          gl_FragColor = vec4(ink.rgb * (lit(normalize(vOut)) + 0.3 * screen), ink.a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.materials.push(material);
    return material;
  }

  /** Almost nothing at its middle, a bright edge, and drops running down it just after it leaves the sea. */
  private canopy(): ShaderMaterial {
    const material = new ShaderMaterial({
      uniforms: this.shared,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: `
        varying vec3 vOut;
        varying vec3 vAt;
        varying vec3 vView;
        void main() {
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          vOut = normalMatrix * normal;
          vAt = position;
          vView = view.xyz;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        uniform vec3 above;
        uniform vec3 sun;
        uniform float beads, ran, day;
        varying vec3 vOut;
        varying vec3 vAt;
        varying vec3 vView;
        float hash(vec3 p) { return fract(sin(dot(p, vec3(41.3, 289.1, 113.7))) * 43758.5); }
        // Drops of many sizes, cut by the glass out of a space full of round ones. So they lie in
        // no rows, and do not crowd together where the canopy narrows to the nose. Gives how much
        // of one is here, and how high up on it.
        vec2 dropAt(float side, float wet) {
          vec3 q = vAt / side;
          q.y += ran * (0.15 + 1.5 * pow(hash(vec3(floor(q.xz), side)), 4.0));
          vec3 id = floor(q);
          vec3 own = vec3(hash(id), hash(id + 7.0), hash(id + 13.0));
          float size = (0.1 + 0.2 * own.x * own.x) * smoothstep(0.0, 0.2, wet - hash(id + 29.0));
          vec3 off = (fract(q) - 0.5 - 0.44 * (own - 0.5)) * vec3(1.0, 0.8, 1.0);
          float r = length(off) / max(size, 0.001);
          return vec2(1.0 - smoothstep(0.75, 1.0, r), off.y / max(size, 0.001));
        }
        void main() {
          vec3 to = normalize(-vView);
          float rim = pow(1.0 - abs(dot(normalize(vOut), to)), 3.0);
          float alpha = 0.02 + 0.3 * rim;
          vec3 tint = above * (0.35 + 0.65 * rim) + sun * 0.1 * rim;
          if (beads > 0.0) {
            // The water leaves some of the glass long before the rest.
            float wet = beads * (0.72 + 0.3 * sin(vAt.x * 7.0 + 2.0 * sin(vAt.z * 4.3)) + 0.25 * sin(vAt.z * 9.1 + vAt.y * 5.0));
            vec2 large = dropAt(0.075, wet), small = dropAt(0.031, wet);
            vec2 one = large.x > small.x ? large : small;
            // A drop turns the view upside down: the sky is in its foot.
            tint = mix(tint, above * day * (1.1 - 0.85 * smoothstep(-0.8, 0.5, one.y)), one.x);
            alpha = mix(alpha, 0.5, one.x);
          }
          gl_FragColor = vec4(tint, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.materials.push(material);
    return material;
  }

  private surface(): ShaderMaterial {
    const material = new ShaderMaterial({
      uniforms: this.shared,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: `
        varying vec3 vAt;
        void main() {
          vAt = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 above;
        uniform float time;
        varying vec3 vAt;
        void main() {
          float wave = sin(vAt.x * 19.0 + time * 9.0) * sin(vAt.z * 15.0 - time * 11.0);
          gl_FragColor = vec4(above * vec3(0.35, 0.8, 0.85) * (0.8 + 0.5 * wave), 0.55 + 0.2 * wave);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.materials.push(material);
    return material;
  }

  show(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.render.setCockpit?.(on);
    if (on) {
      this.hud.wake();
      this.render.add(this.root, 'viewmodel');
    } else this.render.remove(this.root);
  }

  private readonly stands = new Matrix4();
  private readonly inverse = new Quaternion();
  update(dt: number, frame: CabinFrame, readings: Readings): void {
    if (!this.shown) return;
    const { root, shared } = this;
    this.inverse.copy(frame.eye).invert();
    root.quaternion.copy(this.inverse).multiply(frame.hull);
    root.position.copy(frame.seat).negate().applyQuaternion(root.quaternion);

    // Red goes first and then the rest, as it does in the water outside.
    const deep = Math.max(0, frame.depth);
    const wet = frame.depth > 0;
    shared.above.value
      .setRGB(Math.exp(-deep * 0.13), Math.exp(-deep * 0.045), Math.exp(-deep * 0.04))
      .multiplyScalar(wet ? 1.2 : 1.05);
    shared.above.value.r += 0.02;
    shared.above.value.g += 0.045;
    shared.above.value.b += 0.055;
    shared.below.value.copy(shared.above.value).multiplyScalar(0.34);
    shared.sun.value.setRGB(1, 0.94, 0.8).multiplyScalar(wet ? 0.5 * Math.exp(-deep * 0.3) : 1.1);
    shared.ripple.value = wet && !frame.still ? 1.5 * Math.exp(-deep * 0.17) : 0;
    shared.time.value = frame.still ? 0 : frame.elapsed;
    const dim = frame.powered ? 1 : 0.06;
    this.glowing.value.setRGB(0.2, 0.92, 0.86).multiplyScalar(dim * (1 + 0.5 * frame.gather));
    if (frame.livery) this.coat.show(dt, frame.livery, frame.still);
    if (frame.growth) showCrust(this.crust, frame.growth);
    const { stirring } = frame;
    this.lamps.color.setScalar(dim * (1 + 0.8 * frame.gather));
    if (stirring) {
      const { bend } = this;
      bend.stroke.value.set(0, 0, 0, 0);
      bend.flaps.value.set(0, 0);
      stirs(bend, stirring);
      showSkin(this.skin, stirring.life, stirring.manner, stirring.dark);
    }

    if (this.submerged && !wet) {
      shared.beads.value = 1;
      shared.ran.value = 0;
    }
    this.submerged = wet;
    if (shared.beads.value > 0) {
      shared.beads.value = wet ? 0 : Math.max(0, shared.beads.value - dt * 0.2);
      if (!frame.still) shared.ran.value += dt;
    }
    shared.day.value = 0.12 + 0.88 * frame.daylight;

    this.helm.steer(dt, frame, frame.still);
    this.switches.update(dt, frame);
    for (const { mesh, place } of this.places) {
      mesh.updateMatrix();
      const m = this.stands.copy(mesh.matrix);
      if (mesh.parent && mesh.parent !== root) m.premultiply(mesh.parent.matrix);
      place.value = turnOf(m.elements);
    }

    this.water.visible = frame.flood !== null && !frame.filled;
    this.drips = frame.flood !== null ? DRIPS : Math.max(0, this.drips - dt);
    this.pane.depthWrite = frame.filled && this.drips > 0;
    if (frame.flood !== null && this.water.visible) level(this.water.geometry, frame.flood);
    this.screen.draw(dt, readings);
    const day = frame.daylight * Math.exp(-deep * 0.03);
    this.hud.update(dt, readings, frame.hull, frame.powered, day);
    const nervous = frame.still ? 0 : (stirring?.manner.uneasy ?? 0);
    this.dials.update(
      dt,
      readings,
      frame.hull,
      frame.still,
      nervous * Math.sin(frame.elapsed * 23),
    );
  }

  dispose(): void {
    this.show(false);
    this.root.clear();
    this.water.geometry.dispose();
    this.switches.dispose();
    this.screen.dispose();
    this.dials.dispose();
    this.hud.dispose();
    this.coat.dispose();
    for (const material of this.materials) material.dispose();
  }
}

const ROWS = 15;
/** A sheet across the cabin, cut to its shape at whatever height the water stands. */
function waterline(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(ROWS * 2 * 3), 3));
  const index: number[] = [];
  for (let row = 0; row + 1 < ROWS; row++) {
    const a = row * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geometry.setIndex(index);
  return geometry;
}
function level(geometry: BufferGeometry, y: number): void {
  const position = geometry.getAttribute('position');
  for (let row = 0; row < ROWS; row++) {
    const along = 1.27 - (row / (ROWS - 1)) * 1.86;
    const half = cabinHalf(along, y);
    position.setXYZ(row * 2, -half, y, -along);
    position.setXYZ(row * 2 + 1, half, y, -along);
  }
  position.needsUpdate = true;
}

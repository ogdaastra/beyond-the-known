import {
  AddEquation,
  CustomBlending,
  DoubleSide,
  MathUtils,
  Mesh,
  OneFactor,
  OneMinusDstColorFactor,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  ShaderMaterial,
  Vector3,
  ZeroFactor,
  type BufferGeometry,
  type Texture,
} from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type OwnEyes,
  type RenderService,
  type Vec3,
} from '../contracts';
import { glareOf } from '../rendering/eyelids';
import { faceCorner, faceLight, Lids, OwnFace } from './own-face';

/** Metres from their eyes to the glass, and to where their eyes seem to be behind it. */
const GLASS = 0.078;
const BEHIND = 2 * GLASS;
/** Half of the width and the height of what can be seen of their face, in metres. */
const [WIDE, HIGH] = [0.062, 0.031];
/** The glass is not quite flat, and makes them a little larger. */
const LARGER = 1.25;
/** The most that they add to what is behind the glass. */
const FAINT = 0.34;
/** Seconds that they take to show up, and to go. */
const [COMES, GOES] = [0.07, 0.45];
/** How far somebody closes their eyes against a light. */
const SQUINT = 0.2;

/** Seconds between two looks at whether anything stands before the light, and how far those go. */
const LOOKS = 0.12;
const SHADE = 260;
/** Metres of sea after which a third of the sun is left. */
const MURK = 6;
/** How much of a lamp the day takes away. */
const PALE = 0.8;

/** Which way the sun is. From under water it stands higher than it does. */
function sunFrom([x, y, z]: Vec3, wet: boolean): Vec3 {
  if (!wet) return [x, y, z];
  const [a, b] = [x / 1.33, z / 1.33];
  return [a, Math.sign(y) * Math.sqrt(1 - a * a - b * b), b];
}

/** The pane of the mask, as far as it matters here. */
export interface WornPane {
  readonly mesh: Mesh;
  readonly worn: number;
}

/**
 * Their own eyes, on the inside of the glass of their mask. They are always there, and only show when
 * a light shines straight into them: a lamp that points at them, or the sun when they look into it.
 * Darkness alone, their own lamp and whatever only glows do nothing.
 */
export class MaskEyes implements GameSystem {
  readonly id = 'mask-eyes';
  readonly order = SYSTEM_ORDER.render - 1;
  private readonly face = new OwnFace();
  private readonly lids = new Lids();
  private render: RenderService | null = null;
  private services: GameServices | null = null;
  /** Where the light comes from, in the world, and whether nothing stands before it. */
  private readonly towards = new Vector3();
  private clear = false;
  private lookIn = 0;
  /** Metres of sea over their eyes. */
  private deep = 0;
  private strength = 0;
  private readonly uniforms = {
    image: { value: null as Texture | null },
    strength: { value: 0 },
  };
  private readonly way = { value: new Vector3(0, 0, -1) };
  private readonly look = new ShaderMaterial({
    uniforms: { way: this.way, shut: this.lids.shut, map: this.face.map },
    side: DoubleSide,
    toneMapped: false,
    vertexShader: `
      ${faceCorner}
      varying vec3 at, out_;
      void main() {
        out_ = normal;
        at = corner();
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 way;
      varying vec3 at, out_;
      ${faceLight}
      void main() {
        // Their lashes, in a corner of the picture. So close and so blurred they are only a dark fringe.
        if (min(spot.x, spot.y) > 0.813) discard;
        vec3 paint = painted();
        vec3 n = normalize(out_) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 eye = normalize(cameraPosition - at);
        gl_FragColor = vec4(sqrt((0.05 * paint + 2.4 * under(paint, n, eye, way)) * vec3(1.0, 0.95, 0.88)), 1.0);
      }`,
  });
  private readonly film = new ShaderMaterial({
    uniforms: this.uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    // Light on top of light. Before anything pale there is nothing left of it. Whoever tells what is
    // held from the world by how solid it is goes on doing so.
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneMinusDstColorFactor,
    blendDst: OneFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
    vertexShader: `
      varying vec2 at;
      void main() {
        at = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D image;
      uniform float strength;
      varying vec2 at;
      // They are far too close to be sharp.
      vec3 soft(vec2 p) {
        vec3 sum = texture2D(image, p).rgb;
        float all = 1.0;
        for (int i = 0; i < 12; i++) {
          float turn = float(i) * 2.4;
          float far = sqrt((float(i) + 1.0) / 12.0);
          float share = 1.0 - 0.6 * far;
          sum += share * texture2D(image, p + 0.017 * far * vec2(cos(turn), 2.0 * sin(turn))).rgb;
          all += share;
        }
        return sum / all;
      }
      void main() {
        // It is a mirror, and both sides of the glass are.
        vec2 p = vec2(1.0 - at.x, at.y);
        vec3 seen = 0.8 * soft(p) + 0.2 * soft(p + vec2(0.008, 0.016));
        // The dim parts of a face are lost in it. Their eyes and what is round them are what stays.
        seen *= seen;
        seen = mix(seen, vec3(dot(seen, vec3(0.36, 0.54, 0.1))), 0.35);
        vec2 off = (at - 0.5) * 2.0;
        vec2 one = vec2(abs(off.x) - 0.52, off.y - 0.02) * vec2(1.0, 0.8);
        float edge = 1.0 - smoothstep(0.1, 0.48, length(one));
        gl_FragColor = vec4(seen * edge * strength, 1.0);
      }`,
  });
  private readonly sheet = new Mesh(
    new PlaneGeometry(WIDE * LARGER, HIGH * LARGER).translate(0, 0, -GLASS),
    this.film,
  );
  private readonly root = new Scene();
  private readonly eyes = {
    root: this.root,
    // From where they seem to look out of the glass, back into their own face.
    camera: new PerspectiveCamera(
      2 * MathUtils.radToDeg(Math.atan(HIGH / BEHIND)),
      WIDE / HIGH,
      0.02,
      0.5,
    ),
    image: this.uniforms.image,
    light: { level: 0, from: new Vector3() },
    shown: false as boolean,
  } satisfies OwnEyes;
  private built: BufferGeometry | null = null;

  constructor(
    private readonly pane: () => WornPane | null,
    /** How afraid they are, from 0 to 1. */
    private readonly fear: () => number,
  ) {
    const { camera } = this.eyes;
    camera.position.set(0, 0, -BEHIND);
    camera.lookAt(0, 0, 0);
    this.sheet.name = 'mask-eyes';
    this.sheet.visible = this.sheet.frustumCulled = false;
  }

  init(services: GameServices): void {
    this.services = services;
    this.render = services.render;
    const lens = this.pane()?.mesh;
    if (!lens) return;
    // It lies on the glass and goes where that goes, under whatever is wet on it.
    this.sheet.renderOrder = lens.renderOrder - 0.5;
    this.sheet.layers.mask = lens.layers.mask;
    lens.parent?.add(this.sheet);
  }

  update(dt: number): void {
    const { render, services, face, eyes, sheet, uniforms } = this;
    if (!render?.setOwnEyes) return;
    const worn = this.pane()?.worn ?? 0;
    if (worn > 0.5) face.ask(render.assets);
    if (face.geometry && !this.built) {
      this.built = face.geometry;
      const head = new Mesh(face.geometry, this.look);
      head.frustumCulled = false;
      this.root.add(head);
    }
    render.setOwnEyes(this.built && worn > 0.5 ? eyes : null);
    if (!services || services.clock.paused) return;
    const fear = MathUtils.clamp(this.fear(), 0, 1);
    this.lids.update(dt, fear);
    const level = worn > 0.5 ? this.lit(dt, services) * MathUtils.smoothstep(worn, 0.5, 1) : 0;
    const { shut } = this.lids;
    shut.value += SQUINT * level * (1 - fear) * (1 - Math.max(0, shut.value));
    if (level > 0) {
      const { quaternion } = services.render.camera;
      AIM.copy(this.towards).applyQuaternion(TURN.copy(quaternion).invert());
      // From the side more than it is, because all of what they see is in front of them.
      AIM.set(1.7 * AIM.x, 1.7 * AIM.y + 0.12, AIM.z);
      const first = this.strength < 0.02 ? 1 : 1 - Math.exp(-dt / 0.12);
      this.way.value.lerp(AIM, first).normalize();
    }
    const quick = 1 - Math.exp(-dt / (level > this.strength ? COMES : GOES));
    this.strength += (level - this.strength) * quick;
    eyes.shown = sheet.visible = this.strength > 0.01 && !!this.built;
    uniforms.strength.value = FAINT * this.strength;
  }

  /** How much light gets straight into their eyes, from 0 to 1. `towards` is where it comes from. */
  private lit(dt: number, { render, physics, world, sky }: GameServices): number {
    const { towards } = this;
    const { light } = this.eyes;
    const { x, y, z } = render.camera.position;
    const eye: Vec3 = [x, y, z];
    const daylight = sky?.daylight ?? 1;
    let level = light.level * (1 - PALE * daylight);
    light.level = 0;
    this.lookIn -= dt;
    const looks = this.lookIn <= 0;
    if (looks) this.deep = world.sampleWater(eye).depth;
    let far = SHADE;
    if (level > 0) {
      towards.copy(light.from).sub(render.camera.position);
      // The lamp is a part of something solid, whose shape for this is a good deal rounder than it is.
      far = Math.max(0.1, towards.length() - 1.4);
      towards.normalize();
    }
    if (sky) {
      const sun = sunFrom(sky.sun, this.deep > 0);
      const look = render.camera.getWorldDirection(AIM).toArray();
      const { cloud } = sky;
      const glare = glareOf(look, { sun, daylight, cloud }) * Math.exp(-this.deep / MURK);
      if (glare > level) {
        level = glare;
        far = SHADE;
        towards.fromArray(sun);
      }
    }
    if (level < 0.01) {
      // The next light is looked at the moment it comes.
      this.lookIn = 0;
      return 0;
    }
    if (looks) {
      this.lookIn = LOOKS;
      this.clear = !physics.raycast(eye, towards.toArray(), far, ['terrain', 'static', 'built']);
    }
    return this.clear ? level : 0;
  }

  dispose(): void {
    this.render?.setOwnEyes?.(null);
    this.sheet.removeFromParent();
    this.sheet.geometry.dispose();
    this.film.dispose();
    this.look.dispose();
    this.face.dispose();
    this.render = this.services = null;
  }
}
const AIM = new Vector3();
const TURN = new Quaternion();

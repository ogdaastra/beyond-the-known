import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Matrix4,
  Mesh,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Vec2,
  type Vec3,
} from '../contracts';
import { bedAt, fabricatorSize, sheetAt, sheetSize } from './fabricator-shape';
import type { Frame } from './moving-room';
import type { Plate } from './printer';
import type { Sheet } from './standing-sheet';

/** Where a fabricator stands. */
export interface Site {
  /** What it stands in, which may be a vehicle under way. */
  readonly frame: Frame;
  /** The floor under its middle, in there. */
  readonly at: Vec3;
  /** Radians about the upright from +X to where its front looks, in there. */
  readonly angle: number;
  /** Where it lays down what it makes. */
  readonly plate: Plate;
}
export function fabricatorSite(frame: Frame, at: Vec3, angle: number): Site {
  const [x, y, z] = bedAt;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const bed: Vec3 = [at[0] + cos * x + sin * z, at[1] + y, at[2] - sin * x + cos * z];
  return { frame, at, angle, plate: { frame, at: bed, angle, head: 'rails' } };
}

/** Whoever draws on the sheet, or null while it is not before the eye. `density` as `StandingSheet`. */
export type Canvas = (sheet: Sheet | null, density: number) => void;

const [WIDE, HIGH] = sheetSize;
/** Pixels on it for each metre, in heights of the window: as many as are seen from an arm's length. */
const DENSITY = 0.78;
/** Seconds for the light to come up out of its slot, and to sink back into it. */
const [RISE, SINK] = [0.3, 0.2];
/** A corner that is not this far before the eye, in metres, has no place on the window. */
const BEFORE = 0.12;
/** How much of the view the sheet may fill before some of it counts as out of view. */
const ROOM = 0.96;

const Y = new Vector3(0, 1, 0);
const one = new Vector3(1, 1, 1);

/** The light that stands in the frame of the machine, from the slot at its foot. */
function curtain() {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([0, 0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1], 3),
  );
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  const uniforms = { power: { value: 0 }, rise: { value: 0 }, seconds: { value: 0 } };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
    toneMapped: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 at;
      void main() {
        at = position.zy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float power, rise, seconds;
      varying vec2 at;
      void main() {
        float rays = 0.82 + 0.18 * sin(at.x * 34.0 + sin(at.x * 11.0 + seconds * 0.6) * 2.0);
        float light = (0.05 + 0.5 * exp(-at.y * 17.0)) * rays;
        float side = 1.0 - smoothstep(0.94, 1.0, abs(at.x));
        float edge = smoothstep(rise, rise - 0.12, at.y) + 0.4 * exp(-pow((at.y - rise) * 26.0, 2.0)) * step(rise, 0.99);
        gl_FragColor = vec4(mix(vec3(0.72, 1.0, 0.98), vec3(0.2, 0.9, 0.82), smoothstep(0.0, 0.3, at.y)), light * side * edge * power);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'fabricator-light';
  mesh.position.set(sheetAt[0] - 0.012, sheetAt[1] - HIGH / 2 - 0.012, 0);
  mesh.scale.set(1, HIGH + 0.02, WIDE / 2 + 0.01);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/**
 * The hologram in the frame of a fabricator. It stands upright in there and looks straight out,
 * like a picture on the wall, and never turns or comes after anybody.
 */
export class WallProjector implements GameSystem {
  readonly id = 'wall-projector';
  // Once the camera is where it stays for this frame, or the sheet would slide about in its frame.
  readonly order = SYSTEM_ORDER.render - 0.5;
  private services: GameServices | null = null;
  private site: Site | null = null;
  private canvas: Canvas | null = null;
  private wanted = false;
  /** Whether its light is down, so that what stands behind it can be seen, and how far that is. */
  dim = false;
  private dimmed = 0;
  /** How far the light has come up, from 0 to 1. */
  private rise = 0;
  private seconds = 0;
  /** How far the sheet sticks out of the view, to the right and down, in halves of it. */
  private readonly beyond: [number, number] = [0, 0];

  private readonly root = new Group();
  private readonly light = curtain();
  private readonly eye = new Vector3();
  private readonly aim = new Vector3();
  private readonly spot = new Vector3();
  private readonly place = new Vector3();
  private readonly turn = new Quaternion();
  private readonly back = new Matrix4();
  private readonly clip = new Matrix4();
  /** Right, down and towards the reader, from its upper left corner, at the machine. */
  private readonly pose = new Matrix4()
    .makeBasis(new Vector3(0, 0, -1), new Vector3(0, -1, 0), new Vector3(1, 0, 0))
    .setPosition(sheetAt[0], sheetAt[1] + HIGH / 2, sheetAt[2] + WIDE / 2);

  constructor(private readonly still: () => boolean) {}

  init(services: GameServices): void {
    this.services = services;
    this.root.name = 'wall-projector';
    this.root.visible = false;
    this.root.add(this.light.mesh);
    services.render.add(this.root, 'world');
  }

  show(site: Site, canvas: Canvas): void {
    this.site = site;
    this.canvas = canvas;
    this.wanted = true;
    this.dimmed = Number(this.dim);
    this.beyond[0] = this.beyond[1] = 0;
  }

  hide(): void {
    this.wanted = false;
  }

  /** Metres from the eye to the front of a machine, over the floor. */
  distance(site: Site): number {
    if (!this.services) return Infinity;
    this.watch(this.services, site);
    const { x, z } = this.eye;
    return Math.hypot(
      Math.max(0, x - fabricatorSize.front),
      Math.max(0, Math.abs(z) - fabricatorSize.half),
    );
  }

  /** Radians from the way that they look to the nearest part of its hologram. */
  away(site: Site): number {
    const { services, eye, aim, spot } = this;
    if (!services) return Math.PI;
    this.watch(services, site);
    // Where they look on the wall that it hangs on. Whoever looks along that sees none of it.
    const far = Math.min(20, (eye.x - sheetAt[0]) / Math.max(0.01, -aim.x));
    spot.copy(aim).multiplyScalar(far).add(eye);
    spot.set(
      sheetAt[0],
      MathUtils.clamp(spot.y, sheetAt[1] - HIGH / 2, sheetAt[1] + HIGH / 2),
      MathUtils.clamp(spot.z, -WIDE / 2, WIDE / 2),
    );
    return spot.sub(eye).angleTo(aim);
  }

  /** How hard the view has to turn, to the right and down, to have all of the sheet in it. */
  over(): Vec2 {
    return this.beyond;
  }

  /** Where the eye is at a machine, and which way it looks there. */
  private watch({ render }: GameServices, site: Site): void {
    const { eye, aim, back, turn, place } = this;
    this.stand(site);
    back.compose(place, turn, one).invert();
    eye.copy(render.camera.position).applyMatrix4(back);
    aim.set(0, 0, -1).applyQuaternion(render.camera.quaternion).transformDirection(back);
  }

  /** Its own +X is out from the front, and its +Z along it. */
  private stand({ frame, at, angle }: Site): void {
    this.place
      .set(...at)
      .applyQuaternion(frame.turn)
      .add(frame.position);
    this.turn.setFromAxisAngle(Y, angle).premultiply(frame.turn);
  }

  update(dt: number): void {
    const { services, site, root, light } = this;
    if (!services || !site) return;
    const still = this.still();
    const step = still ? 1 : dt / (this.wanted ? RISE : SINK);
    this.rise = MathUtils.clamp(this.rise + (this.wanted ? step : -step), 0, 1);
    root.visible = this.rise > 0;
    if (!root.visible && !this.wanted) {
      this.site = this.canvas = null;
      return;
    }
    this.stand(site);
    root.position.copy(this.place);
    root.quaternion.copy(this.turn);
    root.updateMatrixWorld(true);
    this.seconds += dt;
    this.dimmed += (Number(this.dim) - this.dimmed) * (still ? 1 : 1 - Math.exp(-14 * dt));
    light.uniforms.power.value = Math.min(1, this.rise * 2) * (1 - this.dimmed);
    light.uniforms.rise.value = this.rise * 1.12;
    light.uniforms.seconds.value = still ? 0 : this.seconds;
    this.draw(services.render);
  }

  private draw({ camera }: GameServices['render']): void {
    const { canvas, clip, pose, back, root, beyond } = this;
    if (!canvas) return;
    back.compose(camera.position, camera.quaternion, one).invert();
    clip.multiplyMatrices(camera.projectionMatrix, back).multiply(root.matrixWorld).multiply(pose);
    const { elements: e } = clip;
    let [left, right, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
    // Beside the machine some of it is behind them. The rest still hangs where it is.
    let [some, all] = [false, true];
    for (const x of [0, WIDE])
      for (const y of [0, HIGH]) {
        const w = e[3] * x + e[7] * y + e[15];
        some ||= w > BEFORE;
        all &&= w > BEFORE;
        const across = (e[0] * x + e[4] * y + e[12]) / w;
        const up = (e[1] * x + e[5] * y + e[13]) / w;
        [left, right] = [Math.min(left, across), Math.max(right, across)];
        [low, high] = [Math.min(low, up), Math.max(high, up)];
      }
    beyond[0] = all ? lean(left, right) : 0;
    beyond[1] = all ? -lean(low, high) : 0;
    canvas(some ? { width: WIDE, height: HIGH, clip: e } : null, DENSITY);
  }

  dispose(): void {
    this.services?.render.remove(this.root);
    this.light.mesh.geometry.dispose();
    this.light.mesh.material.dispose();
    this.services = null;
  }
}

/** Which way, and how hard, to go for all from `low` to `high` to lie within the view. */
function lean(low: number, high: number): number {
  const [under, over] = [Math.max(0, -ROOM - low), Math.max(0, high - ROOM)];
  // What is larger than the view is best in the middle of it.
  const off = under && over ? (low + high) / 2 : over - under;
  return Math.abs(off) < 0.01 ? 0 : MathUtils.clamp(off * 2.4, -0.8, 0.8);
}

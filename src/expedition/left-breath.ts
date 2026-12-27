import {
  Group,
  MathUtils,
  Matrix4,
  Object3D,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type IUniform,
} from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Handles,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { Pilot } from './pilot';
import { PilotShape } from './pilot-figure';
import { RoofAir, type Feel, type Pool } from './roof-air';
import { Silver } from './silver';

/** Water over rock that counts as a roof, in metres. Nearer the surface the swell washes it out. */
const UNDER = 0.4;
/** Metres from a pool at which somebody finds themselves in it, and how wide it has to be for that. */
const [FINDS, WIDE] = [5.5, 0.09];
/** Seconds in which they come and go there. */
const COMES = 0.5;
/** Metres within which the air feels somebody go by, and the pace that shakes it most. */
const [FEELS, HARD] = [2.6, 3.4];

/** Whoever breathes down there. */
export interface Diver {
  wears(): string | undefined;
  /** They are in the water themselves, and see it with their own eyes. */
  out(): boolean;
  /** Where the middle of a rail in that hand would be, as their eyes see it. */
  hand(side: 0 | 1, out: Matrix4): boolean;
  /** Everything else that moves the water: where it is, how large, and how much it moves of it. */
  passing(): readonly { readonly at: Vec3; readonly reach: number; readonly force: number }[];
  still(): boolean;
}

/**
 * What the explorer has breathed out under a roof of rock stays there, in silver pools that they can
 * see themselves in. Nothing says so. Their bubbles take it up there (`Breath`).
 */
export class LeftBreath implements GameSystem {
  readonly id = 'left-breath';
  /** After everything that moves their eyes. */
  readonly order = SYSTEM_ORDER.render - 0.3;
  readonly air: RoofAir;
  readonly silver: Silver;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private wet = false;
  private readonly root = new Group();
  private readonly shape: PilotShape;
  private self: Pilot | null = null;
  private cloth: ShaderMaterial | null = null;
  private power = 0;
  private level = 0;
  private lean = 0;
  private kick = 0;
  private known = false;
  private readonly stand = {
    seat: new Object3D(),
    grips: [new Object3D(), new Object3D()],
    soles: [new Object3D(), new Object3D()],
  } satisfies Handles;
  private readonly eye = new Vector3();
  private readonly last = new Vector3();
  private readonly gaze = new Quaternion();
  private readonly way = new Vector3();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private readonly turn = new Quaternion();
  private readonly tilt = new Quaternion();
  private readonly back = new Matrix4();
  private readonly part = new Matrix4();

  constructor(private readonly diver: Diver) {
    const feel: Feel = (x, y, z, reach, out) => {
      const { physics, world } = this.services ?? {};
      const hit = physics?.raycast([x, y, z], [0, 1, 0], reach, ['terrain']);
      // From the other side of it, a floor would be one as well.
      if (!hit || !world || hit.normal[1] > -0.05) return false;
      const { submerged, depth } = world.sampleWater([x, hit.point[1] - 0.03, z]);
      if (!submerged || depth < UNDER) return false;
      out.y = hit.point[1];
      [out.nx, out.ny, out.nz] = hit.normal;
      return true;
    };
    this.air = new RoofAir(feel, (x, z) => this.services?.world.firmAt?.(x, z) !== false);
    this.silver = new Silver(feel);
    this.shape = new PilotShape(() => diver.wears());
    this.root.name = 'left-breath-self';
    this.root.matrixAutoUpdate = false;
    this.root.add(this.stand.seat, ...this.stand.grips, ...this.stand.soles);
  }

  init(services: GameServices): void {
    this.services = services;
    // It takes on the colours of the sea as it is added, and the figure in it has the same.
    services.render.add(this.silver.mesh, 'effects');
    this.cloth = clothIn(this.silver.mesh.material.uniforms);
    this.self = new Pilot(this.root, this.cloth, this.shape);
    this.self.mesh.frustumCulled = false;
    this.off.push(
      services.bus.on('player:medium-changed', ({ medium, around }) => {
        this.wet = medium === 'water' && around === undefined;
      }),
      services.bus.on('save:loaded', () => {
        this.known = false;
      }),
    );
  }

  update(dt: number): void {
    const { services, air, silver, eye, last, gaze, diver, way } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    const { render, physics } = services;
    render.camera.updateMatrixWorld();
    render.camera.matrixWorld.decompose(eye, gaze, this.size);
    const pace = this.known ? Math.min(8, eye.distanceTo(last) / dt) : 0;
    last.copy(eye);
    this.known = true;
    const out = this.wet && diver.out();
    if (out) {
      if (pace > 0.35) air.disturb(eye, FEELS, Math.min(1, pace / HARD));
      // Their head is in it.
      air.disturb(eye, 0.3, 1);
    }
    for (const { at, reach, force } of diver.passing()) air.disturb(way.set(...at), reach, force);
    air.update(dt, eye);
    silver.update(dt, air.pools, eye, this.wet, diver.still(), physics);
    this.mirror(dt, out && silver.mesh.visible ? this.nearest() : null, pace);
  }

  /** The pool that they are most likely to look into. */
  private nearest(): Pool | null {
    const { eye, way, gaze, spot } = this;
    way.set(0, 0, -1).applyQuaternion(gaze);
    let found: Pool | null = null;
    let least = FINDS;
    for (const pool of this.air.pools) {
      if (pool.wide < WIDE || Math.abs(pool.x - eye.x) > FINDS || pool.y < eye.y) continue;
      const far = spot.set(pool.x, pool.y, pool.z).sub(eye).length();
      if (far >= least || spot.dot(way) < 0.3 * far) continue;
      least = far;
      found = pool;
    }
    return found;
  }

  private mirror(dt: number, pool: Pool | null, pace: number): void {
    const { root, silver, self } = this;
    const { render } = this.services ?? {};
    const was = this.power;
    this.power = MathUtils.clamp(was + (pool ? dt : -dt) / COMES, 0, 1);
    silver.mirrored.value = render?.setReflection ? this.power : 0;
    if (!render || !self) return;
    if (!this.power) {
      if (was) render.setReflection?.(null);
      return;
    }
    if (pool) this.level = pool.y - 0.01;
    // They hang in the world as they are, and are turned over by the skin of the water afterwards.
    root.matrix.identity();
    root.updateMatrixWorld(true);
    this.pose(dt, pace, self);
    root.matrix.makeScale(1, -1, 1).setPosition(0, 2 * this.level, 0);
    root.updateMatrixWorld(true);
    const { camera } = render;
    silver.within.value
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(root.matrix);
    render.setReflection?.({ root, image: silver.image, size: silver.size.value });
  }

  /** Afloat under their eyes. Whoever looks up lies back, and whoever makes way lies flat. */
  private pose(dt: number, pace: number, self: Pilot): void {
    const { stand, way, turn, eye, gaze, spot, back, part, size, diver } = this;
    const { seat, grips, soles } = stand;
    way.set(0, 0, -1).applyQuaternion(gaze);
    // Straight up there is no way ahead in the look, but there is one in the top of the head.
    const steep = Math.hypot(way.x, way.z) < 0.25;
    const pitch = Math.asin(MathUtils.clamp(way.y, -1, 1));
    if (steep) way.set(0, way.y > 0 ? -1 : 1, 0).applyQuaternion(gaze);
    const heading = Math.atan2(-way.x, -way.z);
    const flat = MathUtils.smoothstep(pace, 0.6, 3);
    const lean = MathUtils.lerp(
      MathUtils.clamp(pitch * 0.72, -0.5, 0.95),
      pitch * 0.5 - 0.75,
      flat,
    );
    const k = 1 - Math.exp(-dt / 0.3);
    this.lean += (lean - this.lean) * k;
    this.kick = (this.kick + dt * (1.5 + 5.5 * flat)) % (2 * Math.PI);
    seat.position.copy(eye);
    turn.setFromAxisAngle(UP, heading);
    seat.quaternion.copy(turn).multiply(this.tilt.setFromAxisAngle(ASIDE, this.lean));
    back.compose(eye, gaze, size.set(1, 1, 1));
    const beat = (0.07 + 0.16 * flat) * Math.sin(this.kick);
    for (const [i, side] of ([-1, 1] as const).entries()) {
      const [grip, sole] = [grips[i], soles[i]];
      if (!grip || !sole) continue;
      if (diver.hand(i ? 1 : 0, part)) {
        // Their own hands are seen through another lens than the rest. Here they hang closer to them.
        const { elements } = part;
        elements[12] *= 0.6;
        elements[13] -= 0.1;
        part.premultiply(back).decompose(grip.position, grip.quaternion, size);
        grip.scale.set(1, 1, 1);
        spot
          .set(side * 0.19, -0.3, 0.1)
          .applyQuaternion(seat.quaternion)
          .add(eye);
        grip.position.sub(spot).clampLength(0, 0.6).add(spot);
      } else {
        const scull = Math.sin(this.kick * 0.5 + side);
        grip.position
          .set(side * (0.44 + 0.03 * scull), -0.62 + 0.03 * scull, -0.08 + 0.05 * scull)
          .applyQuaternion(seat.quaternion)
          .add(eye);
        grip.quaternion.copy(seat.quaternion).multiply(HANGS);
      }
      sole.position
        .set(side * 0.13, -1.62 + 0.05 * Math.abs(beat), 0.2 + side * beat)
        .applyQuaternion(seat.quaternion)
        .add(eye);
      sole.quaternion.copy(seat.quaternion).multiply(TOES);
    }
    this.root.updateMatrixWorld(true);
    self.sit(dt, stand, 0, 0, gaze);
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    const { render } = this.services ?? {};
    render?.setReflection?.(null);
    render?.remove(this.silver.mesh);
    this.silver.dispose();
    this.self?.dispose();
    this.cloth?.dispose();
    this.shape.dispose();
    this.services = null;
  }
}

const UP = new Vector3(0, 1, 0);
const ASIDE = new Vector3(1, 0, 0);
/** A hand that hangs down with the back of it outwards, and a foot with its toes behind it. */
const HANGS = new Quaternion().setFromAxisAngle(ASIDE, -Math.PI / 2);
const TOES = new Quaternion().setFromAxisAngle(ASIDE, -0.9);

/** A suit in the light that comes down there. */
const clothIn = (sea: Readonly<Record<string, IUniform>>) =>
  new ShaderMaterial({
    name: 'roof-silver-self',
    uniforms: sea,
    vertexColors: true,
    toneMapped: false,
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 tint, faces;
      void main() {
        tint = color;
        #include <skinbase_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        faces = mat3(modelMatrix) * objectNormal;
        // It is turned over, and the light still comes from the side that they are lit from.
        faces.y = -faces.y;
        vec4 place = modelMatrix * vec4(transformed, 1.0);
        gl_Position = projectionMatrix * viewMatrix * place;
      }`,
    fragmentShader: /* glsl */ `
      #include <sea_optics>
      varying vec3 tint, faces;
      void main() {
        vec3 up = normalize(faces);
        // From over their head, and from one side more than from the other.
        float over = 0.45 + 0.3 * up.y + 0.75 * max(0.0, dot(up, vec3(0.74, 0.25, 0.62)));
        vec3 sea = seaHue(seaEyeDepth) + vec3(0.06, 0.085, 0.09);
        vec3 light = mix(sea, vec3(dot(sea, vec3(0.3, 0.4, 0.3))), 0.6) * over;
        light += seaGlowOn(cameraPosition, up, 0.4);
        gl_FragColor = vec4(min(vec3(1.0), (0.03 + sqrt(tint)) * light * 2.8), 1.0);
      }`,
  });

import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Vec3 } from '../contracts';
import { Forge } from './forge';
import type { Frame } from './moving-room';
import type { Plate } from './printer';
import type { Sheet } from './standing-sheet';

/** A machine with a projector in its hood: where it stands, and which way its front looks. */
export interface Site {
  /** What it stands in, which may be a vehicle under way. */
  readonly frame: Frame;
  /** The foot of the middle of its front, in there. */
  readonly at: Vec3;
  /** Radians about the upright from +X to where the front looks, in there. */
  readonly angle: number;
  /** Half of its width, in metres. */
  readonly half: number;
  /**
   * The hatches in its front that the projector comes out of, from `at`: how far out their face is,
   * how high their middle is, and how far each is to the side.
   */
  readonly hatch: { readonly face: number; readonly up: number; readonly aside: number };
  /** The side to use, when what is beside it cannot be felt for: 1 is towards its own +Z. */
  readonly side?: 1 | -1;
  /** Where it lays down what it makes. */
  readonly plate: Plate;
}

/** Whoever draws on the sheet. */
export interface Canvas {
  /** Null while it is not before the eye. */
  place(sheet: Sheet | null, density: number): void;
}

/**
 * Where the middle of the sheet hangs from, in metres: out from the front of the machine, up, and to
 * its side for each metre that the eye is away, so that the machine is always to be seen beside it.
 */
const ANCHOR = { out: 0.1, aside: 0.37, near: 0.26, far: 0.7 };
/** It hangs at the height that they look at, within these, and by the part of the machine that is. */
const [LOW, HIGH] = [1.15, 1.55];
const [HITHER, YON] = [-0.6, 0.2];
/** From there it comes towards them, and stops a metre away: at least this far, and at most. */
const REACH = { stop: 1, least: 0.28, most: 0.75 };
/** Whoever stands right at the machine has it hang this far off, further back than the front. */
const CLEAR = 0.9;
/** How much of the height of the view it fills, and how wide it is for its height. */
const FILL = 0.68;
const WIDE = 1.36;
/** A view that is narrower than this for its height has less room for it. */
const ASPECT = 1.78;
/** Metres from the eye that it is made for. Further off it grows no more, and only seems smaller. */
const SIZED = [0.5, 1.5] as const;
/** How much of the way to the eye it turns, to the side and up. */
const TOWARDS = { yaw: 0.25, pitch: 0.6 };
/** How quickly it comes after somebody who walks, and the metres short of its place where it rests. */
const FOLLOW = 7;
const THERE = 0.0006;
/**
 * How much of a glance after the pointer the sheet makes with the rest of the view. What is behind
 * it slides past it, and a button stays under the pointer that is on its way to it.
 */
const SHARE = 0.4;
/** Metres that it looks for the next wall, and that it wants to be free on its side. */
const FEEL = 2.6;
/** Metres that the head waits behind the shut hatch, and that it reaches out past it. */
const HEAD = { in: 0.1, out: 0.21 };
/** Radians that the hatch's flap swings up, hinged along its top. */
const SWING = 2.1;
/** Seconds for the head to come out, and for the sheet to leave it or go back. */
const [POP, SPREAD, FOLD] = [0.4, 0.34, 0.2];
const STEPS = 10;
/** A corner that is not this far before the eye, in metres, has no place in the view. */
const BEFORE = 0.12;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const solid = ['static'] as const;
const smooth = (t: number) => t * t * (3 - 2 * t);
/** How far through the part of a movement that runs from `from` to `to`. */
const part = (t: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (t - from) / (to - from)));
/** Goes a little too far and comes back, as a thing on a spring does. */
const spring = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

/** Whoever opens a machine twice describes it twice. */
const same = (a: Site, b: Site) =>
  a === b || (a.frame.position.distanceTo(b.frame.position) < 0.01 && a.at.join() === b.at.join());

/** Four sides of light from the lens to the edges of the sheet. The places are filled in later. */
function rays() {
  const geometry = new BufferGeometry();
  const at: number[] = [];
  const index: number[] = [];
  for (let side = 0; side < 4; side++)
    for (let i = 0; i <= STEPS; i++) {
      const n = at.length / 2;
      at.push(i / STEPS, 0, i / STEPS, 1);
      if (i < STEPS) index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
  geometry.setAttribute('share', new Float32BufferAttribute(at, 2));
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(new Float32Array(at.length * 1.5), 3),
  );
  geometry.setIndex(index);
  const uniforms = { power: { value: 0 }, seconds: { value: 0 } };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
    toneMapped: false,
    blending: AdditiveBlending,
    vertexShader: `
      attribute vec2 share;
      varying vec2 at;
      void main() {
        at = share;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float power, seconds;
      varying vec2 at;
      void main() {
        float rays = 0.8 + 0.2 * sin(at.x * 40.0 + sin(at.x * 13.0 + seconds * 0.7) * 2.0);
        float fold = smoothstep(0.03, 0.0, min(at.x, 1.0 - at.x));
        vec3 tint = mix(vec3(0.8, 1.0, 0.97), vec3(0.2, 0.9, 0.82), smoothstep(0.0, 0.3, at.y));
        float light = mix(0.42, 0.05, pow(at.y, 0.45)) * rays;
        // It is spent on the sheet, where there is nothing between the panes for it to fall on.
        float spent = smoothstep(1.0, 0.82, at.y);
        gl_FragColor = vec4(tint, (light + fold * 0.24 * (1.0 - at.y * 0.55)) * spent * power);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'wall-rays';
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/**
 * The small projector that folds out of a hatch in the hood of a fabricator and throws a sheet of
 * light at whoever stands before it: the flap swings up, the head slides out on its arm, and the
 * sheet comes out of the light to where it is read best, beside the machine. It hangs in the world.
 * They walk and look as they like, and it turns after them.
 */
export class WallProjector implements GameSystem {
  readonly id = 'wall-projector';
  // Before the eyes move with steps and breath, which nobody wants in what they read.
  readonly order = SYSTEM_ORDER.render - 1.5;
  private services: GameServices | null = null;
  private site: Site | null = null;
  private canvas: Canvas | null = null;
  private side: 1 | -1 = 1;
  /** The height that it hangs at, and how far along the machine they looked, towards its side. */
  private up = 0;
  private along = 0;
  /** It is to be held up, and not on its way back. */
  private wanted = false;
  /** How far the head is out, and how far the sheet has come from it, from 0 to 1. */
  private out = 0;
  private come = 0;
  private seconds = 0;
  /** Its middle, the way it faces and its height, all at the machine: as they are, and to be. */
  private readonly middle = new Vector3();
  private readonly normal = new Vector3(1, 0, 0);
  private high = 0;
  private readonly goal = { middle: new Vector3(), normal: new Vector3(1, 0, 0), high: 1 };
  /** Nothing has been measured since it began to come out. */
  private fresh = true;

  private readonly root = new Group();
  private readonly head = new Group();
  private readonly stalk = new Group();
  private readonly mouth = new Group();
  private readonly flap = new Group();
  /** Where the head looks once it is clear of the hatch. */
  private readonly facing = new Quaternion();
  private readonly beam = rays();
  private readonly paint = new MeshBasicMaterial({ vertexColors: true });
  private readonly glow = new MeshBasicMaterial({ color: 0xbffff4, toneMapped: false });
  private readonly eye = new Vector3();
  private readonly spot = new Vector3();
  private readonly aim = new Vector3();
  private readonly right = new Vector3();
  private readonly over = new Vector3();
  private readonly turn = new Quaternion();
  private readonly tilt = new Euler();
  private readonly back = new Matrix4();
  private readonly clip = new Matrix4();
  private readonly pose = new Matrix4();

  constructor(
    private readonly still: () => boolean,
    /** How far their head turns by itself, in radians to the left and up. */
    private readonly glance: () => readonly [yaw: number, pitch: number] = () => [0, 0],
  ) {}

  init(services: GameServices): void {
    this.services = services;
    const { root, head, stalk, mouth, flap, beam, paint } = this;
    root.name = 'wall-projector';
    root.visible = false;
    // The arm slides out along +X. The head hangs on the end of it, and its lens looks along +X too.
    stalk.add(
      new Mesh(
        new Forge(0)
          .box(0x39474f, [0.24, 0.03, 0.045], { at: [-0.12, 0, 0], grain: 0 })
          .box(0x8b979c, [0.2, 0.008, 0.02], { at: [-0.1, 0.018, 0], grain: 0 })
          .build(0.001),
        paint,
      ),
    );
    head.add(
      new Mesh(
        new Forge(0)
          .panel(0xc6c2ac, [0.1, 0.062, 0.084], { grain: 0 }, 0.014)
          .box(0xe8703a, [0.012, 0.064, 0.086], { at: [-0.022, 0, 0], grain: 0 })
          .tube(0x1c2731, 0.029, 0.025, 0.03, 16, {
            at: [0.06, 0, 0],
            turn: [0, 0, -Math.PI / 2],
            grain: 0,
          })
          .build(0.001),
        paint,
      ),
      new Mesh(
        new Forge(0)
          .tube(0xffffff, 0.021, 0.021, 0.006, 16, {
            at: [0.075, 0, 0],
            turn: [0, 0, -Math.PI / 2],
            grain: 0,
          })
          .build(0.001),
        this.glow,
      ),
    );
    stalk.add(head);
    // The dark inside of the hatch, which hides whatever has not come through it yet, and its flap.
    mouth.add(
      new Mesh(
        new Forge(0)
          .box(0x0a1014, [0.002, 0.09, 0.115], { at: [0.0075, 0, 0], grain: 0 })
          .build(0.001),
        paint,
      ),
      flap,
    );
    flap.position.set(0.012, 0.045, 0);
    flap.add(
      new Mesh(
        new Forge(0)
          .box(0xc6c2ac, [0.006, 0.09, 0.115], { at: [0, -0.045, 0], grain: 0 })
          .box(0x7d8a92, [0.003, 0.012, 0.04], { at: [0.004, -0.073, 0], grain: 0 })
          .build(0.001),
        paint,
      ),
    );
    root.add(mouth, stalk, beam.mesh);
    services.render.add(root, 'world');
  }

  /** Come out, and hold up a sheet for `canvas`. */
  show(site: Site, canvas: Canvas): void {
    const { services } = this;
    if (!services) return;
    const again = this.site && same(this.site, site) && this.out > 0;
    this.site = site;
    this.canvas = canvas;
    this.wanted = this.fresh = true;
    if (!again) this.out = 0;
    this.come = 0;
    this.carry(site);
    this.choose(services, site);
    // Where they look now, so that nobody has to turn to it.
    const { eye, aim } = this;
    this.watch(services);
    const far = Math.max(0.6, eye.x - ANCHOR.out) / Math.max(0.3, -aim.x);
    this.up = MathUtils.clamp(eye.y + aim.y * far, LOW, HIGH);
    this.along = MathUtils.clamp((eye.z + aim.z * far) * this.side, HITHER, YON);
  }

  /** Put the sheet away. `now` leaves no time for it to go back to where it came from. */
  hide(now = false): void {
    this.wanted = false;
    if (now) this.canvas = null;
  }

  /** The machine that holds up a sheet now. */
  get lit(): boolean {
    return this.wanted;
  }
  /** Which side of the machine the sheet is on for somebody who looks at it. */
  get hand(): 'left' | 'right' {
    return this.side > 0 ? 'left' : 'right';
  }

  /** Metres from the eye to the front of a machine, over the floor. */
  distance(site: Site): number {
    const { services } = this;
    if (!services) return Infinity;
    this.watch(services, site);
    const { x, z } = this.eye;
    return Math.hypot(x, Math.max(0, Math.abs(z) - site.half));
  }

  /** Radians from the way that they look to the machine, or to its sheet if that is nearer. */
  away(site: Site): number {
    const { services, eye, aim, spot, goal } = this;
    if (!services) return Math.PI;
    this.watch(services, site);
    const machine = spot.set(0, Math.min(HIGH, eye.y), 0).sub(eye).angleTo(aim);
    return this.wanted && !this.fresh
      ? Math.min(machine, spot.copy(goal.middle).sub(eye).angleTo(aim))
      : machine;
  }

  /** Where the eye is at a machine, and which way it looks there. */
  private watch({ render }: GameServices, site = this.site): void {
    const { eye, aim, back, turn, spot, root } = this;
    if (!site) return;
    if (site === this.site) back.copy(root.matrixWorld);
    else {
      this.stand(site, spot, turn);
      back.compose(spot, turn, this.over.set(1, 1, 1));
    }
    back.invert();
    eye.copy(render.camera.position).applyMatrix4(back);
    aim.set(0, 0, -1).applyQuaternion(render.camera.quaternion).transformDirection(back);
  }

  /** Its own +X is out from the front, and its +Z along it. */
  private stand({ frame, at, angle }: Site, place: Vector3, turn: Quaternion): void {
    place
      .set(...at)
      .applyQuaternion(frame.turn)
      .add(frame.position);
    turn.setFromAxisAngle(Y, angle).premultiply(frame.turn);
  }

  private carry(site: Site): void {
    this.stand(site, this.root.position, this.root.quaternion);
    this.root.updateMatrixWorld(true);
  }

  /** The side with the most room. */
  private choose({ physics }: GameServices, { side }: Site): void {
    const { root, spot, aim } = this;
    const room = (way: number) => {
      const from = spot.set(ANCHOR.out, HIGH, 0).applyMatrix4(root.matrixWorld);
      const along = aim.set(0, 0, way).applyQuaternion(root.quaternion);
      const hit = physics.raycast(from.toArray(), along.toArray(), FEEL, solid);
      return hit ? hit.distance : FEEL;
    };
    // With as much room on both, the right hand side as they stand before it.
    this.side = side ?? (room(-1) > room(1) - 0.15 ? -1 : 1);
  }

  /** Where it is read best by somebody who is where they are now. */
  private seek({ camera }: GameServices['render']): void {
    const { goal, eye, spot, side, up, along } = this;
    const { middle, normal } = goal;
    const room = Math.min(1, camera.aspect / ASPECT);
    const off = Math.max(eye.x, CLEAR);
    const aside = MathUtils.clamp(off * ANCHOR.aside, ANCHOR.near, ANCHOR.far) * room;
    middle.set(ANCHOR.out + eye.x - off, up, side * (aside + along));
    spot.copy(eye).sub(middle);
    const far = spot.length();
    middle.addScaledVector(
      spot.normalize(),
      Math.min(far * 0.6, MathUtils.clamp(far - REACH.stop, REACH.least, REACH.most)),
    );
    spot.copy(eye).sub(middle);
    spot.normalize();
    const yaw = Math.atan2(spot.z, spot.x) * TOWARDS.yaw;
    const pitch = Math.asin(MathUtils.clamp(spot.y, -1, 1)) * TOWARDS.pitch;
    normal.set(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch));
    const sized = MathUtils.clamp(this.over.copy(eye).sub(middle).dot(normal), ...SIZED);
    goal.high = 2 * Math.tan(MathUtils.degToRad(camera.fov / 2)) * sized * FILL;
  }

  /** It comes out of the light, and from then on it comes after them. */
  private hang(dt: number, still: boolean): void {
    const { goal, middle, normal } = this;
    if (this.fresh || still) {
      middle.copy(goal.middle);
      normal.copy(goal.normal);
      this.high = goal.high;
      this.fresh = false;
      return;
    }
    const left =
      middle.distanceTo(goal.middle) +
      normal.distanceTo(goal.normal) +
      Math.abs(this.high - goal.high);
    const step = left < THERE ? 1 : 1 - Math.exp(-FOLLOW * dt);
    middle.lerp(goal.middle, step);
    normal.lerp(goal.normal, step).normalize();
    this.high = MathUtils.lerp(this.high, goal.high, step);
  }

  private get width(): number {
    const aspect = this.services?.render.camera.aspect ?? ASPECT;
    return WIDE * Math.min(1, aspect / ASPECT);
  }

  /** The sheet and the light that it hangs in, as far out as it has come by now. */
  private fan(): void {
    const { site, stalk, mouth, beam, side, pose, right, over, normal, spot, aim } = this;
    if (!site) return;
    // The hatch on the side of the sheet.
    const { face, up, aside } = site.hatch;
    const perch = aside * side;
    const out = face + HEAD.out;
    mouth.position.set(face, up, perch);
    stalk.position.set(out, up, perch);
    const t = this.come * (2 - this.come);
    const size = MathUtils.lerp(0.35, 1, t);
    const high = this.high * size;
    const wide = high * this.width;
    this.facing.setFromUnitVectors(X, aim.copy(this.middle).sub(stalk.position).normalize());
    const lens = aim.multiplyScalar(0.078).add(stalk.position).clone();
    right.crossVectors(Y, normal).normalize();
    over.crossVectors(normal, right);
    const middle = spot.lerpVectors(lens, this.middle, MathUtils.lerp(0.45, 1, t)).clone();
    const corner = (x: number, y: number) =>
      middle
        .clone()
        .addScaledVector(right, (x * wide) / 2)
        .addScaledVector(over, (y * high) / 2);
    const corners = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    // Right, down and towards the reader, from its upper left corner.
    pose
      .makeBasis(right, aim.copy(over).negate(), normal)
      .setPosition(corners[3] ?? middle)
      .premultiply(this.root.matrixWorld);
    const { position } = beam.mesh.geometry.attributes;
    if (!position) return;
    let n = 0;
    for (const [i, from] of corners.entries())
      for (let step = 0; step <= STEPS; step++) {
        const { x, y, z } = spot.lerpVectors(from, corners[(i + 1) % 4] ?? from, step / STEPS);
        position.setXYZ(n++, lens.x, lens.y, lens.z);
        position.setXYZ(n++, x, y, z);
      }
    position.needsUpdate = true;
    this.draw(wide, high);
  }

  update(dt: number): void {
    const { services, site, root, beam } = this;
    if (!services || !site) return;
    const still = this.still();
    // The sheet comes once the head is out, and the head goes back once the sheet is gone.
    const goes = this.wanted ? this.out === 1 : this.come > 0;
    if (goes) {
      const step = still ? 1 : dt / (this.wanted ? SPREAD : FOLD);
      this.come = MathUtils.clamp(this.come + (this.wanted ? step : -step), 0, 1);
    } else {
      const step = still ? 1 : dt / POP;
      this.out = MathUtils.clamp(this.out + (this.wanted ? step : -step), 0, 1);
      if (!this.wanted) this.canvas = null;
    }
    root.visible = this.out > 0;
    if (!root.visible && !this.wanted) {
      this.site = null;
      return;
    }
    this.carry(site);
    if (this.wanted) {
      this.watch(services);
      this.seek(services.render);
      this.hang(dt, still);
    }
    this.fan();
    this.unfold(site);
    this.seconds += dt;
    const t = this.seconds;
    // A lamp with a loose contact: steady, with a dip in it now and then.
    const loose = Math.sin(t * 31) * Math.sin(t * 5.3) * Math.sin(t * 1.7);
    const lamp = this.come;
    beam.mesh.visible = lamp > 0;
    beam.uniforms.power.value = lamp * (still ? 1 : 1 - 0.35 * Math.max(0, loose));
    beam.uniforms.seconds.value = still ? 0 : t;
    this.glow.color.setScalar(lamp ? 1.2 : 0.25);
  }

  /** The flap first, then the arm, and the head turns once it is clear of the hatch. */
  private unfold({ hatch }: Site): void {
    const { out, wanted, head, stalk, flap, facing } = this;
    flap.rotation.z = SWING * smooth(part(out, 0, 0.3));
    const reach = part(out, 0.25, 0.8);
    stalk.position.x =
      hatch.face - HEAD.in + (HEAD.in + HEAD.out) * (wanted ? spring(reach) : smooth(reach));
    head.quaternion.identity().slerp(facing, smooth(part(out, 0.65, 1)));
  }

  /**
   * Draws on it. The eye is taken where it is before steps and breath have moved it, so what is
   * there to press stays where it is.
   */
  private draw(wide: number, high: number): void {
    const { canvas, services, clip, pose, back, turn, tilt } = this;
    if (!canvas || !services || this.come === 0) return;
    const { camera } = services.render;
    const [yaw, pitch] = this.glance();
    turn
      .setFromEuler(tilt.set(pitch * SHARE, yaw * SHARE, 0, 'YXZ'))
      .premultiply(camera.quaternion);
    back.compose(camera.position, turn, this.over.set(1, 1, 1)).invert();
    clip.multiplyMatrices(camera.projectionMatrix, back).multiply(pose);
    const { elements } = clip;
    const seen = [0, wide].every((x) =>
      [0, high].every((y) => elements[3] * x + elements[7] * y + elements[15] > BEFORE),
    );
    // As many pixels on it whatever its size, so that nothing on it is ever laid out again.
    canvas.place(seen ? { width: wide, height: high, clip: elements } : null, FILL / high);
  }

  dispose(): void {
    this.services?.render.remove(this.root);
    this.root.traverse((part) => {
      if (part instanceof Mesh) (part.geometry as BufferGeometry).dispose();
    });
    this.beam.mesh.material.dispose();
    this.paint.dispose();
    this.glow.dispose();
    this.services = null;
  }
}
